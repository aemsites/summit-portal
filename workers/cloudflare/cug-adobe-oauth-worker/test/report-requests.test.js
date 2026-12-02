import { describe, it, expect, vi, beforeEach } from 'vitest';
import ExcelJS from 'exceljs';
import {
  BOOTH_REQUEST_SOURCE,
  handleBoothReportRequest,
  handleReportRequests,
  normaliseRequest,
  normaliseWebsite,
  reportRequestsAuthorisation,
  reportRequestsCsv,
  reportRequestsExcel,
} from '../src/report-requests.js';
import { createMockD1, createMockEnv } from './helpers.js';

const TURNSTILE_RESPONSE = new Response(JSON.stringify({ success: true }), {
  status: 200,
  headers: { 'Content-Type': 'application/json' },
});

function environment() {
  return createMockEnv({
    REPORT_REQUESTS: createMockD1(),
    TURNSTILE_SECRET_KEY: 'turnstile-secret',
    IDEMPOTENCY_SALT: 'idempotency-salt',
    RATE_LIMIT_SALT: 'rate-limit-salt',
  });
}

function request(body, key = 'request-key-1234') {
  return new Request('https://mysite.com/api/report-requests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
      'CF-Connecting-IP': '192.0.2.1',
    },
    body: JSON.stringify({ ...body, turnstileToken: 'turnstile-token' }),
  });
}

const validBody = {
  fullName: '  Jordan   Lee ',
  email: ' Jordan@Example.COM ',
  company: ' Northstar  Commerce ',
  website: 'HTTPS://www.Example.com/growth/',
  jobTitle: 'VP, Digital',
  primaryMarket: 'North America',
  requestSource: '  Adobe Summit,   London ',
  consent: true,
};
const PUBLIC_CAMPAIGN_ID = '2a6aa96b-8078-4efb-8d16-cd0d79645589';

describe('report requests', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(TURNSTILE_RESPONSE.clone())));
  });

  it('normalises website hostnames and optional paths', () => {
    expect(normaliseWebsite(' Example.COM/path/ ')).toBe('example.com/path');
    expect(normaliseWebsite('https://www.example.com')).toBe('example.com');
    expect(normaliseWebsite('mailto:person@example.com')).toBeNull();
    expect(normaliseWebsite('example.com?campaign=x')).toBeNull();
  });

  it.each(['seller@adobe.com', 'josec+report@adobe.com'])('withholds contact fields and identity search from non-admin %s', async (email) => {
    const env = environment();
    await handleReportRequests(request(validBody), env, null);
    const session = { email, method: 'oauth' };
    const list = await handleReportRequests(new Request('https://mysite.com/api/report-requests'), env, session);
    const body = await list.json();
    expect(body.isAdmin).toBe(false);
    expect(body.requests).toHaveLength(1);
    expect(body.requests[0]).not.toHaveProperty('full_name');
    expect(body.requests[0]).not.toHaveProperty('email');
    expect(JSON.stringify(body)).not.toMatch(/Jordan|jordan@example.com|search_text|consented_at/);
    for (const path of ['/api/report-requests', '/api/report-requests.csv']) {
      for (const query of ['jordan', 'jordan@example.com']) {
        const response = await handleReportRequests(new Request(`https://mysite.com${path}?q=${encodeURIComponent(query)}`), env, session);
        if (path.endsWith('.csv')) expect((await response.text()).trim().split('\r\n')).toHaveLength(1);
        else expect((await response.json()).requests).toEqual([]);
      }
    }
    const csv = await (await handleReportRequests(new Request('https://mysite.com/api/report-requests.csv?q=northstar'), env, session)).text();
    expect(csv).toContain('Northstar Commerce');
    expect(csv).not.toMatch(/jordan|Jordan|Access Emails|Representative Email|Customer Name/);
    expect(csv.split('\r\n')[1]).toBe(`"Northstar Commerce","example.com/growth","Public request form","","","${body.requests[0].submitted_at}"`);
  });

  it.each(['josec@adobe.com', 'nglauser@adobe.com', 'ebill@adobe.com', 'constantinp@adobe.com', 'JOSEC@ADOBE.COM'])(
    'keeps contact details and identity search for admin %s',
    async (email) => {
      const env = environment();
      await handleReportRequests(request(validBody), env, null);
      const session = { email, method: 'oauth' };
      const list = await handleReportRequests(new Request('https://mysite.com/api/report-requests?q=jordan'), env, session);
      expect(await list.json()).toMatchObject({
        isAdmin: true,
        requests: [{ full_name: 'Jordan Lee', email: 'jordan@example.com' }],
      });
      const csv = await (await handleReportRequests(new Request('https://mysite.com/api/report-requests.csv?q=jordan'), env, session)).text();
      expect(csv).toContain('"jordan@example.com"');
      expect(csv).toContain('"Jordan Lee"');
      expect(csv).toContain('"Customer Name"');
    },
  );

  it('validates required fields and does not permit honeypot data', () => {
    expect(normaliseRequest({ ...validBody, fullName: '' }).error).toContain('first and last name');
    expect(normaliseRequest({ ...validBody, consent: false }).error).toContain('agree');
    expect(normaliseRequest({ ...validBody, websiteConfirm: 'bot content' }).error).toBeTruthy();
    expect(normaliseRequest({ ...validBody, fullName: { value: 'Jordan Lee' } }).error).toContain('first and last name');
  });

  it.each([
    'employee@adobe.com',
    ' Employee+report@SEMRUSH.COM ',
    'employee@team.adobe.com',
    'employee@team.eu.semrush.com',
  ])('rejects internal email %s without verification or storage', async (email) => {
    const env = environment();
    const response = await handleReportRequests(request({ ...validBody, email }), env, null);
    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ error: 'Adobe and Semrush employees should use the internal platform. This form is only for tracking report requests directly from customers.' });
    expect(fetch).not.toHaveBeenCalled();
    expect(env.REPORT_REQUESTS.requests.size).toBe(0);
    expect(env.SESSIONS.store.size).toBe(0);
  });

  it.each([
    'customer@example.com',
    'customer@notadobe.com',
    'customer@notsemrush.com',
    'customer@adobe.com.example.com',
    'customer@semrush.com.example.com',
    'adobe.com@example.com',
  ])('keeps customer email %s eligible', (email) => {
    expect(normaliseRequest({ ...validBody, email }).value.email).toBe(email);
  });

  it('ignores legacy client source data and preserves the compatible name length', () => {
    for (const requestSource of ['', '   ', null, 123, {}, 'a'.repeat(201)]) {
      const { value } = normaliseRequest({ ...validBody, requestSource });
      expect(value.requestSource).toBe('Public request form');
    }
    const { requestSource: omitted, ...legacy } = validBody;
    expect(normaliseRequest(legacy).value.requestSource).toBe('Public request form');
    expect(normaliseRequest({ ...validBody, fullName: `${'A'.repeat(60)} ${'B'.repeat(60)}` }).value.fullName).toHaveLength(121);
  });

  it.each([undefined, null, {}, 'not-a-uuid', PUBLIC_CAMPAIGN_ID.toUpperCase(), `${PUBLIC_CAMPAIGN_ID}\n`])(
    'accepts a public request without attribution for %j',
    async (publicCampaignId) => {
      const env = environment();
      const submission = request({ ...validBody, publicCampaignId });
      const response = await handleReportRequests(submission, env, null);
      expect(response.status).toBe(201);
      expect([...env.REPORT_REQUESTS.requests.values()][0].public_campaign_id).toBeNull();
    },
  );

  it('rejects non-JSON and unavailable persistence with non-cacheable errors', async () => {
    const nonJson = await handleReportRequests(new Request('https://mysite.com/api/report-requests', {
      method: 'POST',
      body: 'fullName=Jordan',
    }), environment(), null);
    expect(nonJson.status).toBe(400);
    expect(nonJson.headers.get('Cache-Control')).toBe('private, no-store');

    const unavailable = await handleReportRequests(request(validBody), createMockEnv(), null);
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('allows the public AEM delivery origins to submit report requests to act.aem.now', async () => {
    const origin = 'https://main--summit-portal--aemsites.aem.page';
    const response = await handleReportRequests(new Request('https://act.aem.now/api/report-requests', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,idempotency-key',
      },
    }), environment(), null);
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Idempotency-Key');
  });

  it('stores normalised data, consent provenance, and no Turnstile or IP data', async () => {
    const env = environment();
    const response = await handleReportRequests(request(validBody), env, null);
    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    const result = await response.json();
    const stored = env.REPORT_REQUESTS.requests.get(result.requestId);
    expect(stored).toMatchObject({
      full_name: 'Jordan Lee',
      email: 'jordan@example.com',
      company: 'Northstar Commerce',
      website: 'example.com/growth',
      request_source: 'Public request form',
      consent_version: 'adobe-privacy-v1',
    });
    expect(stored).not.toHaveProperty('turnstile_token');
    expect(stored).not.toHaveProperty('ip');
    expect(stored.search_text).toContain('public request form');
    const session = { email: 'employee@adobe.com', method: 'oauth' };
    const list = await handleReportRequests(new Request('https://mysite.com/api/report-requests?q=public%20request'), env, session);
    expect((await list.json()).requests).toMatchObject([{ request_source: 'Public request form' }]);
  });

  it('lists and exports only trusted campaign details once the mapping arrives', async () => {
    const env = environment();
    env.DIH_REPORT_REQUEST_HUB_ORIGIN = 'https://hub.example';
    const session = { email: 'josec@adobe.com', method: 'oauth' };
    const csv = () => handleReportRequests(new Request('https://mysite.com/api/report-requests.csv?q=northstar'), env, session);
    const list = async (viewer) => {
      const response = await handleReportRequests(new Request('https://mysite.com/api/report-requests?q=northstar'), env, viewer);
      return (await response.json()).requests;
    };
    const response = await handleReportRequests(request({
      ...validBody,
      publicCampaignId: PUBLIC_CAMPAIGN_ID,
      campaignName: 'Untrusted campaign',
      hubCampaignId: 'untrusted',
      campaignUrl: 'https://untrusted.example',
    }), env, null);
    expect(response.status).toBe(201);
    const [stored] = env.REPORT_REQUESTS.requests.values();
    expect(stored.public_campaign_id).toBe(PUBLIC_CAMPAIGN_ID);
    const lead = '"Northstar Commerce","example.com/growth","jordan@example.com","Public request form"';
    const tail = `,"${stored.submitted_at}","Jordan Lee"`;
    const [pending] = await list(session);
    expect(pending).not.toHaveProperty('campaign_name');
    expect(pending).not.toHaveProperty('campaign_link');
    expect((await (await csv()).text()).split('\r\n')[1]).toBe(`${lead},"",""${tail}`);

    env.REPORT_REQUESTS.campaigns.set(PUBLIC_CAMPAIGN_ID, {
      campaign_name: '=Synthetic, "Event"',
      hub_campaign_id: 'campaign/test',
    });
    const exported = await (await csv()).text();
    const campaignLink = 'https://hub.example/insights-campaigns/campaign%2Ftest';
    expect(exported.split('\r\n')[1]).toBe(`${lead},"'=Synthetic, ""Event""","${campaignLink}"${tail}`);
    expect(exported).not.toContain(PUBLIC_CAMPAIGN_ID);
    const [mapped] = await list({ email: 'staff@adobe.com', method: 'oauth' });
    expect(mapped).toMatchObject({ campaign_name: '=Synthetic, "Event"', campaign_link: campaignLink });
    for (const field of ['public_campaign_id', 'hub_campaign_id', 'full_name', 'email']) {
      expect(mapped).not.toHaveProperty(field);
    }
    env.DIH_REPORT_REQUEST_HUB_ORIGIN = 'http://hub.example';
    const [withoutLink] = await list(session);
    expect(withoutLink.campaign_name).toBe('=Synthetic, "Event"');
    expect(withoutLink).not.toHaveProperty('campaign_link');
  });

  it.each(['josec@adobe.com', 'staff@adobe.com'])(
    'filters campaigns with search, pagination and CSV for %s',
    async (email) => {
      const env = environment();
      const session = { email, method: 'oauth' };
      env.REPORT_REQUESTS.campaigns.set(PUBLIC_CAMPAIGN_ID, {
        campaign_name: 'Summit 100%_\\ & Forum',
        hub_campaign_id: 'synthetic-campaign',
      });
      const row = {
        company: 'Northstar',
        website: 'northstar.example',
        full_name: 'Synthetic Customer',
        email: 'customer@example.com',
        search_text: 'northstar synthetic customer customer@example.com',
        submitted_at: '2026-11-26T10:00:00Z',
        public_campaign_id: PUBLIC_CAMPAIGN_ID,
      };
      for (let index = 0; index < 51; index += 1) {
        const id = `match-${String(index).padStart(2, '0')}`;
        env.REPORT_REQUESTS.requests.set(id, { ...row, request_id: id });
      }
      env.REPORT_REQUESTS.requests.set('unmapped', { ...row, request_id: 'unmapped', public_campaign_id: null });
      env.REPORT_REQUESTS.requests.set('pending', { ...row, request_id: 'pending', public_campaign_id: 'unknown' });
      env.REPORT_REQUESTS.requests.set('other-company', { ...row, request_id: 'other-company', company: 'Other', website: 'other.example', search_text: 'other' });
      const params = new URLSearchParams({ q: 'northstar', campaign: ' SuMMIT   100%_\\ ' });
      const get = (path, filters = params) => handleReportRequests(new Request(`https://mysite.com/api/report-requests${path}?${filters}`), env, session);
      const first = await (await get('')).json();
      expect(first.requests).toHaveLength(50);
      expect(first.requests[0].request_id).toBe('match-50');
      expect(first.requests.every((record) => record.campaign_name === 'Summit 100%_\\ & Forum')).toBe(true);
      if (email === 'staff@adobe.com') {
        expect(JSON.stringify(first)).not.toMatch(/Synthetic Customer|customer@example.com/);
      }
      const nextParams = new URLSearchParams(params);
      nextParams.set('cursor', first.nextCursor);
      const second = await (await get('', nextParams)).json();
      expect(second.requests.map((record) => record.request_id)).toEqual(['match-00']);
      expect(second.nextCursor).toBeNull();
      const csv = await (await get('.csv')).text();
      expect(csv.trim().split('\r\n')).toHaveLength(52);
      expect(csv).not.toContain('"Other"');
      if (email === 'staff@adobe.com') expect(csv).not.toMatch(/Synthetic Customer|customer@example.com/);
      const missing = new URLSearchParams({ campaign: 'missing' });
      expect((await (await get('', missing)).json()).requests).toEqual([]);
      expect((await (await get('.csv', missing)).text()).trim().split('\r\n')).toHaveLength(1);
      params.delete('campaign');
      const unfiltered = await (await get('.csv')).text();
      expect(unfiltered.trim().split('\r\n')).toHaveLength(54);
    },
  );

  it.each([undefined, 'http://hub.example', 'https://hub.example/path', 'https://hub.example/?', 'https://user@hub.example'])(
    'does not build a Hub link from an invalid origin: %j',
    (origin) => {
      const rows = [{ campaign_name: 'Synthetic Event', hub_campaign_id: 'internal-id' }];
      const csv = reportRequestsCsv(rows, origin);
      expect(csv.split('\r\n')[1]).toMatch(/,"Synthetic Event","",""$/);
    },
  );

  it('returns the original successful response without duplicating a retried request', async () => {
    const env = environment();
    const first = await handleReportRequests(request(validBody), env, null);
    const second = await handleReportRequests(request(validBody), env, null);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect((await first.json()).requestId).toBe((await second.json()).requestId);
    expect(env.REPORT_REQUESTS.requests.size).toBe(1);
  });

  it('rejects an unverifiable Turnstile response and does not insert a lead', async () => {
    const env = environment();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false }))));
    const response = await handleReportRequests(request(validBody), env, null);
    expect(response.status).toBe(400);
    expect(env.REPORT_REQUESTS.requests.size).toBe(0);
  });

  it('does not let failed Turnstile challenges consume a visitor rate-limit slot', async () => {
    const env = environment();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false }))));
    for (let index = 0; index < 5; index += 1) {
      expect((await handleReportRequests(request(validBody, `failed-challenge-${index}-1234`), env, null)).status).toBe(400);
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(TURNSTILE_RESPONSE.clone()));
    expect((await handleReportRequests(request(validBody, 'verified-challenge-1234'), env, null)).status).toBe(201);
  });

  it('rate limits public submission attempts without retaining the raw client IP', async () => {
    const env = environment();
    for (let index = 0; index < 5; index += 1) {
      expect((await handleReportRequests(request(validBody, `request-key-${index}-1234`), env, null)).status).toBe(201);
    }
    expect((await handleReportRequests(request(validBody, 'request-key-last-1234'), env, null)).status).toBe(429);
    expect([...env.SESSIONS.store.keys()].some((key) => key.includes('192.0.2.1'))).toBe(false);
  });

  it('allows list and export access only to verified Adobe OAuth sessions', async () => {
    const env = environment();
    const sessions = [
      [null, 401],
      [{ email: 'staff@adobe.com', method: 'staff' }, 403],
      [{ email: 'staff@semrush.com', method: 'oauth' }, 403],
      [{ email: 'staff@adobe.com', method: 'magiclink' }, 403],
      [{ email: 'staff@adobe.com', method: 'sharelink' }, 403],
      [{ email: 'josec@adobe.com', method: 'staff' }, 403],
      [{ email: 'josec@adobe.com', method: 'sharelink' }, 403],
      [{ email: 'josec@adobe.com.evil.test', method: 'oauth' }, 403],
      [{ email: 'staff@adobe.com', method: 'oauth' }, 200],
    ];
    for (const [session, status] of sessions) {
      for (const path of ['/api/report-requests', '/api/report-requests.csv', '/api/report-requests.xlsx']) {
        for (const method of ['GET', 'HEAD']) {
          const response = await handleReportRequests(new Request(`https://mysite.com${path}`, { method }), env, session);
          expect(response.status).toBe(status);
          expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        }
      }
    }
    expect(reportRequestsAuthorisation({ email: 'employee@adobe.com', method: 'oauth' })).toBe(200);
  });

  it('exports only the requested columns, with contact columns restricted to admins', () => {
    expect(reportRequestsCsv([], undefined, true)).toBe(
      '"Company Name","Website","Access Emails","Request Source","Campaign Name","Campaign Link","Submitted At (UTC)","Customer Name"\r\n',
    );
    expect(reportRequestsCsv([])).toBe('"Company Name","Website","Request Source","Campaign Name","Campaign Link","Submitted At (UTC)"\r\n');
  });

  it('maps requests to company intake without inventing account details or a country override', () => {
    const csv = reportRequestsCsv([{
      request_id: 'internal-id',
      submitted_at: '2026-09-08T10:00:00.000Z',
      full_name: 'Jordan Lee',
      email: 'jordan@example.com',
      company: 'Northstar Commerce',
      website: 'example.com/growth',
      job_title: 'VP, Digital',
      primary_market: 'North America',
      request_source: 'Adobe Summit, London',
    }], undefined, true);

    expect(csv.split('\r\n').slice(1)).toEqual([
      '"Northstar Commerce","example.com/growth","jordan@example.com","Adobe Summit, London","","","2026-09-08T10:00:00.000Z","Jordan Lee"',
      '',
    ]);
  });

  it('keeps CSV downloads aligned with search and newest-first ordering', async () => {
    const env = environment();
    env.REPORT_REQUESTS.requests.set('older', {
      request_id: 'older',
      submitted_at: '2026-09-07T10:00:00.000Z',
      full_name: 'Taylor',
      email: 'taylor@example.com',
      company: 'Example',
      website: 'example.com',
      job_title: null,
      primary_market: null,
      search_text: 'taylor example example.com',
    });
    env.REPORT_REQUESTS.requests.set('newer', {
      request_id: 'newer',
      submitted_at: '2026-09-08T10:00:00.000Z',
      full_name: 'Jordan',
      email: 'jordan@example.com',
      company: 'Northstar',
      website: 'northstar.com',
      job_title: 'VP, Digital',
      primary_market: 'North America',
      search_text: 'jordan northstar northstar.com',
    });
    const session = { email: 'josec@adobe.com', method: 'oauth' };
    const list = await handleReportRequests(new Request('https://mysite.com/api/report-requests?q=northstar'), env, session);
    expect((await list.json()).requests.map((row) => row.request_id)).toEqual(['newer']);
    const csv = await handleReportRequests(new Request('https://mysite.com/api/report-requests.csv'), env, session);
    expect(csv.headers.get('Content-Type')).toContain('text/csv');
    expect(csv.headers.get('Content-Disposition')).toBe('attachment; filename="report-requests.csv"');
    expect((await csv.text()).split('\r\n').slice(1)).toEqual([
      '"Northstar","northstar.com","jordan@example.com","","","","2026-09-08T10:00:00.000Z","Jordan"',
      '"Example","example.com","taylor@example.com","","","","2026-09-07T10:00:00.000Z","Taylor"',
      '',
    ]);

    const filtered = await handleReportRequests(new Request('https://mysite.com/api/report-requests.csv?q=northstar'), env, session);
    expect((await filtered.text()).split('\r\n').slice(1)).toEqual([
      '"Northstar","northstar.com","jordan@example.com","","","","2026-09-08T10:00:00.000Z","Jordan"',
      '',
    ]);
  });

  it.each(['=SUM(A1)', '+SUM(A1)', '-SUM(A1)', '@SUM(A1)'])('escapes a formula-prefixed company: %s', (company) => {
    expect(reportRequestsCsv([{ company, website: 'example.com', email: 'a@example.com' }], undefined, true).split('\r\n')[1])
      .toBe(`"'${company}","example.com","a@example.com","","","","",""`);
  });

  it.each(['=SUM(A1)', '+SUM(A1)', '-SUM(A1)', '@SUM(A1)'])('escapes a formula-prefixed source: %s', (source) => {
    const csv = reportRequestsCsv([{ company: 'Example', website: 'example.com', email: 'a@example.com', request_source: source }], undefined, true);
    expect(csv.split('\r\n')[1]).toBe(`"Example","example.com","a@example.com","'${source}","","","",""`);
  });

  it('escapes the customer name appended to admin CSV and omits it by default', () => {
    const row = { full_name: '=SUM(A1)', email: 'customer@example.com' };
    expect(reportRequestsCsv([row], undefined, true)).toContain(',"\'=SUM(A1)"\r\n');
    expect(reportRequestsCsv([row])).not.toMatch(/SUM|customer@example.com|Customer Name/);
  });

  it('quotes commas, quotes, and line breaks in intake cells', () => {
    const csv = reportRequestsCsv([{ company: 'A "quoted",\r\ncompany', website: 'example.com', email: 'a@example.com' }], undefined, true);
    expect(csv).toContain('"A ""quoted"",\r\ncompany","example.com","a@example.com","","","","",""\r\n');
  });

  it('quotes punctuation and line breaks in source without altering existing intake cells', () => {
    const csv = reportRequestsCsv([{ company: 'Example', website: 'example.com', email: 'a@example.com', request_source: 'Event "One",\r\nLondon' }], undefined, true);
    expect(csv).toContain('"Example","example.com","a@example.com","Event ""One"",\r\nLondon","","","",""\r\n');
  });

  it.each([true, false])('writes Hub-compatible Excel cells with admin=%s', async (admin) => {
    const row = {
      company: '=SUM(A1)',
      website: 'example.com/growth',
      email: 'buyer@example.com',
      full_name: '+Customer',
      request_source: 'Event "One",\nMünchen & 東京',
      submitted_at: '2026-12-02T10:00:00Z',
      campaign_name: 'Winter Forum',
      hub_campaign_id: 'winter-forum',
      public_campaign_id: PUBLIC_CAMPAIGN_ID,
      primary_market: 'Europe',
      job_title: 'Director',
    };
    const blob = await reportRequestsExcel([row], 'https://hub.example', admin);
    // The Hub uploader uses ExcelJS, so read the actual download with the same reader.
    const workbook = await new ExcelJS.Workbook().xlsx.load(await blob.arrayBuffer());
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['Companies']);
    const sheet = workbook.worksheets[0];
    const values = sheet.getSheetValues().slice(1).map((cells) => cells.slice(1));
    const headers = values[0];
    const record = Object.fromEntries(headers.map((header, index) => [header, values[1][index]]));
    expect(record).toEqual({
      'Company Name': row.company,
      Website: row.website,
      ...(admin ? { 'Access Emails': row.email } : {}),
      'Request Source': row.request_source,
      'Campaign Name': row.campaign_name,
      'Campaign Link': 'https://hub.example/insights-campaigns/winter-forum',
      'Submitted At (UTC)': row.submitted_at,
      ...(admin ? { 'Customer Name': row.full_name } : {}),
    });
    sheet.eachRow((cells) => cells.eachCell((cell) => {
      expect(cell.type).toBe(ExcelJS.ValueType.String);
      expect(cell.formula).toBeUndefined();
    }));
    expect(headers).not.toContain('Representative Email');
    expect(headers).not.toContain('Primary Country');
    expect(JSON.stringify(values)).not.toContain(PUBLIC_CAMPAIGN_ID);
    if (!admin) expect(JSON.stringify(values)).not.toMatch(/buyer@example.com|\+Customer/);
  });

  it('exports filtered Excel rows newest-first, without identity-search leaks, up to 1000 rows', async () => {
    const env = environment();
    env.DIH_REPORT_REQUEST_HUB_ORIGIN = 'https://hub.example';
    env.REPORT_REQUESTS.campaigns.set(PUBLIC_CAMPAIGN_ID, {
      public_campaign_id: PUBLIC_CAMPAIGN_ID,
      hub_campaign_id: 'winter',
      campaign_name: 'Winter Forum',
    });
    for (let index = 0; index < 1001; index += 1) {
      const id = String(index).padStart(4, '0');
      env.REPORT_REQUESTS.requests.set(id, {
        request_id: id,
        company: `Company ${id}`,
        website: 'example.com',
        full_name: 'Synthetic Customer',
        email: 'buyer@example.com',
        search_text: `company ${id} buyer@example.com`,
        submitted_at: '2026-12-02T10:00:00Z',
        public_campaign_id: index === 0 ? null : PUBLIC_CAMPAIGN_ID,
      });
    }
    const session = { email: 'seller@adobe.com', method: 'oauth' };
    const download = (query = '', method = 'GET') => handleReportRequests(new Request(`https://mysite.com/api/report-requests.xlsx${query}`, { method }), env, session);
    const read = async (response) => (
      await new ExcelJS.Workbook().xlsx.load(await response.arrayBuffer())
    ).worksheets[0];
    const response = await download();
    expect(response.headers.get('Content-Type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(response.headers.get('Content-Disposition')).toBe('attachment; filename="report-requests.xlsx"');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const sheet = await read(response);
    expect(sheet.rowCount).toBe(1001);
    expect(sheet.getCell('A2').value).toBe('Company 1000');
    expect(sheet.getCell('A1001').value).toBe('Company 0001');
    const filtered = await read(await download('?q=Company+000&campaign=Winter'));
    expect(filtered.rowCount).toBe(10);
    expect(filtered.getCell('A2').value).toBe('Company 0009');
    expect(filtered.getCell('A10').value).toBe('Company 0001');
    const empty = await read(await download('?q=buyer@example.com'));
    expect(empty.rowCount).toBe(1);
    expect(empty.getCell('A1').value).toBe('Company Name');
    const head = await download('', 'HEAD');
    expect(head.headers.get('Content-Type')).toBe(response.headers.get('Content-Type'));
    expect(await head.text()).toBe('');
  });
});

describe('booth report requests', () => {
  const boothBody = {
    fullName: 'Jordan Lee',
    email: 'jordan@example.com',
    company: 'Northstar Commerce',
    website: 'www.example.com',
    consent: true,
  };
  const boothRequest = (body = boothBody, key = 'booth-key-1234') => new Request(
    'https://mysite.com/auth/booth/request',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    },
  );
  const booth = { campaign: PUBLIC_CAMPAIGN_ID, binding: 'staff-binding' };

  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Booth requests must not call Turnstile'); }));
  });

  it('stores a booth request with its source and URL campaign, without Turnstile', async () => {
    const env = environment();
    const response = await handleBoothReportRequest(boothRequest(), env, booth);
    expect(response.status).toBe(201);
    const [stored] = env.REPORT_REQUESTS.requests.values();
    expect(stored).toMatchObject({
      full_name: 'Jordan Lee',
      website: 'example.com',
      request_source: BOOTH_REQUEST_SOURCE,
      public_campaign_id: PUBLIC_CAMPAIGN_ID,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('ignores body attribution and stores no campaign for an untagged booth', async () => {
    const env = environment();
    const spoofed = boothRequest({ ...boothBody, publicCampaignId: PUBLIC_CAMPAIGN_ID });
    expect((await handleBoothReportRequest(spoofed, env, booth)).status).toBe(400);
    const untagged = { ...booth, campaign: null };
    expect((await handleBoothReportRequest(boothRequest(), env, untagged)).status).toBe(201);
    expect([...env.REPORT_REQUESTS.requests.values()][0].public_campaign_id).toBeNull();
  });

  it('confirms a retried submission once and does not spend the booth limit', async () => {
    const env = environment();
    const first = await (await handleBoothReportRequest(boothRequest(), env, booth)).json();
    const retry = await handleBoothReportRequest(boothRequest(), env, booth);
    expect(retry.status).toBe(201);
    expect((await retry.json()).requestId).toBe(first.requestId);
    expect(env.REPORT_REQUESTS.requests.size).toBe(1);
    expect([...env.SESSIONS.store.values()]).toEqual(['1']);
  });

  it('limits one booth login, not one shared network address', async () => {
    const env = environment();
    const results = [];
    for (let index = 0; index < 41; index += 1) {
      const submission = boothRequest(boothBody, `booth-key-${1000 + index}`);
      results.push((await handleBoothReportRequest(submission, env, booth)).status);
    }
    expect(results.slice(0, 40).every((status) => status === 201)).toBe(true);
    expect(results[40]).toBe(429);
    const other = boothRequest(boothBody, 'booth-key-other');
    expect((await handleBoothReportRequest(other, env, { ...booth, binding: 'other' })).status).toBe(201);
  });

  it('rejects invalid fields, missing keys and an unavailable database', async () => {
    const env = environment();
    const declined = boothRequest({ ...boothBody, consent: false });
    expect((await handleBoothReportRequest(declined, env, booth)).status).toBe(400);
    expect((await handleBoothReportRequest(boothRequest(boothBody, 'short'), env, booth)).status).toBe(400);
    const offline = createMockEnv();
    expect((await handleBoothReportRequest(boothRequest(), offline, booth)).status).toBe(503);
    expect(env.REPORT_REQUESTS.requests.size).toBe(0);
  });
});
