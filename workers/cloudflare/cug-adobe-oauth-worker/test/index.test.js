import { describe, it, expect, vi, beforeEach } from 'vitest';
import worker from '../src/index.js';
import { createMockEnv, createMockBoothD1, createMockBoothCookie, fakeJwt, signedJwt } from './helpers.js';
import { createSession as createBoothSession } from '../src/session.js';
import { createBoothActivity, storeBoothActivity, BOOTH_RETENTION_MS } from '../src/booth-activity.js';
import { resetCugSheetCache } from '../src/cugsheet.js';
import { sendMagicLinkConfirm } from '../src/notification.js';

vi.mock('../src/notification.js', () => ({
  sendMagicLinkConfirm: vi.fn().mockResolvedValue(undefined),
  sendMagicLinkNotFound: vi.fn().mockResolvedValue(undefined),
}));

/**
 * Origin double. Builds a FRESH Response per call (a shared one would have its
 * body consumed by the first reader) and answers the closed-user-groups sheet
 * request that CUG enforcement now makes with an empty sheet, so the origin
 * headers stay in charge unless a test says otherwise.
 */
function mockOriginFetch(body = '<html>ok</html>', headers = {}, status = 200, sheet = []) {
  return vi.fn().mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('/closed-user-groups.json')) {
      return Promise.resolve(new Response(
        JSON.stringify({ total: sheet.length, data: sheet }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ));
    }
    return Promise.resolve(
      new Response(body, { status, headers: { 'Content-Type': 'text/html', ...headers } }),
    );
  });
}

describe('index (request routing)', () => {
  let env;

  beforeEach(() => {
    env = createMockEnv();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    resetCugSheetCache();
  });

  describe('port stripping', () => {
    // Port stripping is currently DISABLED in the worker (the block in
    // index.js is commented out). Skipped to match shipping behaviour; re-enable
    // both the worker block and this test together if port stripping is wanted.
    it.skip('redirects requests with a port to the same URL without a port', async () => {
      const request = new Request('https://mysite.com:8080/page');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(301);
      expect(resp.headers.get('location')).toBe('https://mysite.com/page');
    });
  });

  describe('drafts', () => {
    it('returns 404 for /drafts/ paths', async () => {
      const request = new Request('https://mysite.com/drafts/secret');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(404);
    });
  });

  describe('booth login navigation fragments', () => {
    it.each(['closed booth tab', 'another tab with a booth login'])('keeps the guide destination after %s', async (scenario) => {
      const cookie = scenario === 'closed booth tab'
        ? 'booth_kiosk=1' : await createMockBoothCookie(env);
      const response = await worker.fetch(new Request('https://mysite.com/adobe/booth-guide', { headers: { Cookie: cookie } }), env);
      expect(response.status).toBe(302);
      expect(response.headers.get('Location')).toBe('/auth/portal?redirect=%2Fadobe%2Fbooth-guide');
    });

    it('serves the real header, footer and language menu without redirecting booth browsers', async () => {
      const cookies = ['booth_kiosk=1', await createMockBoothCookie(env)];
      for (const cookie of cookies) {
        for (const path of ['/fragments/nav/header', '/fragments/nav/footer', '/fragments/nav/header/languages']) {
          vi.stubGlobal('fetch', mockOriginFetch('<main><div><p>Navigation fragment</p></div></main>'));
          const response = await worker.fetch(new Request(`https://mysite.com${path}?booth=1`, { headers: { Cookie: cookie } }), env);
          expect(response.status).toBe(200);
          expect(response.headers.has('Location')).toBe(false);
          expect(response.headers.get('Cache-Control')).toBe('private, no-store');
          expect(await response.text()).toBe('<main><div><p>Navigation fragment</p></div></main>');
          const [originRequest] = fetch.mock.calls.find(([input]) => input.url?.endsWith(path));
          expect(originRequest.headers.has('Cookie')).toBe(false);
        }
      }
    });

    it('does not allow other fragments, private documents or navigation lookalikes', async () => {
      vi.stubGlobal('fetch', vi.fn());
      for (const path of ['/fragments/private', '/fragments/nav/header.json', '/fragments/nav/footer/secret', '/fragments/nav/header/languages/private', '/adobe/dashboard']) {
        const response = await worker.fetch(new Request(`https://mysite.com${path}?booth=1`, { headers: { Cookie: 'booth_kiosk=1' } }), env);
        expect(response.status).toBe(302);
        expect(response.headers.get('Location')).toBe('/booth');
      }
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('identified booth activity', () => {
    it('routes lead exports without proxying them and requires an admin Adobe OAuth session', async () => {
      env.REPORT_REQUESTS = createMockBoothD1();
      vi.stubGlobal('fetch', vi.fn());
      await storeBoothActivity(env, createBoothActivity('search', 'visit', 'visitor@example.com'));
      for (const suffix of ['', '.csv']) {
        const url = `https://mysite.com/api/booth-activity${suffix}`;
        expect((await worker.fetch(new Request(url), env)).status).toBe(401);
        const staff = await createBoothSession(env, { email: 'operator@adobe.com', method: 'staff' });
        expect((await worker.fetch(new Request(url, { headers: { Cookie: `auth_token=${staff}` } }), env)).status).toBe(403);
        const oauth = await createBoothSession(env, { email: 'josec@adobe.com', method: 'oauth' });
        const response = await worker.fetch(new Request(url, { headers: { Cookie: `auth_token=${oauth}` } }), env);
        expect(response.status).toBe(200);
        expect(await response.text()).toContain('visitor@example.com');
      }
      expect(fetch).not.toHaveBeenCalled();
    });

    it('purges expired activity through the scheduled Worker entry point', async () => {
      env.REPORT_REQUESTS = createMockBoothD1();
      await storeBoothActivity(env, createBoothActivity('search', 'old', 'expired@example.com', null, Date.now() - BOOTH_RETENTION_MS - 1));
      await storeBoothActivity(env, createBoothActivity('search', 'new', 'current@example.com'));
      await worker.scheduled({}, env);
      expect([...env.REPORT_REQUESTS.events.values()].map((event) => event.email)).toEqual(['current@example.com']);
    });
  });

  describe('account folder trailing-slash redirect', () => {
    it('redirects an extension-less /accounts/** path to the slash form (308)', async () => {
      const request = new Request('https://mysite.com/accounts/s/sky');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(308);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/accounts/s/sky/');
    });

    it('preserves the query string (e.g. ?token=) on the redirect', async () => {
      const request = new Request('https://mysite.com/accounts/s/sky?token=abc');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(308);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/accounts/s/sky/?token=abc');
    });

    it('does not redirect a path that already ends in a slash', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('<html>ok</html>'));
      const request = new Request('https://mysite.com/accounts/s/sky/');
      const resp = await worker.fetch(request, env);

      expect(resp.status).not.toBe(308);
    });

    it('does not redirect a path with a file extension', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('{}'));
      const request = new Request('https://mysite.com/accounts/s/sky/index.json');
      const resp = await worker.fetch(request, env);

      expect(resp.status).not.toBe(308);
    });
  });

  describe('RUM requests', () => {
    it('proxies .rum requests without auth', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('rum-data'));
      const request = new Request('https://mysite.com/.rum/collect');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(200);
    });

    it('rejects non-allowed methods for RUM', async () => {
      const request = new Request('https://mysite.com/.rum/collect', { method: 'DELETE' });
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(405);
    });
  });

  describe('auth callback', () => {
    it('offers another sign-in attempt after an OAuth cancellation or failure', async () => {
      const req = new Request('https://mysite.com/auth/callback?error=access_denied');
      const resp = await worker.fetch(req, env);
      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?reason=authentication-failed');
      expect(resp.headers.has('Set-Cookie')).toBe(false);
    });

    it('offers recovery for expired OAuth state without inventing a missing report', async () => {
      const req = new Request('https://mysite.com/auth/callback?code=abc&state=expired');
      const resp = await worker.fetch(req, env);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?reason=authentication-failed');
    });

    it('offers recovery when the token exchange is unavailable', async () => {
      const state = { verifier: 'v', originalUrl: 'https://mysite.com/members' };
      await env.SESSIONS.put('pkce:unavailable', JSON.stringify(state));
      vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('network unavailable')));
      const req = new Request('https://mysite.com/auth/callback?code=abc&state=unavailable');
      const resp = await worker.fetch(req, env);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?reason=authentication-failed');
      expect(resp.headers.has('Set-Cookie')).toBe(false);
    });

    it('creates a session and redirects to original URL on success', async () => {
      const state = 'cb-state';
      await env.SESSIONS.put(`pkce:${state}`, JSON.stringify({
        verifier: 'v', originalUrl: 'https://mysite.com/members',
      }));

      const idToken = fakeJwt({ email: 'alice@adobe.com', name: 'Alice' });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ id_token: idToken }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ));

      const request = new Request(`https://mysite.com/auth/callback?code=abc&state=${state}`);
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/members');
      expect(resp.headers.get('Set-Cookie')).toContain('auth_token=');
      expect(resp.headers.get('Set-Cookie')).toContain('Max-Age=432000');
      const { getSession } = await import('../src/session.js');
      const token = resp.headers.get('Set-Cookie').match(/auth_token=([^;]+)/)[1];
      const session = await getSession(new Request('https://mysite.com/adobe/dashboard', { headers: { Cookie: `auth_token=${token}` } }), env);
      expect(session.exp - session.iat).toBe(432000);
    });

    it('tags the session method as oauth', async () => {
      const { getSession } = await import('../src/session.js');
      const state = 'cb-state-method';
      await env.SESSIONS.put(`pkce:${state}`, JSON.stringify({
        verifier: 'v', originalUrl: 'https://mysite.com/members',
      }));

      const idToken = fakeJwt({ email: 'alice@adobe.com', name: 'Alice' });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ id_token: idToken }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ));

      const resp = await worker.fetch(
        new Request(`https://mysite.com/auth/callback?code=abc&state=${state}`),
        env,
      );
      const newToken = resp.headers.get('Set-Cookie').match(/auth_token=([^;]+)/)[1];
      const session = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        env,
      );
      expect(session.method).toBe('oauth');
    });

    it('also sets the non-HttpOnly signed-in marker cookie', async () => {
      const state = 'cb-state-marker';
      await env.SESSIONS.put(`pkce:${state}`, JSON.stringify({
        verifier: 'v', originalUrl: 'https://mysite.com/members',
      }));

      const idToken = fakeJwt({ email: 'alice@adobe.com', name: 'Alice' });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ id_token: idToken }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ));

      const request = new Request(`https://mysite.com/auth/callback?code=abc&state=${state}`);
      const resp = await worker.fetch(request, env);

      const cookies = resp.headers.getSetCookie();
      expect(cookies.some((c) => c.startsWith('auth_token='))).toBe(true);
      expect(cookies.some((c) => c.startsWith('signed_in=1'))).toBe(true);
    });
  });

  describe('auth logout', () => {
    it('clears cookie and redirects to IMS logout', async () => {
      const request = new Request('https://mysite.com/auth/logout');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      const location = resp.headers.get('Location');
      expect(location).toContain('ims.example.com/ims/logout/v1');
      expect(location).toContain('client_id=test-client-id');
      expect(resp.headers.get('Set-Cookie')).toContain('Max-Age=0');
    });

    it('also clears the signed-in marker cookie', async () => {
      const request = new Request('https://mysite.com/auth/logout');
      const resp = await worker.fetch(request, env);

      const cookies = resp.headers.getSetCookie();
      expect(cookies.some((c) => c.startsWith('auth_token=') && c.includes('Max-Age=0'))).toBe(true);
      expect(cookies.some((c) => c.startsWith('signed_in=') && c.includes('Max-Age=0'))).toBe(true);
    });
  });

  describe('GET /auth/me', () => {
    it('returns authenticated:false with 401 when no session', async () => {
      const resp = await worker.fetch(new Request('https://mysite.com/auth/me'), env);
      expect(resp.status).toBe(401);
      expect(await resp.json()).toEqual({ authenticated: false });
    });

    it('exposes a verified identity (email + verified:true) for an oauth session', async () => {
      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, {
        email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'], method: 'oauth',
      });
      const resp = await worker.fetch(new Request('https://mysite.com/auth/me', {
        headers: { Cookie: `auth_token=${token}` },
      }), env);

      const body = await resp.json();
      expect(body.authenticated).toBe(true);
      expect(body.email).toBe('alice@adobe.com');
      expect(body.method).toBe('oauth');
      expect(body.verified).toBe(true);
      expect(body.isAdmin).toBe(false);
    });

    it.each(['oauth', 'staff', 'sharelink', 'magiclink'])('derives admin capability only from an admin OAuth session, not %s identity alone', async (method) => {
      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, { email: 'JOSEC@ADOBE.COM', groups: ['adobe.com'], method });
      const options = { headers: { Cookie: `auth_token=${token}` } };
      const response = await worker.fetch(new Request('https://mysite.com/auth/me', options), env);
      expect((await response.json()).isAdmin).toBe(method === 'oauth');
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    });

    it.each(['magiclink', 'sharelink', undefined])('withholds viewer identity for an unverified %s session', async (method) => {
      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, {
        email: 'recipient@customer.example', name: 'Recipient', groups: ['customer.example'], method,
      });
      const resp = await worker.fetch(new Request('https://mysite.com/auth/me', {
        headers: { Cookie: `auth_token=${token}` },
      }), env);

      const body = await resp.json();
      expect(body.authenticated).toBe(true);
      expect(body.method).toBe(method || null);
      expect(body.verified).toBe(false);
      expect(body.email).toBeNull();
      expect(body.name).toBeNull();
      expect(body.groups).toEqual(['customer.example']);
    });
  });

  describe('public page (no CUG)', () => {
    it('proxies to origin and returns content', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('<html>public</html>'));
      const request = new Request('https://mysite.com/about');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(200);
      const body = await resp.text();
      expect(body).toBe('<html>public</html>');
    });
  });

  describe('protected page (CUG)', () => {
    it('redirects to /login with the original path preserved when no session and CUG is required', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('<html>secret</html>', {
        'x-aem-cug-required': 'true',
      }));

      const request = new Request('https://mysite.com/members/page');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      const location = new URL(resp.headers.get('Location'));
      expect(location.pathname).toBe('/login');
      expect(location.searchParams.get('redirect')).toBe('/members/page');
    });

    it('serves content when session exists and CUG is satisfied', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('<html>members</html>', {
        'x-aem-cug-required': 'true',
        'x-aem-cug-groups': 'adobe.com',
      }));

      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, {
        email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'],
      });

      const request = new Request('https://mysite.com/members/page', {
        headers: { Cookie: `auth_token=${token}` },
      });
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(200);
      const body = await resp.text();
      expect(body).toBe('<html>members</html>');
    });
  });

  describe('portal redirect', () => {
    it('offers intake for a missing authorized account document', async () => {
      const headers = { 'x-aem-cug-required': 'true', 'x-aem-cug-groups': 'adobe.com' };
      vi.stubGlobal('fetch', mockOriginFetch('Missing report', headers, 404));
      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, { email: 'alice@adobe.com', groups: ['adobe.com'] });
      const path = 'https://mysite.com/accounts/c/customer/';
      const req = new Request(path, { headers: { Cookie: `auth_token=${token}` } });
      const resp = await worker.fetch(req, env);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/request-report?reason=unavailable');
    });

    it('retains access denial for a missing account document the customer cannot access', async () => {
      const headers = { 'x-aem-cug-required': 'true', 'x-aem-cug-groups': 'other.com' };
      vi.stubGlobal('fetch', mockOriginFetch('Missing report', headers, 404));
      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, { email: 'alice@customer.com', groups: ['customer.com'] });
      const path = 'https://mysite.com/accounts/c/customer/';
      const req = new Request(path, { headers: { Cookie: `auth_token=${token}` } });
      const resp = await worker.fetch(req, env);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/403');
    });

    it('does not turn unrelated public 404s into report requests', async () => {
      vi.stubGlobal('fetch', mockOriginFetch('Not found', {}, 404));
      const resp = await worker.fetch(new Request('https://mysite.com/missing'), env);
      expect(resp.status).toBe(404);
    });
    it('keeps homepage sign-ins on the portal lookup after OAuth', async () => {
      const req = new Request('https://mysite.com/auth/portal?redirect=%2F');
      const resp = await worker.fetch(req, env);
      const state = new URL(resp.headers.get('Location')).searchParams.get('state');
      const stored = await env.SESSIONS.get(`pkce:${state}`, 'json');
      expect(stored.originalUrl).toBe('https://mysite.com/auth/portal');
    });

    it('redirects to IMS login when no session', async () => {
      const request = new Request('https://mysite.com/auth/portal');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toContain(env.OAUTH_AUTHORIZE_URL);
    });

    it('preserves the ?redirect= deep link as the post-login destination', async () => {
      const deep = '/accounts/b/bank-of-america/insights/bankofamerica-com/cannes-2026/';
      const request = new Request(
        `https://mysite.com/auth/portal?redirect=${encodeURIComponent(deep)}`,
      );
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      const loc = new URL(resp.headers.get('Location'));
      const state = loc.searchParams.get('state');
      // The stored originalUrl must be the deep link, NOT /auth/portal — otherwise
      // the OAuth callback lands the user on the group-mapped dashboard.
      const stored = await env.SESSIONS.get(`pkce:${state}`, 'json');
      expect(stored.originalUrl).toBe(`https://mysite.com${deep}`);
    });

    it('ignores an unsafe ?redirect= and falls back to the portal URL', async () => {
      const request = new Request(
        'https://mysite.com/auth/portal?redirect=https%3A%2F%2Fevil.example.com%2Fphish',
      );
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      const state = new URL(resp.headers.get('Location')).searchParams.get('state');
      const stored = await env.SESSIONS.get(`pkce:${state}`, 'json');
      expect(stored.originalUrl).toBe('https://mysite.com/auth/portal');
    });

    it('fetches mapping and redirects to matched page when session exists', async () => {
      const mapping = JSON.stringify({
        data: [{ group: 'adobe.com', url: '/members/adobe-portal' }],
      });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(
        new Response(mapping, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ));

      const { createSession } = await import('../src/session.js');
      const token = await createSession(env, {
        email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'],
      });

      const request = new Request('https://mysite.com/auth/portal', {
        headers: { Cookie: `auth_token=${token}` },
      });
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/members/adobe-portal');
    });
  });

  describe('error handling', () => {
    it('returns 500 instead of crashing on unhandled errors', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('origin down')));
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const request = new Request('https://mysite.com/page');
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(500);
      expect(await resp.text()).toBe('Internal Server Error');
      expect(spy).toHaveBeenCalled();

      spy.mockRestore();
    });
  });

  describe('POST /auth/magiclink', () => {
    it('routes to the magic link handler and returns { result: "sent" } for a known domain', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: [{ group: 'adobe.com', url: '/members/adobe' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ));

      const request = new Request('https://mysite.com/auth/magiclink', {
        method: 'POST',
        body: JSON.stringify({ email: 'alice@adobe.com' }),
        headers: { 'Content-Type': 'application/json' },
      });
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(200);
      expect(await resp.json()).toEqual({ result: 'sent' });
      expect(sendMagicLinkConfirm).toHaveBeenCalledOnce();
      const [calledEmail, calledUrl] = sendMagicLinkConfirm.mock.calls[0];
      expect(calledEmail).toBe('alice@adobe.com');
      expect(calledUrl).toMatch(/^https:\/\/mysite\.com\/members\/adobe\?token=/);
    });

    it('returns 400 for an invalid email', async () => {
      const request = new Request('https://mysite.com/auth/magiclink', {
        method: 'POST',
        body: JSON.stringify({ email: 'bad' }),
        headers: { 'Content-Type': 'application/json' },
      });
      const resp = await worker.fetch(request, env);

      expect(resp.status).toBe(400);
    });
  });

  describe('magic link (?token=)', () => {
    it.each([
      ['oauth', 'operator@adobe.com', 'magiclink'],
      ['oauth', 'operator@adobe.com', 'sharelink'],
      ['staff', 'operator@semrush.com', 'sharelink'],
      ['oauth', 'operator@adobe.com', 'expired'],
    ])('preserves %s staff %s when opening a %s link', async (method, email, purpose) => {
      const { createSession } = await import('../src/session.js');
      const staffToken = await createSession(env, { email, name: 'Operator', groups: [email.split('@')[1]], method });
      const cookie = `auth_token=${staffToken}`;
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({
        purpose: purpose === 'expired' ? 'sharelink' : purpose,
        email: 'recipient@customer.example',
        groups: ['recipient@customer.example'],
        iat: now - 60,
        exp: purpose === 'expired' ? now - 1 : now + 3600,
      }, env.JWT_SECRET);
      const resp = await worker.fetch(new Request(`https://mysite.com/customers/test/?token=${token}&view=report`, { headers: { Cookie: cookie } }), env);
      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/customers/test/?view=report');
      expect(resp.headers.has('Set-Cookie')).toBe(false);
      expect(resp.headers.get('Cache-Control')).toBe('private, no-store');
      const me = await worker.fetch(new Request('https://mysite.com/auth/me', { headers: { Cookie: cookie } }), env);
      expect(await me.json()).toMatchObject({ email, method, verified: true });
      vi.stubGlobal('fetch', mockOriginFetch('<html>staff dashboard</html>', { 'x-aem-cug-required': 'true', 'x-aem-cug-groups': email.split('@')[1] }));
      expect((await worker.fetch(new Request('https://mysite.com/dashboard', { headers: { Cookie: cookie } }), env)).status).toBe(200);
      vi.stubGlobal('fetch', mockOriginFetch('<html>customer-only report</html>', { 'x-aem-cug-required': 'true', 'x-aem-cug-groups': 'customer.example' }));
      const denied = await worker.fetch(new Request('https://mysite.com/customer-only', { headers: { Cookie: cookie } }), env);
      expect(denied.headers.get('Location')).toBe('https://mysite.com/403');
    });

    it.each([
      ['oauth', 'viewer@customer.example', 3600],
      ['sharelink', 'operator@adobe.com', 3600],
      [undefined, 'operator@adobe.com', 3600],
      ['oauth', 'operator@adobe.com', -1],
    ])('still redeems links over a non-current-verified-staff %s %s session (ttl=%s)', async (method, email, ttl) => {
      const { createSession, createShareLinkToken, getSession } = await import('../src/session.js');
      const previous = await createSession(env, { email, method }, ttl);
      const token = await createShareLinkToken('recipient@customer.example', env, ['recipient@customer.example']);
      const resp = await worker.fetch(new Request(`https://mysite.com/customers/test/?token=${token}`, { headers: { Cookie: `auth_token=${previous}` } }), env);
      const cookie = resp.headers.get('Set-Cookie').match(/auth_token=[^;]+/)[0];
      const session = await getSession(new Request('https://mysite.com/', { headers: { Cookie: cookie } }), env);
      expect(session).toMatchObject({ email: 'recipient@customer.example', groups: ['recipient@customer.example'], method: 'sharelink' });
    });

    it('creates a session and redirects to the clean URL when token is valid', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/customers/test/');
      expect(resp.headers.get('Set-Cookie')).toContain('auth_token=');
    });

    it('tags a magic-link session method as magiclink (unverified viewer)', async () => {
      const { getSession } = await import('../src/session.js');
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'tim@apple.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );
      const newToken = resp.headers.get('Set-Cookie').match(/auth_token=([^;]+)/)[1];
      const session = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        env,
      );
      expect(session.method).toBe('magiclink');
    });

    it('tags a share-link session method as sharelink', async () => {
      const { getSession } = await import('../src/session.js');
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({
        purpose: 'sharelink', email: 'tim@apple.com', iat: now, exp: now + 30 * 24 * 60 * 60,
      }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/members/apple/?token=${token}`),
        env,
      );
      const newToken = resp.headers.get('Set-Cookie').match(/auth_token=([^;]+)/)[1];
      const session = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        env,
      );
      expect(session.method).toBe('sharelink');
    });

    it('also sets the signed-in marker when minting a session from a token', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      const cookies = resp.headers.getSetCookie();
      expect(cookies.some((c) => c.startsWith('auth_token='))).toBe(true);
      expect(cookies.some((c) => c.startsWith('signed_in=1'))).toBe(true);
    });

    it('creates a session for a valid 90-day share link token', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({
        purpose: 'sharelink', email: 'tim@apple.com', iat: now, exp: now + 90 * 24 * 60 * 60,
      }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/members/apple/?token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/members/apple/');
      expect(resp.headers.get('Set-Cookie')).toContain('auth_token=');
    });

    it('grants the share token groups (plus the recipient domain) to the session', async () => {
      const { getSession } = await import('../src/session.js');
      const now = Math.floor(Date.now() / 1000);
      // Staff recipient: token carries the page's group so they can open it.
      const token = await signedJwt({
        purpose: 'sharelink', email: 'josec@adobe.com', iat: now, exp: now + 30 * 24 * 60 * 60, groups: ['apple.com'],
      }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/members/apple/?token=${token}`),
        env,
      );

      const newToken = resp.headers.get('Set-Cookie').match(/auth_token=([^;]+)/)[1];
      const session = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        env,
      );
      expect(session.groups).toContain('apple.com'); // page group → can open the page
      expect(session.groups).toContain('adobe.com'); // own domain retained
    });

    it('redirects an expired share link to /login preserving the page', async () => {
      const iat = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60 - 10;
      const token = await signedJwt({
        purpose: 'sharelink', email: 'tim@apple.com', iat, exp: iat + 90 * 24 * 60 * 60,
      }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/members/apple/?token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?redirect=%2Fmembers%2Fapple%2F');
    });

    it('redirects an expired magic link (iat > 90 days) to /login preserving the page', async () => {
      const oldIat = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60 - 60;
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: oldIat }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?redirect=%2Fcustomers%2Ftest%2F');
    });

    it('redirects an invalid-signature token to /login preserving the page', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, 'wrong-secret');

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?redirect=%2Fcustomers%2Ftest%2F');
    });

    it('replaces an existing session cookie when a valid token is provided', async () => {
      const { createSession, getSession } = await import('../src/session.js');
      const oldSession = await createSession(env, {
        email: 'old@test.com', name: 'Old', groups: ['test.com'],
      });

      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`, {
          headers: { Cookie: `auth_token=${oldSession}` },
        }),
        env,
      );

      expect(resp.status).toBe(302);

      const newCookieHeader = resp.headers.get('Set-Cookie');
      const newToken = newCookieHeader.match(/auth_token=([^;]+)/)[1];
      const newSession = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        env,
      );
      expect(newSession.email).toBe('alice@adobe.com');
    });

    it('preserves other query params in the redirect', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?foo=bar&token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/customers/test/?foo=bar');
    });

    it('derives the group from the email domain', async () => {
      const { getSession } = await import('../src/session.js');
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@partner.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      const newToken = resp.headers.get('Set-Cookie').match(/auth_token=([^;]+)/)[1];
      const session = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        env,
      );
      expect(session.groups).toEqual(['partner.com']);
    });

    it('redirects to /expired when the token has no email claim', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      expect(resp.status).toBe(302);
      expect(resp.headers.get('Location')).toBe('https://mysite.com/login?redirect=%2Fcustomers%2Ftest%2F');
    });

    it.each(['magiclink', 'sharelink'])('gives a staff %s session a five-day cookie and signed expiry', async (purpose) => {
      const { getSession } = await import('../src/session.js');
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose, email: 'alice@adobe.com', iat: now, exp: now + 3600 }, env.JWT_SECRET);
      const response = await worker.fetch(
        new Request(`https://mysite.com/adobe/dashboard?token=${token}`),
        env,
      );
      expect(response.status).toBe(302);
      const cookie = response.headers.getSetCookie().find((value) => value.startsWith('auth_token='));
      expect(cookie).toContain('Max-Age=432000');
      const session = await getSession(new Request('https://mysite.com/adobe/dashboard', { headers: { Cookie: cookie.split(';')[0] } }), env);
      expect(session.exp - session.iat).toBe(432000);
      expect(session.method).toBe(purpose);
    });

    it('gives a customer magic-link session the short 4h TTL', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'tim@apple.com', iat: now }, env.JWT_SECRET);

      const resp = await worker.fetch(
        new Request(`https://mysite.com/customers/test/?token=${token}`),
        env,
      );

      const cookies = resp.headers.getSetCookie();
      const authCookie = cookies.find((c) => c.startsWith('auth_token='));
      expect(authCookie).toContain('Max-Age=14400');
    });
  });

  describe('POST /auth/staff-login', () => {
    it('routes to the staff-login handler and mints a 5-day session', async () => {
      const { sha256hex } = await import('../src/stafflogin.js');
      const staffEnv = createMockEnv({
        EVENT_STAFF_CREDENTIALS: `cannes:${await sha256hex('pw')}`,
        EVENT_CRED_EPOCH: '1',
      });
      const req = new Request('https://mysite.com/auth/staff-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'cannes', password: 'pw' }),
      });
      const resp = await worker.fetch(req, staffEnv);

      expect(resp.status).toBe(200);
      const cookies = resp.headers.getSetCookie();
      const authCookie = cookies.find((c) => c.startsWith('auth_token='));
      expect(authCookie).toBeTruthy();
      expect(authCookie).toContain('Max-Age=432000');

      const { getSession } = await import('../src/session.js');
      const newToken = authCookie.match(/auth_token=([^;]+)/)[1];
      const session = await getSession(
        new Request('https://mysite.com/', { headers: { Cookie: `auth_token=${newToken}` } }),
        staffEnv,
      );
      expect(session.method).toBe('staff');
    });

    it('rejects bad credentials with 401', async () => {
      const { sha256hex } = await import('../src/stafflogin.js');
      const staffEnv = createMockEnv({
        EVENT_STAFF_CREDENTIALS: `cannes:${await sha256hex('pw')}`,
        EVENT_CRED_EPOCH: '1',
      });
      const req = new Request('https://mysite.com/auth/staff-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'cannes', password: 'wrong' }),
      });
      const resp = await worker.fetch(req, staffEnv);
      expect(resp.status).toBe(401);
    });
  });

  describe('BEI display-time renaming', () => {
    it('renames proxied JSON and names stored report PDFs only when switched on', async () => {
      const sheet = JSON.stringify({ data: [{ Title: 'Digital Opportunity Report', Path: '/a/' }] });
      const pdfPath = '/example-report/luma/luma-digital-opportunity-v2-report.pdf';
      const origin = (body, type) => vi.fn().mockImplementation(() => Promise.resolve(
        new Response(body, { headers: { 'Content-Type': type } }),
      ));
      const on = createMockEnv({ BEI_RENAME_LEGACY_NAMES: 'true' });

      vi.stubGlobal('fetch', origin(sheet, 'application/json'));
      const renamed = await worker.fetch(new Request('https://mysite.com/data/reports.json'), on);
      expect(await renamed.json()).toEqual({ data: [{ Title: 'Adobe Brand Experiences Intelligence Report', Path: '/a/' }] });
      const kept = await worker.fetch(new Request('https://mysite.com/data/reports.json'), env);
      expect(await kept.text()).toBe(sheet);

      vi.stubGlobal('fetch', origin('%PDF', 'application/pdf'));
      const pdf = await worker.fetch(new Request(`https://mysite.com${pdfPath}`), on);
      expect(pdf.headers.get('Content-Disposition')).toBe('inline; filename="luma-brand-experiences-intelligence-report.pdf"');
      const plain = await worker.fetch(new Request(`https://mysite.com${pdfPath}`), env);
      expect(plain.headers.has('Content-Disposition')).toBe(false);
    });
  });
});
