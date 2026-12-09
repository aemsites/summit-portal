/**
 * JWT-based session management.
 *
 * The session is a signed JWT stored in the `auth_token` cookie.
 * No server-side state — verification is done locally via HMAC-SHA256.
 * The SESSIONS KV namespace is still used for PKCE state during OAuth.
 */

const SESSION_TTL = 14400; // 4 hours
const EVENT_SESSION_TTL = 432000; // 5 days — staff/event sessions
const STAFF_DOMAINS_DEFAULT = 'adobe.com,semrush.com';
const COOKIE_NAME = 'auth_token';
// Emailed and shared links stay usable for 90 days from when they were issued.
// Both checks measure age from `iat`, so changing this value also changes the
// lifetime of links that were already sent.
const LINK_LIFETIME = 90 * 24 * 60 * 60; // 90 days in seconds
const MAGIC_LINK_MAX_AGE = LINK_LIFETIME;
const SHARE_LINK_TTL = LINK_LIFETIME;
const MARKER_NAME = 'signed_in';
// Marker outlives the session by a day so a timed-out session still shows the
// "session expired" notice when the user returns to a long-open tab.
const MARKER_MAX_AGE = SESSION_TTL + 86400;

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64urlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  return new Uint8Array([...binary].map((c) => c.charCodeAt(0)));
}

async function getSigningKey(secret) {
  const enc = new TextEncoder().encode(secret);
  return crypto.subtle.importKey('raw', enc, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signJwt(payload, secret) {
  const header = base64url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const data = new TextEncoder().encode(`${header}.${body}`);
  const key = await getSigningKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return `${header}.${body}.${base64url(sig)}`;
}

async function verifyJwt(token, secret, { checkExp = true } = {}) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  // A malformed token (non-base64url parts, non-UTF8/JSON body) must fail as
  // "invalid" — not throw. base64urlDecode/atob and JSON.parse can each throw on
  // garbage input; without this guard the exception propagates and the worker
  // returns 500 instead of redirecting a bad/mangled magic link to /expired.
  try {
    const [header, body, sig] = parts;
    const data = new TextEncoder().encode(`${header}.${body}`);
    const key = await getSigningKey(secret);
    const sigBytes = base64urlDecode(sig);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, data);
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(body)));
    if (checkExp && payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;

    return payload;
  } catch {
    return null;
  }
}

/** The set of internal staff email domains (lowercased). */
export function staffDomains(env) {
  const raw = (env && env.STAFF_DOMAINS) || STAFF_DOMAINS_DEFAULT;
  return new Set(raw.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean));
}

/** True when an email's domain is an internal staff domain. */
export function isStaffEmail(email, env) {
  const domain = (String(email || '').split('@')[1] || '').toLowerCase();
  return staffDomains(env).has(domain);
}

/**
 * Validate an IMS access token against IMS and return the caller's email
 * (lowercased), or null. Used by the share-link endpoint so the Experience
 * Workspace plugin — which holds a DA IMS token but not the act.aem.now session
 * cookie (different origin) — can authorize a mint. The token is verified with
 * IMS, not merely decoded.
 */
export async function validateImsStaffToken(token, env) {
  if (!token) return null;
  try {
    const resp = await fetch('https://ims-na1.adobelogin.com/ims/profile/v1', {
      headers: {
        Authorization: `Bearer ${token}`,
        // Must be the client the token was ISSUED for (the DA/nexter plugin),
        // not the worker's own OAuth client. Override via IMS_VERIFY_CLIENT_ID.
        'x-api-key': (env && env.IMS_VERIFY_CLIENT_ID) || 'nexter',
      },
    });
    if (!resp.ok) return null;
    const profile = await resp.json();
    const email = String(profile.email || '').trim().toLowerCase();
    return email || null;
  } catch {
    return null;
  }
}

/** Staff logins get the 5-day event TTL; everyone else the short default. */
export function sessionTtlForEmail(email, env) {
  return isStaffEmail(email, env) ? EVENT_SESSION_TTL : SESSION_TTL;
}

export { EVENT_SESSION_TTL };

/**
 * How a session was established. Drives whether the viewer's identity can be
 * trusted for telemetry: 'oauth' and 'staff' require the viewer to authenticate,
 * so the email is theirs; 'magiclink' and 'sharelink' come from a link anyone
 * who receives it can open, so the email identifies the *intended* recipient,
 * not necessarily the person viewing.
 */
export const AUTH_METHODS = ['oauth', 'staff', 'magiclink', 'sharelink'];
const VERIFIED_METHODS = new Set(['oauth', 'staff']);

/** True when the login method proves the viewer is the named user. */
export function isVerifiedMethod(method) {
  return VERIFIED_METHODS.has(method);
}

/** Create a signed JWT containing the user info. Returns the token string. */
export async function createSession(env, userInfo, ttl = SESSION_TTL) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    email: userInfo.email,
    name: userInfo.name,
    groups: userInfo.groups,
    iat: now,
    exp: now + ttl,
  };
  // Record how the session was minted so /auth/me can tell telemetry whether the
  // viewer's identity is proven (interactive login) or merely the link recipient.
  if (userInfo.method && AUTH_METHODS.includes(userInfo.method)) {
    payload.method = userInfo.method;
  }
  // Generic-credential sessions carry a kill-switch epoch; real-staff sessions do not.
  if (userInfo.gen_epoch !== undefined && userInfo.gen_epoch !== null) {
    payload.gen_epoch = String(userInfo.gen_epoch);
  }
  return signJwt(payload, env.JWT_SECRET);
}

/** Verify the JWT from the cookie. Returns the payload or null. */
async function readSession(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^\\s;]+)`));
  if (!match) return null;

  const payload = await verifyJwt(match[1], env.JWT_SECRET);
  if (!payload || payload.purpose) return null;

  // Kill switch: a generic-credential token is only valid while its baked-in
  // epoch matches the current env value. Bumping EVENT_CRED_EPOCH revokes all
  // generic sessions at once. Real-staff tokens carry no gen_epoch.
  if (payload.gen_epoch !== undefined) {
    const current = String((env && env.EVENT_CRED_EPOCH) ?? '');
    if (String(payload.gen_epoch) !== current) return null;
  }

  return payload;
}

/** Explicit navigation selects the booth boundary, never grants access. */
export function isBoothUrl(url) {
  if (url.pathname === '/booth' || url.pathname.startsWith('/auth/booth/')
    || url.searchParams.has('booth') || url.searchParams.get('touchscreen') === 'frame') return true;
  if (['/login', '/auth/portal'].includes(url.pathname)) {
    if (url.searchParams.has('exit-booth')) return true;
    const redirect = url.searchParams.get('redirect');
    if (redirect?.startsWith('/') && !redirect.startsWith('//')) {
      const target = new URL(redirect, url);
      return target.origin === url.origin && (target.pathname === '/booth' || target.searchParams.has('booth'));
    }
  }
  return false;
}

export function hasBoothBoundary(request) {
  const url = new URL(request.url);
  if (isBoothUrl(url)) return true;
  // A new page/tab is independent. Only subresources and fetches inherit their document's mode.
  if (request.headers.get('Sec-Fetch-Mode') === 'navigate'
    || ['document', 'iframe'].includes(request.headers.get('Sec-Fetch-Dest'))) return false;
  const referer = request.headers.get('Referer');
  if (!referer || !URL.canParse(referer)) return false;
  const source = new URL(referer);
  return source.origin === url.origin && isBoothUrl(source);
}

export async function getSession(request, env) {
  return hasBoothBoundary(request) ? null : readSession(request, env);
}

/** Only /booth may bootstrap a scoped credential from an interactive portal login. */
export async function getBoothBootstrapStaff(request, env) {
  const session = await readSession(request, env);
  return session && isVerifiedMethod(session.method) && isStaffEmail(session.email, env)
    ? session : null;
}

export function clearBoothKioskCookie() {
  return 'booth_kiosk=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
}

export function sessionCookie(token, maxAge = SESSION_TTL) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

/**
 * Non-HttpOnly companion cookie: a boolean hint that the user was signed in, so
 * client JS can tell "anonymous" from "session lapsed". Carries NO identity or
 * authorization — every access decision still uses the signed auth_token.
 */
export function signedInMarkerCookie() {
  return `${MARKER_NAME}=1; Path=/; Secure; SameSite=Lax; Max-Age=${MARKER_MAX_AGE}`;
}

export function clearSignedInMarkerCookie() {
  return `${MARKER_NAME}=; Path=/; Secure; SameSite=Lax; Max-Age=0`;
}

/** Create a signed JWT for use as a magic link. Valid for 90 days. */
export async function createMagicLinkToken(email, env) {
  const now = Math.floor(Date.now() / 1000);
  return signJwt({ purpose: 'magiclink', email, iat: now }, env.JWT_SECRET);
}

/**
 * Verify a magic link JWT produced by createMagicLinkToken.
 * Tokens carry `email` and `iat` but no `exp` — freshness is enforced
 * by the iat-age check (max 90 days).
 * Returns the payload when valid; null otherwise.
 */
export async function verifyMagicLink(token, env) {
  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (!payload || !payload.email || payload.purpose !== 'magiclink') return null;

  const now = Math.floor(Date.now() / 1000);
  if (!payload.iat || payload.iat > now || now - payload.iat > MAGIC_LINK_MAX_AGE) return null;

  return payload;
}

/**
 * Create a signed JWT for a staff-shared link. Share links are valid for 90
 * days so a customer can open the link during later follow-up. The `exp`
 * claim tells callers the end date; verifyShareLink enforces `iat` + 90 days.
 *
 * `grantGroups` (optional) are authored customer email/domain CUG groups baked
 * into the link by the authenticated staff share endpoint. Exact-email grants
 * do not add the recipient's domain when redeemed; other/legacy links preserve
 * their existing domain behavior.
 */
export async function mintShareLink(email, env, grantGroups, campaign) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { purpose: 'sharelink', email, iat: now, exp: now + SHARE_LINK_TTL };
  if (Array.isArray(grantGroups) && grantGroups.length) payload.groups = grantGroups;
  if (campaign) payload.campaign = campaign;
  return { token: await signJwt(payload, env.JWT_SECRET), exp: payload.exp };
}

export async function createShareLinkToken(email, env, grantGroups) {
  return (await mintShareLink(email, env, grantGroups)).token;
}

export async function signCampaignShareContext(env, purpose, context) {
  return signJwt({ ...context, purpose }, env.JWT_SECRET);
}

export async function verifyCampaignShareContext(token, env, purpose) {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const claims = await verifyJwt(token, env.JWT_SECRET);
  return claims?.purpose === purpose && Number.isSafeInteger(claims.exp) ? claims : null;
}

/**
 * Verify a share link JWT produced by createShareLinkToken.
 * Freshness is measured from `iat`, not the signed `exp`: links issued under
 * the earlier 30-day policy also stay valid for the current lifetime.
 * Returns the payload, with `exp` set to the enforced end, when valid; null otherwise.
 */
export async function verifyShareLink(token, env) {
  const payload = await verifyJwt(token, env.JWT_SECRET, { checkExp: false });
  if (!payload || !payload.email || payload.purpose !== 'sharelink') return null;

  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(payload.iat) || payload.iat > now) return null;
  const exp = payload.iat + SHARE_LINK_TTL;
  if (exp < now) return null;
  return { ...payload, exp };
}

export async function createBoothDeviceToken(binding, exp, env) {
  return signJwt({ purpose: 'booth-device', binding, exp }, env.JWT_SECRET);
}

export async function verifyBoothDeviceToken(token, env) {
  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (payload?.purpose !== 'booth-device'
    || !/^[a-f0-9]{64}$/.test(payload.binding || '')
    || !Number.isFinite(payload.exp)
    || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}

export async function boothSessionCookies(session, env) {
  const binding = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const epoch = String(env.EVENT_CRED_EPOCH ?? '');
  const { exp } = session;
  const token = await signJwt({
    purpose: 'booth-session',
    email: session.email,
    binding,
    exp,
    epoch,
  }, env.JWT_SECRET);
  const maxAge = Math.max(0, exp - Math.floor(Date.now() / 1000));
  return [
    `booth_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
    `booth_device=${await createBoothDeviceToken(binding, exp, env)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
    clearBoothKioskCookie(),
    'booth_context=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
  ];
}

export async function getBoothSession(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const token = cookie.match(/(?:^|;\s*)booth_session=([^;\s]+)/)?.[1];
  const device = cookie.match(/(?:^|;\s*)booth_device=([^;\s]+)/)?.[1];
  if (!token || !device) return null;
  const session = await verifyJwt(token, env.JWT_SECRET);
  const marker = await verifyBoothDeviceToken(device, env);
  if (session?.purpose !== 'booth-session' || !isStaffEmail(session.email, env)
    || !Number.isFinite(session.exp) || session.exp <= Math.floor(Date.now() / 1000)
    || session.epoch !== String(env.EVENT_CRED_EPOCH ?? '')
    || !marker || marker.exp !== session.exp || marker.binding !== session.binding) return null;
  return session;
}

/** A short-lived, server-only capability can revoke a visit, never read or create one. */
export async function createBoothRevocationToken(id, email, env, exitBooth = false) {
  if (!isStaffEmail(email, env)) throw new Error('Staff authentication required');
  return signJwt({
    purpose: exitBooth ? 'booth-exit' : 'booth-revoke',
    context: id,
    email,
    epoch: String(env.EVENT_CRED_EPOCH ?? ''),
    exp: Math.floor(Date.now() / 1000) + 30,
  }, env.JWT_SECRET);
}

export async function verifyBoothRevocationToken(token, id, env, exitBooth = false) {
  if (typeof token !== 'string') return false;
  const payload = await verifyJwt(token, env.JWT_SECRET);
  return !!payload && payload.purpose === (exitBooth ? 'booth-exit' : 'booth-revoke') && payload.context === id
    && isStaffEmail(payload.email, env) && payload.epoch === String(env.EVENT_CRED_EPOCH ?? '')
    && Number.isFinite(payload.exp) && payload.exp > Math.floor(Date.now() / 1000);
}
