import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createSession, getSession, sessionCookie, clearSessionCookie, verifyMagicLink, createMagicLinkToken,
  createShareLinkToken, verifyShareLink, signedInMarkerCookie, clearSignedInMarkerCookie,
  EVENT_SESSION_TTL, staffDomains, isStaffEmail, sessionTtlForEmail, isVerifiedMethod,
  hasBoothBoundary, isBoothUrl,
} from '../src/session.js';
import { createMockEnv, signedJwt } from './helpers.js';

function payloadOf(token) {
  return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
}

describe('explicit booth request boundary', () => {
  const origin = 'https://portal.example';
  const cookie = 'booth_kiosk=1; booth_session=expired; booth_device=legacy; booth_context=old';

  it.each(['/adobe/booth-guide', '/adobe/dashboard', '/accounts/e/example/', '/auth/me', '/auth/portal', '/auth/callback?state=test'])('does not classify %s by old or current booth cookies', (path) => {
    expect(hasBoothBoundary(new Request(`${origin}${path}`, { headers: { Cookie: cookie } }))).toBe(false);
  });

  it.each(['/booth', '/auth/booth/status', '/accounts/e/example/?booth=1', '/login?staff&redirect=%2Fbooth', '/auth/portal?redirect=%2Fbooth%3Ftouchscreen%3D1', '/login?exit-booth'])('restricts explicit booth request %s without requiring cookies', (path) => {
    expect(hasBoothBoundary(new Request(`${origin}${path}`))).toBe(true);
  });

  it('inherits booth mode for same-origin subresources, never a new document or foreign referrer', () => {
    const headers = { Cookie: cookie, Referer: `${origin}/accounts/e/example/?booth=1` };
    expect(hasBoothBoundary(new Request(`${origin}/auth/me`, { headers }))).toBe(true);
    expect(hasBoothBoundary(new Request(`${origin}/adobe/booth-guide`, { headers: { ...headers, 'Sec-Fetch-Mode': 'navigate' } }))).toBe(false);
    expect(hasBoothBoundary(new Request(`${origin}/adobe/booth-guide`, { headers: { ...headers, 'Sec-Fetch-Dest': 'document' } }))).toBe(false);
    expect(hasBoothBoundary(new Request(`${origin}/auth/me`, { headers: { Referer: 'https://foreign.example/booth' } }))).toBe(false);
    expect(isBoothUrl(new URL(`${origin}/login?redirect=//foreign.example/booth`))).toBe(false);
    expect(isBoothUrl(new URL(`${origin}/login?redirect=%2F%5Cforeign.example%2Fbooth`))).toBe(false);
  });
});

describe('staff-domain helpers', () => {
  it('treats adobe.com and semrush.com as staff by default', () => {
    const env = createMockEnv();
    expect(isStaffEmail('a@adobe.com', env)).toBe(true);
    expect(isStaffEmail('b@semrush.com', env)).toBe(true);
    expect(isStaffEmail('c@apple.com', env)).toBe(false);
  });

  it('sessionTtlForEmail returns 5 days for staff, default for others', () => {
    const env = createMockEnv();
    expect(sessionTtlForEmail('a@adobe.com', env)).toBe(432000);
    expect(sessionTtlForEmail('b@semrush.com', env)).toBe(432000);
    expect(sessionTtlForEmail('c@apple.com', env)).toBe(14400);
  });

  it('staffDomains honours STAFF_DOMAINS override', () => {
    const env = createMockEnv({ STAFF_DOMAINS: 'foo.com' });
    expect(staffDomains(env).has('foo.com')).toBe(true);
    expect(isStaffEmail('a@adobe.com', env)).toBe(false);
  });
});

describe('createSession ttl + gen_epoch', () => {
  it('honours an explicit ttl in the JWT exp', async () => {
    const env = createMockEnv();
    const token = await createSession(env, { email: 'a@adobe.com', name: 'A', groups: ['adobe.com'] }, EVENT_SESSION_TTL);
    const payload = payloadOf(token);
    expect(payload.exp - payload.iat).toBe(EVENT_SESSION_TTL);
    expect(payload.gen_epoch).toBeUndefined();
  });

  it('writes gen_epoch when present on userInfo', async () => {
    const env = createMockEnv();
    const token = await createSession(env, { email: 'a@adobe.com', name: 'A', groups: ['adobe.com'], gen_epoch: '1' }, EVENT_SESSION_TTL);
    expect(payloadOf(token).gen_epoch).toBe('1');
  });
});

describe('createSession method (login provenance)', () => {
  it('records a known method in the payload', async () => {
    const env = createMockEnv();
    const token = await createSession(env, {
      email: 'a@adobe.com', name: 'A', groups: ['adobe.com'], method: 'oauth',
    });
    expect(payloadOf(token).method).toBe('oauth');
  });

  it('omits an unknown/absent method rather than trusting arbitrary input', async () => {
    const env = createMockEnv();
    const bogus = await createSession(env, {
      email: 'a@adobe.com', name: 'A', groups: ['adobe.com'], method: 'spoofed',
    });
    expect(payloadOf(bogus).method).toBeUndefined();
    const none = await createSession(env, { email: 'a@adobe.com', name: 'A', groups: ['adobe.com'] });
    expect(payloadOf(none).method).toBeUndefined();
  });
});

describe('isVerifiedMethod', () => {
  it('treats interactive logins (oauth, staff) as verified', () => {
    expect(isVerifiedMethod('oauth')).toBe(true);
    expect(isVerifiedMethod('staff')).toBe(true);
  });
  it('treats link-borne sessions (magiclink, sharelink) as unverified', () => {
    expect(isVerifiedMethod('magiclink')).toBe(false);
    expect(isVerifiedMethod('sharelink')).toBe(false);
  });
  it('treats missing/unknown method as unverified', () => {
    expect(isVerifiedMethod(undefined)).toBe(false);
    expect(isVerifiedMethod(null)).toBe(false);
    expect(isVerifiedMethod('whatever')).toBe(false);
  });
});

describe('sessionCookie maxAge', () => {
  it('uses the provided maxAge', () => {
    expect(sessionCookie('tok', EVENT_SESSION_TTL)).toContain(`Max-Age=${EVENT_SESSION_TTL}`);
  });
  it('defaults to the 4h session TTL', () => {
    expect(sessionCookie('tok')).toContain('Max-Age=14400');
  });
});

describe('getSession gen_epoch kill switch', () => {
  function cookieReq(token) {
    return new Request('https://mysite.com/x', { headers: { Cookie: `auth_token=${token}` } });
  }
  it('accepts a token whose gen_epoch matches env', async () => {
    const env = createMockEnv({ EVENT_CRED_EPOCH: '2' });
    const token = await createSession(env, { email: 'a@adobe.com', name: 'A', groups: ['adobe.com'], gen_epoch: '2' }, EVENT_SESSION_TTL);
    const session = await getSession(cookieReq(token), env);
    expect(session?.email).toBe('a@adobe.com');
  });
  it('rejects a token whose gen_epoch no longer matches env', async () => {
    const env = createMockEnv({ EVENT_CRED_EPOCH: '2' });
    const token = await createSession(env, { email: 'a@adobe.com', name: 'A', groups: ['adobe.com'], gen_epoch: '1' }, EVENT_SESSION_TTL);
    const session = await getSession(cookieReq(token), env);
    expect(session).toBeNull();
  });
  it('leaves tokens without gen_epoch untouched', async () => {
    const env = createMockEnv({ EVENT_CRED_EPOCH: '2' });
    const token = await createSession(env, { email: 'a@adobe.com', name: 'A', groups: ['adobe.com'] }, EVENT_SESSION_TTL);
    const session = await getSession(cookieReq(token), env);
    expect(session?.email).toBe('a@adobe.com');
  });
});

describe('session (JWT)', () => {
  let env;

  beforeEach(() => {
    env = createMockEnv();
    vi.restoreAllMocks();
  });

  describe('createSession', () => {
    it('returns a three-part JWT string', async () => {
      const userInfo = { email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'] };
      const token = await createSession(env, userInfo);

      expect(typeof token).toBe('string');
      const parts = token.split('.');
      expect(parts.length).toBe(3);
    });

    it('embeds user info in the payload', async () => {
      const userInfo = { email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'] };
      const token = await createSession(env, userInfo);

      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      expect(payload.email).toBe('alice@adobe.com');
      expect(payload.name).toBe('Alice');
      expect(payload.groups).toEqual(['adobe.com']);
      expect(payload.iat).toBeGreaterThan(0);
      expect(payload.exp).toBe(payload.iat + 14400);
    });
  });

  describe('getSession', () => {
    it('returns payload when token is valid', async () => {
      const userInfo = { email: 'bob@test.com', name: 'Bob', groups: ['test.com'] };
      const token = await createSession(env, userInfo);

      const request = new Request('https://mysite.com/', {
        headers: { Cookie: `auth_token=${token}` },
      });
      const session = await getSession(request, env);

      expect(session.email).toBe('bob@test.com');
      expect(session.groups).toEqual(['test.com']);
    });

    it('returns null when no cookie is present', async () => {
      const request = new Request('https://mysite.com/');
      const session = await getSession(request, env);

      expect(session).toBeNull();
    });

    it('returns null when token has invalid signature', async () => {
      const userInfo = { email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'] };
      const token = await createSession(env, userInfo);
      const tampered = token.slice(0, -4) + 'XXXX';

      const request = new Request('https://mysite.com/', {
        headers: { Cookie: `auth_token=${tampered}` },
      });
      const session = await getSession(request, env);

      expect(session).toBeNull();
    });

    it('returns null (does not throw) for a malformed token with non-base64url parts', async () => {
      // Regression: a mangled magic link (e.g. `not.a.realtoken`) made atob/
      // JSON.parse throw inside verifyJwt, surfacing as a 500 instead of a clean
      // null → /expired redirect.
      for (const bad of ['not.a.realtoken', 'a.b.c', '%%%.@@@.&&&', '..']) {
        const request = new Request('https://mysite.com/', {
          headers: { Cookie: `auth_token=${bad}` },
        });
        // eslint-disable-next-line no-await-in-loop
        const session = await getSession(request, env);
        expect(session).toBeNull();
      }
    });

    it('returns null when token is expired', async () => {
      vi.spyOn(Date, 'now')
        .mockReturnValueOnce(1000 * 1000)    // createSession: iat = 1000 (exp = 1000 + SESSION_TTL)
        .mockReturnValueOnce(999999 * 1000); // getSession: way past exp

      const userInfo = { email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'] };
      const token = await createSession(env, userInfo);

      const request = new Request('https://mysite.com/', {
        headers: { Cookie: `auth_token=${token}` },
      });
      const session = await getSession(request, env);

      expect(session).toBeNull();
    });

    it('returns null when token is signed with a different secret', async () => {
      const userInfo = { email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'] };
      const otherEnv = createMockEnv({ JWT_SECRET: 'other-secret' });
      const token = await createSession(otherEnv, userInfo);

      const request = new Request('https://mysite.com/', {
        headers: { Cookie: `auth_token=${token}` },
      });
      const session = await getSession(request, env);

      expect(session).toBeNull();
    });

    it('parses auth_token cookie among multiple cookies', async () => {
      const userInfo = { email: 'carol@adobe.com', name: 'Carol', groups: ['adobe.com'] };
      const token = await createSession(env, userInfo);

      const request = new Request('https://mysite.com/', {
        headers: { Cookie: `other=abc; auth_token=${token}; another=xyz` },
      });
      const session = await getSession(request, env);

      expect(session.email).toBe('carol@adobe.com');
    });
  });

  describe('cookie helpers', () => {
    it('sessionCookie sets HttpOnly, Secure, SameSite=Lax with Max-Age', () => {
      const cookie = sessionCookie('jwt-token-here');
      expect(cookie).toBe('auth_token=jwt-token-here; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=14400');
    });

    it('clearSessionCookie expires the cookie', () => {
      const cookie = clearSessionCookie();
      expect(cookie).toContain('Max-Age=0');
      expect(cookie).toContain('auth_token=;');
    });
  });

  describe('signedInMarkerCookie', () => {
    it('is readable by JS (not HttpOnly) and outlives the session by a day', () => {
      const cookie = signedInMarkerCookie();
      expect(cookie).toContain('signed_in=1');
      expect(cookie).toContain('Path=/');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).not.toContain('HttpOnly');
      expect(cookie).toContain(`Max-Age=${14400 + 86400}`);
    });

    it('clearSignedInMarkerCookie expires the marker', () => {
      const cookie = clearSignedInMarkerCookie();
      expect(cookie).toContain('signed_in=');
      expect(cookie).toContain('Max-Age=0');
      expect(cookie).not.toContain('HttpOnly');
    });
  });

  describe('verifyMagicLink', () => {
    it('returns payload for a valid fresh token', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, env.JWT_SECRET);

      const result = await verifyMagicLink(token, env);

      expect(result.email).toBe('alice@adobe.com');
      expect(result.iat).toBe(now);
    });

    it('returns null when iat is older than 90 days', async () => {
      const oldIat = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60 - 60;
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: oldIat }, env.JWT_SECRET);

      const result = await verifyMagicLink(token, env);

      expect(result).toBeNull();
    });

    it('returns null when email is missing', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', iat: now }, env.JWT_SECRET);

      const result = await verifyMagicLink(token, env);

      expect(result).toBeNull();
    });

    it('returns null when iat is missing', async () => {
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com' }, env.JWT_SECRET);

      const result = await verifyMagicLink(token, env);

      expect(result).toBeNull();
    });

    it('returns null when signature is wrong', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: now }, 'wrong-secret');

      const result = await verifyMagicLink(token, env);

      expect(result).toBeNull();
    });

    it('accepts a token at exactly the 90-day boundary', async () => {
      const fixedNow = 2000000000;
      vi.spyOn(Date, 'now').mockReturnValue(fixedNow * 1000);

      const boundary = fixedNow - 90 * 24 * 60 * 60;
      const token = await signedJwt({ purpose: 'magiclink', email: 'alice@adobe.com', iat: boundary }, env.JWT_SECRET);
      const result = await verifyMagicLink(token, env);

      vi.restoreAllMocks();
      expect(result).not.toBeNull();
    });

    it('rejects a token missing the magiclink purpose claim', async () => {
      // a regular session token should NOT be accepted by verifyMagicLink
      const sessionToken = await createSession(env, { email: 'alice@adobe.com', name: 'Alice', groups: ['adobe.com'] });
      const result = await verifyMagicLink(sessionToken, env);
      expect(result).toBeNull();
    });
  });

  describe('createMagicLinkToken', () => {
    it('returns a three-part JWT string', async () => {
      const token = await createMagicLinkToken('alice@adobe.com', env);

      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3);
    });

    it('produces a token that verifyMagicLink accepts (round-trip)', async () => {
      const before = Math.floor(Date.now() / 1000);
      const token = await createMagicLinkToken('alice@adobe.com', env);

      const result = await verifyMagicLink(token, env);

      expect(result).not.toBeNull();
      expect(result.email).toBe('alice@adobe.com');
      expect(result.iat).toBeGreaterThanOrEqual(before);
      expect(result.exp).toBeUndefined();
    });

    it('embeds email and iat in the payload, no exp', async () => {
      const before = Math.floor(Date.now() / 1000);
      const token = await createMagicLinkToken('bob@test.com', env);
      const after = Math.floor(Date.now() / 1000);

      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));

      expect(payload.purpose).toBe('magiclink');
      expect(payload.email).toBe('bob@test.com');
      expect(payload.iat).toBeGreaterThanOrEqual(before);
      expect(payload.iat).toBeLessThanOrEqual(after);
      expect(payload.exp).toBeUndefined();
    });
  });

  describe('createShareLinkToken / verifyShareLink', () => {
    it('embeds purpose=sharelink, email and a 90-day exp', async () => {
      const before = Math.floor(Date.now() / 1000);
      const token = await createShareLinkToken('alice@adobe.com', env);

      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      expect(payload.purpose).toBe('sharelink');
      expect(payload.email).toBe('alice@adobe.com');
      expect(payload.iat).toBeGreaterThanOrEqual(before);
      expect(payload.exp).toBe(payload.iat + 90 * 24 * 60 * 60);
    });

    it('round-trips through verifyShareLink', async () => {
      const token = await createShareLinkToken('alice@adobe.com', env);
      const result = await verifyShareLink(token, env);
      expect(result).not.toBeNull();
      expect(result.email).toBe('alice@adobe.com');
      expect(result.purpose).toBe('sharelink');
    });

    it('rejects a share link issued more than 90 days ago', async () => {
      const iat = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60 - 10;
      const claims = { purpose: 'sharelink', email: 'alice@adobe.com', iat, exp: iat + 90 * 24 * 60 * 60 };
      const token = await signedJwt(claims, env.JWT_SECRET);
      expect(await verifyShareLink(token, env)).toBeNull();
    });

    it('extends a link issued under the 30-day policy to 90 days from issue', async () => {
      const fixedNow = 2000000000;
      vi.spyOn(Date, 'now').mockReturnValue(fixedNow * 1000);
      const iat = fixedNow - 45 * 24 * 60 * 60;
      const claims = { purpose: 'sharelink', email: 'alice@adobe.com', iat, exp: iat + 30 * 24 * 60 * 60 };
      const token = await signedJwt(claims, env.JWT_SECRET);

      const result = await verifyShareLink(token, env);
      vi.restoreAllMocks();

      expect(result).toMatchObject({ email: 'alice@adobe.com', exp: iat + 90 * 24 * 60 * 60 });
    });

    it('rejects a share link without a valid issue time', async () => {
      const now = Math.floor(Date.now() / 1000);
      for (const iat of [undefined, '1', now + 60]) {
        const claims = { purpose: 'sharelink', email: 'alice@adobe.com', iat, exp: now + 60 };
        const token = await signedJwt(claims, env.JWT_SECRET);
        expect(await verifyShareLink(token, env)).toBeNull();
      }
    });

    it('rejects a magic link token (wrong purpose)', async () => {
      const token = await createMagicLinkToken('alice@adobe.com', env);
      expect(await verifyShareLink(token, env)).toBeNull();
    });

    it('verifyMagicLink rejects a share link token (wrong purpose)', async () => {
      const token = await createShareLinkToken('alice@adobe.com', env);
      expect(await verifyMagicLink(token, env)).toBeNull();
    });

    it('rejects a tampered signature', async () => {
      const token = await createShareLinkToken('alice@adobe.com', env);
      const tampered = `${token.slice(0, -3)}xxx`;
      expect(await verifyShareLink(tampered, env)).toBeNull();
    });
  });
});
