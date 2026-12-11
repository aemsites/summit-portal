'use strict';

/**
 * Cloudflare Worker entry point for AEM Edge Delivery with CUG authentication.
 *
 * Routes:
 *   /auth/callback     — OAuth callback (exchanges code for tokens, creates session)
 *   /auth/logout       — Destroys session and logs out of Adobe IMS
 *   /auth/portal       — Redirects authenticated user based on group mapping
 *   /auth/me           — Returns current user info as JSON (email, name, groups)
 *   /auth/magiclink    — POST email, check CUG mapping, send signed magic link
 *   RUM / media        — Passed through to origin without auth
 *   Everything else    — Proxied to origin, then CUG headers are checked
 */

import { redirectToLogin, handleCallback } from './oauth.js';
import {
  createSession, getSession, sessionCookie, clearSessionCookie, verifyMagicLink, verifyShareLink,
  signedInMarkerCookie, clearSignedInMarkerCookie, sessionTtlForEmail, isVerifiedMethod,
  hasBoothBoundary, isBoothUrl, boothSessionCookies, clearBoothKioskCookie, isStaffEmail,
} from './session.js';
import { checkCugAccess } from './cug.js';
import { normalizeCugGroup } from './cug-group.js';
import { handlePortalRedirect, safeRedirectPath } from './portal.js';
import { handleMagicLinkRequest } from './magiclink.js';
import { handleShareLinkRequest } from './sharelink.js';
import { handleDihShareLinkRequest } from './dih-sharelink.js';
import { handleStaffLoginRequest } from './stafflogin.js';
import { handleReportRequests, isDataAdmin, STAGE_TEST_PATH } from './report-requests.js';
import { boothCampaignId, handleReportRequestCampaigns, REPORT_REQUEST_CAMPAIGNS_PATH } from './report-request-campaigns.js';
import { handleBoothActivity, purgeBoothActivity } from './booth-activity.js';
import { handleBooth, authorizeBoothContext, boothStaff, resetBeforeBoothLogin } from './booth.js';
import {
  serveBooth, injectBoothReturn, protectBoothDocument, isBoothSharedAsset,
  returnToBooth, boothRecoveryError,
} from './booth-shell.js';
import { serveBoothGuide } from './booth-guide.js';
import injectReportLastUpdated from './report-date.js';
import { renameLegacyResponse } from './bei-rename.js';
import {
  CAMPAIGN_SHARE_CONTEXT, CAMPAIGN_SHARE_ACTIVITY_PATH, CAMPAIGN_SHARE_COOKIE_PREFIX,
  campaignShareNavigation, injectCampaignShare, handleCampaignShareActivity,
} from './campaign-share.js';

export { BoothCoordinator } from './booth.js';

const getExtension = (path) => {
  const basename = path.split('/').pop();
  const pos = basename.lastIndexOf('.');
  return (basename === '' || pos < 1) ? '' : basename.slice(pos + 1);
};

const isMediaRequest = (url) => /\/media_[0-9a-f]{40,}[/a-zA-Z0-9_-]*\.[0-9a-z]+$/.test(url.pathname);
const isRUMRequest = (url) => /\/\.(rum|optel)\/.*/.test(url.pathname);

/**
 * Rewrites the request to the AEM Edge Delivery origin and fetches the response.
 * Sanitizes query params per resource type and enables Cloudflare edge caching.
 */
async function proxyToOrigin(request, env, url) {
  const extension = getExtension(url.pathname);
  url.searchParams.delete(CAMPAIGN_SHARE_CONTEXT);
  const savedSearch = url.search;
  const { searchParams } = url;

  // Only allow known query params per resource type to prevent cache pollution
  if (isMediaRequest(url)) {
    for (const [key] of searchParams.entries()) {
      if (!['format', 'height', 'optimize', 'width'].includes(key)) {
        searchParams.delete(key);
      }
    }
  } else if (extension === 'json') {
    for (const [key] of searchParams.entries()) {
      if (!['limit', 'offset', 'sheet'].includes(key)) {
        searchParams.delete(key);
      }
    }
  } else {
    url.search = '';
  }
  searchParams.sort();

  url.hostname = env.ORIGIN_HOSTNAME;
  const req = new Request(url, request);
  const cookies = req.headers.get('Cookie');
  if (cookies) {
    const portalCookies = cookies.split(';').filter((cookie) => !/^\s*booth_/.test(cookie)
      && !cookie.trimStart().startsWith(CAMPAIGN_SHARE_COOKIE_PREFIX)).join(';');
    if (portalCookies.trim()) req.headers.set('Cookie', portalCookies);
    else req.headers.delete('Cookie');
  }
  if (hasBoothBoundary(request)) {
    ['if-none-match', 'if-modified-since', 'range', 'if-range'].forEach((header) => req.headers.delete(header));
    req.headers.delete('Cookie');
    req.headers.delete('Authorization');
    req.headers.set('Cache-Control', 'no-cache');
  }
  req.headers.set('x-forwarded-host', req.headers.get('host'));
  req.headers.set('x-byo-cdn-type', 'cloudflare');
  if (env.PUSH_INVALIDATION !== 'disabled') {
    req.headers.set('x-push-invalidation', 'enabled');
  }
  if (env.ORIGIN_AUTHENTICATION) {
    req.headers.set('authorization', `token ${env.ORIGIN_AUTHENTICATION}`);
  }

  let resp = await fetch(req, {
    method: req.method,
    redirect: hasBoothBoundary(request) ? 'manual' : 'follow',
    cf: hasBoothBoundary(request)
      ? { cacheTtl: 0, cacheEverything: false } : { cacheEverything: true },
  });
  const { redirected } = resp;
  resp = new Response(resp.body, resp);

  // Preserve query string on redirects
  if (resp.status === 301 && savedSearch) {
    const location = resp.headers.get('location');
    if (location && !location.match(/\?.*$/)) {
      resp.headers.set('location', `${location}${savedSearch}`);
    }
  }
  if (resp.status === 304) {
    resp.headers.delete('Content-Security-Policy');
  }
  resp.headers.delete('age');
  resp.headers.delete('x-robots-tag');
  resp = await renameLegacyResponse(resp, request, url, env);
  return { response: resp, redirected };
}

const handleRequest = async (request, env, ctx) => {
  const url = new URL(request.url);
  const boothRestriction = await protectBoothDocument(request, env);
  if (boothRestriction) return boothRestriction;
  const guideResponse = await serveBoothGuide(request, env);
  if (guideResponse) return guideResponse;
  if (url.pathname.startsWith('/auth/booth/')) return handleBooth(request, env);
  const boothResponse = await serveBooth(request, env);
  if (boothResponse) return boothResponse;

  // Strip non-standard ports
  // if (url.port) {
  //   const redirectTo = new URL(request.url);
  //   redirectTo.port = '';
  //   return new Response('Moved permanently to ' + redirectTo.href, {
  //     status: 301,
  //     headers: { location: redirectTo.href },
  //   });
  // }

  if (url.pathname.startsWith('/drafts/')) {
    return new Response('Not Found', { status: 404 });
  }

  // Account folder pages (e.g. /accounts/s/sky/) are only served by the origin
  // at their trailing-slash path; the bare path 404s. Hand-typed or bookmarked
  // URLs that drop the slash would hit the 404 page, so redirect extension-less
  // /accounts/** paths to the slash form. Query string (incl. ?token=) is
  // preserved. 308 keeps the method and signals a permanent canonical path.
  if (url.pathname.startsWith('/accounts/')
    && !url.pathname.endsWith('/')
    && getExtension(url.pathname) === '') {
    const redirectTo = new URL(request.url);
    redirectTo.pathname = `${url.pathname}/`;
    if (url.searchParams.has('token')) {
      return new Response(null, {
        status: 308,
        headers: {
          Location: redirectTo.href,
          'Referrer-Policy': 'no-referrer',
          'Cache-Control': 'private, no-store',
        },
      });
    }
    return Response.redirect(redirectTo.href, 308);
  }

  if (isRUMRequest(url)) {
    if (!['GET', 'POST', 'OPTIONS'].includes(request.method)) {
      return new Response('Method Not Allowed', { status: 405 });
    }
  }

  // --- Auth routes ---

  // Service authentication only; deliberately no browser CORS or IMS fallback.
  if (url.pathname === '/auth/sharelink/dih') {
    return handleDihShareLinkRequest(request, env);
  }
  if (url.pathname === CAMPAIGN_SHARE_ACTIVITY_PATH) {
    return handleCampaignShareActivity(request, env, ctx);
  }
  if (url.pathname === REPORT_REQUEST_CAMPAIGNS_PATH) {
    return handleReportRequestCampaigns(request, env);
  }

  // Magic link request: POST email, check CUG domain, send signed link
  if (url.pathname === '/auth/magiclink') {
    return handleMagicLinkRequest(request, env);
  }

  // Share link request: authenticated staff POST {email, path} to send a
  // longer-lived deep link for a specific page to a customer.
  if (url.pathname === '/auth/sharelink') {
    // The Experience Workspace plugin calls this cross-origin (an *.aem.live tool
    // page → act.aem.now), so answer the CORS preflight and echo CORS headers.
    // Bearer auth is used (not the cookie), so no Allow-Credentials is needed.
    const origin = request.headers.get('Origin') || '';
    const corsOk = /^https:\/\/([a-z0-9-]+\.)*aem\.live$/.test(origin) || origin === 'https://da.live';
    const cors = corsOk ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      Vary: 'Origin',
    } : {};
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const resp = await handleShareLinkRequest(request, env);
    if (!corsOk) return resp;
    const headers = new Headers(resp.headers);
    Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
  }

  // Generic staff credential login for on-site event iPads (no Okta).
  if (url.pathname === '/auth/staff-login') {
    return handleStaffLoginRequest(request, env);
  }

  // OAuth callback: exchange authorization code for tokens, create session
  if (url.pathname === '/auth/callback') {
    let result;
    try {
      result = await handleCallback(request, env);
    } catch (error) {
      console.error('[oauth] callback unavailable:', error.message);
      return Response.redirect(new URL('/login?reason=authentication-failed', url).href, 302);
    }
    if (result instanceof Response) {
      if (result.status >= 400) {
        console.error('[oauth] callback failed:', result.status);
        return Response.redirect(new URL('/login?reason=authentication-failed', url).href, 302);
      }
      return result;
    }

    const ttl = sessionTtlForEmail(result.userInfo.email, env);
    const originalUrl = URL.canParse(result.originalUrl, url.origin)
      ? new URL(result.originalUrl, url.origin) : null;
    const destination = originalUrl?.origin === url.origin
      ? safeRedirectPath(`${originalUrl.pathname}${originalUrl.search}`) : null;
    if (destination && isBoothUrl(new URL(destination, request.url))) {
      if (!isStaffEmail(result.userInfo.email, env)) return new Response('Booth staff authentication required', { status: 403 });
      const resetFailure = await resetBeforeBoothLogin(request, env, result.userInfo.email);
      if (resetFailure) return resetFailure;
      const headers = new Headers({ Location: destination, 'Cache-Control': 'private, no-store' });
      (await boothSessionCookies({
        email: result.userInfo.email,
        exp: Math.floor(Date.now() / 1000) + ttl,
      }, env)).forEach((cookie) => headers.append('Set-Cookie', cookie));
      return new Response(null, { status: 302, headers });
    }
    const token = await createSession(env, { ...result.userInfo, method: 'oauth' }, ttl);
    const headers = new Headers({ Location: result.originalUrl });
    headers.append('Set-Cookie', sessionCookie(token, ttl));
    headers.append('Set-Cookie', signedInMarkerCookie());
    return new Response(null, { status: 302, headers });
  }

  // Logout: clear session cookie and redirect to IMS logout
  if (url.pathname === '/auth/logout') {
    if (hasBoothBoundary(request)) {
      if (await boothStaff(request, env)) {
        const reset = await handleBooth(new Request(new URL('/auth/booth/reset', request.url), {
          method: 'POST',
          headers: { Cookie: request.headers.get('Cookie') || '', Origin: url.origin, 'Content-Type': 'application/json' },
          body: '{}',
        }), env);
        if (!reset.ok) return reset;
      }
      const response = returnToBooth(request);
      [clearBoothKioskCookie(),
        'booth_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
      ].forEach((cookie) => response.headers.append('Set-Cookie', cookie));
      return response;
    }
    const imsLogoutUrl = `${env.OAUTH_LOGOUT_URL}?client_id=${env.OAUTH_CLIENT_ID}&redirect_uri=${encodeURIComponent(url.origin + '/')}`;
    const headers = new Headers({ Location: imsLogoutUrl });
    headers.append('Set-Cookie', clearSessionCookie());
    headers.append('Set-Cookie', clearSignedInMarkerCookie());
    return new Response(null, { status: 302, headers });
  }

  // Portal redirect: authenticate then redirect based on group mapping
  if (url.pathname === '/auth/portal') {
    if (hasBoothBoundary(request)) {
      const fallback = returnToBooth(request);
      const target = safeRedirectPath(url.searchParams.get('redirect')) || fallback.headers.get('Location');
      const destination = new URL(target, url.origin);
      // Tagged kiosks stay on the booth staff sign-in flow, including on retries.
      if (boothCampaignId(url)) return fallback;
      if (isBoothUrl(destination) && boothCampaignId(destination)) {
        return returnToBooth(new Request(destination));
      }
      if (await boothStaff(request, env)) {
        const headers = { Location: target, 'Cache-Control': 'private, no-store' };
        return new Response(null, { status: 302, headers });
      }
      return redirectToLogin(destination.href, env);
    }
    const session = await getSession(request, env);
    if (!session) {
      // Preserve the deep link the user was sent to (e.g. a specific insights
      // page) through the OAuth round-trip. cug.js / portal-login.js forward it
      // as ?redirect=; carry that — NOT the /auth/portal URL itself — as the
      // post-login destination, so the callback lands the user on their page
      // instead of falling through to the group-mapped dashboard.
      const deepLink = safeRedirectPath(url.searchParams.get('redirect'));
      const originalUrl = deepLink && deepLink !== '/'
        ? new URL(deepLink, url).href
        : new URL('/auth/portal', url).href;
      return redirectToLogin(originalUrl, env);
    }
    return handlePortalRedirect(session, request, env);
  }

  // User info: return authenticated user's identity as JSON
  if (url.pathname === '/auth/me') {
    const session = await getSession(request, env);
    if (!session) {
      return new Response(JSON.stringify({ authenticated: false }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({
      authenticated: true,
      email: isVerifiedMethod(session.method) ? session.email : null,
      name: isVerifiedMethod(session.method) ? session.name : null,
      groups: session.groups,
      // How the session was established, and whether that proves the viewer is
      // the named user (interactive login vs. a link-borne session that could
      // be opened by anyone). Link recipients remain authorization subjects,
      // not viewer identities; keep their email/name out of the identity UI.
      method: session.method || null,
      verified: isVerifiedMethod(session.method),
      isAdmin: isDataAdmin(session),
    }), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // Public lead creation and Adobe-IMS-only lead retrieval never proxy to the
  // EDS origin. This keeps request data in D1 and outside authored content.
  if (url.pathname === STAGE_TEST_PATH) {
    return handleReportRequests(request, env, null);
  }
  if (['/api/report-requests', '/api/report-requests.csv', '/api/report-requests.xlsx'].includes(url.pathname)) {
    const session = await getSession(request, env);
    return handleReportRequests(request, env, session);
  }
  if (url.pathname === '/api/booth-activity' || url.pathname === '/api/booth-activity.csv') {
    return handleBoothActivity(request, env, await getSession(request, env));
  }

  // RUM and media requests bypass authentication
  if (!hasBoothBoundary(request) && (isRUMRequest(url) || isMediaRequest(url))) {
    return (await proxyToOrigin(request, env, url)).response;
  }

  // Link access must never replace a verified staff portal sign-in.
  const magicToken = url.searchParams.get('token');
  if (magicToken) {
    const cleanUrl = new URL(url.href);
    cleanUrl.searchParams.delete('token');
    cleanUrl.searchParams.delete(CAMPAIGN_SHARE_CONTEXT);
    // eslint-disable-next-line no-console
    console.log(`[magiclink] token present on ${url.pathname}`);
    // Accept both the 90-day self-service magic link and the 90-day staff share
    // link — either can establish link-based access without an IMS round-trip.
    const claims = (await verifyMagicLink(magicToken, env))
      || (await verifyShareLink(magicToken, env));
    const campaign = claims?.purpose === 'sharelink' && Object.hasOwn(claims, 'campaign');
    const targetUrl = campaign && request.method === 'GET'
      ? await campaignShareNavigation(url, claims, env) : null;
    const headers = new Headers({
      Location: targetUrl?.href || cleanUrl.href,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    });
    if (targetUrl?.contextCookie) headers.append('Set-Cookie', targetUrl.contextCookie);
    const existing = await getSession(request, env);
    if (existing && isVerifiedMethod(existing.method) && isStaffEmail(existing.email, env)) {
      return new Response(null, { status: 302, headers });
    }
    if (!claims || (campaign && !targetUrl)) {
      // eslint-disable-next-line no-console
      console.warn(`[magiclink] token verification failed for path=${url.pathname}`);
      // An expired/invalid link must NOT strand the user. Treat it like "not
      // logged in": send them to /login preserving the page the link was for
      // (token stripped) so re-auth (Adobe ID or a fresh magic link) returns
      // them to that page instead of falling through to the group dashboard.
      const target = safeRedirectPath(`${cleanUrl.pathname}${cleanUrl.search}`);
      const loginUrl = new URL('/login', request.url);
      if (target) loginUrl.searchParams.set('redirect', target);
      headers.set('Location', loginUrl.href);
      return new Response(null, { status: 302, headers });
    }

    const email = normalizeCugGroup(claims.email);
    const domain = email.split('@')[1];
    // eslint-disable-next-line no-console
    console.log(`[magiclink] token valid email=***@${domain} iat=${claims.iat}`);

    if (!domain) {
      // eslint-disable-next-line no-console
      console.error('[magiclink] token missing domain in email claim');
      return new Response('Invalid token', { status: 400 });
    }
    // Exact-email share grants must not become an unauthorized domain grant.
    // Preserve existing domain-token semantics for other and legacy links.
    const grants = Array.isArray(claims.groups) ? claims.groups : [];
    const exactGrant = claims.purpose === 'sharelink'
      && grants.some((group) => normalizeCugGroup(group) === email);
    const groups = [...new Set(exactGrant ? grants : [domain, ...grants])];
    const ttl = sessionTtlForEmail(email, env);
    // 'sharelink' purpose → staff-shared 90-day link; anything else here is the
    // self-service magic link. Both are link-borne, so neither is a verified
    // viewer identity — telemetry will record the method but withhold the email.
    const method = claims.purpose === 'sharelink' ? 'sharelink' : 'magiclink';
    const userInfo = { email, name: claims.name || email, groups, method };
    const newToken = await createSession(env, userInfo, ttl);

    // eslint-disable-next-line no-console
    console.log(`[magiclink] session created, redirecting to ${cleanUrl.pathname}`);

    headers.append('Set-Cookie', sessionCookie(newToken, ttl));
    headers.append('Set-Cookie', signedInMarkerCookie());
    return new Response(null, { status: 302, headers });
  }

  // All other requests: fetch from origin, then enforce CUG access control
  let session = await getSession(request, env);
  if (hasBoothBoundary(request) && !isBoothSharedAsset(url.pathname) && url.pathname !== '/login') {
    const context = await authorizeBoothContext(request, env);
    if (!context) return returnToBooth(request);
    session = context.state === 'report' ? { email: context.email, groups: context.grantGroups } : null;
  }
  const { response: originResponse, redirected } = await proxyToOrigin(request, env, url);
  if (hasBoothBoundary(request) && originResponse.status >= 300
    && originResponse.status < 400 && originResponse.status !== 304) {
    return boothRecoveryError(request, 'This destination is not available on the booth.', 403);
  }

  let response = await checkCugAccess(originResponse, session, request, env);
  // A permitted account document may have been removed after the QR was printed.
  if (session && request.method === 'GET' && response.status === 404
    && originResponse.headers.get('x-aem-cug-required') === 'true'
    && url.pathname.startsWith('/accounts/') && getExtension(url.pathname) === '') {
    if (hasBoothBoundary(request)) return returnToBooth(request);
    return Response.redirect(new URL('/request-report?reason=unavailable', request.url).href, 302);
  }
  const currentBoothDocument = await protectBoothDocument(request, env);
  if (currentBoothDocument) return currentBoothDocument;
  if (hasBoothBoundary(request)) {
    response = new Response(response.body, response);
    const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() || '';
    const ext = getExtension(url.pathname);
    const document = ext === '' || ext === 'html';
    const representationAllowed = document ? type === 'text/html'
      : ((['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg', 'ico'].includes(ext) && type.startsWith('image/'))
        || (ext === 'css' && type === 'text/css')
        || (ext === 'js' && /^(?:text|application)\/(?:x-)?javascript$/.test(type))
        || (['woff', 'woff2', 'ttf', 'otf'].includes(ext) && /^(?:font\/|application\/(?:font|x-font|octet-stream))/.test(type)));
    if (response.status === 304 || (response.ok && !representationAllowed)
      || response.headers.has('Content-Disposition')) {
      return new Response('Downloads are not available on this booth', { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
    }
    if (!response.ok) response = new Response(null, response);
    response.headers.set('Cache-Control', 'private, no-store');
  }
  const campaignShare = new URL(request.url).searchParams.has(CAMPAIGN_SHARE_CONTEXT);
  if (campaignShare && !redirected && !hasBoothBoundary(request)
    && originResponse.headers.get('x-aem-cug-required') === 'true') {
    response = await injectCampaignShare(response, request, session, env);
  }
  return injectBoothReturn(injectReportLastUpdated(response, request), request, env);
};

export default {
  async scheduled(event, env) {
    await purgeBoothActivity(env);
  },
  async fetch(request, env, ctx) {
    try {
      return await handleRequest(request, env, ctx);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Unhandled worker error:', err.stack || err);
      return new Response('Internal Server Error', { status: 500 });
    }
  },
};
