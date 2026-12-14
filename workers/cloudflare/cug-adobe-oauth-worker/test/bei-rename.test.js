import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { renameLegacyNames, renameJsonValues, reportPdfDownloadName, renameLegacyResponse } from '../src/bei-rename.js';

const REPORT = 'Brand Experiences Intelligence Report';
const ON = { BEI_RENAME_LEGACY_NAMES: 'true' };

describe('BEI display-time mapping', () => {
  it.each([
    // 1. Adobe Brand Visibility Report / Assessment
    ['Your Adobe Brand Visibility Report is ready', `Your ${REPORT} is ready`],
    ['Adobe Brand Visibility Reports', `${REPORT}s`],
    ['Adobe Brand Visibility Assessment', REPORT],
    ['Adobe Brand Visibility Assessments', `${REPORT}s`],
    ['ADOBE BRAND VISIBILITY REPORT', REPORT.toUpperCase()],
    // 2. Brand Visibility Report / Assessment
    ['Your Brand Visibility Report', `Your ${REPORT}`],
    ['Brand Visibility Reports', `${REPORT}s`],
    ['Brand Visibility Assessment', REPORT],
    ['BRAND VISIBILITY ASSESSMENTS', `${REPORT}s`.toUpperCase()],
    // 3. Adobe Digital Opportunity Report
    ['The Adobe Digital Opportunity Report', `The ${REPORT}`],
    ['ADOBE DIGITAL OPPORTUNITY REPORTS', `${REPORT}s`.toUpperCase()],
    // 4. Digital Opportunity Report
    ['Digital Opportunity Report', REPORT],
    ['Full Digital Opportunity Report', `Full ${REPORT}`],
    ['DIGITAL OPPORTUNITY REPORT', REPORT.toUpperCase()],
    ['All Digital Opportunity Reports.', `All ${REPORT}s.`],
    ['Digital\u00a0Opportunity Report', REPORT],
    ['Digital&nbsp;Opportunity\nReport', REPORT],
    // Dropping "Adobe" keeps the article right
    ['Read an Adobe Digital Opportunity Report', `Read a ${REPORT}`],
    ['An Adobe Brand Visibility Assessment', `A ${REPORT}`],
    ['AN ADOBE DIGITAL OPPORTUNITY REPORT', `A ${REPORT.toUpperCase()}`],
    ['Can Adobe Digital Opportunity Reports help', `Can ${REPORT}s help`],
  ])('renames %j', (old, renamed) => {
    expect(renameLegacyNames(old)).toBe(renamed);
  });

  it.each([
    'Adobe Brand Visibility shows where your brand appears',
    'Adobe Brand Visibility',
    'Brand Visibility',
    'Brand Visibility across answer engines, search and social',
    'Adobe Digital Insights Quarterly AI traffic report',
    'Source: Adobe Digital Insights',
    'Adobe Digital Insights Report',
    'Adobe Digital Insights team',
    'ADOBE DIGITAL INSIGHTS REPORT',
    'Digital Insights',
    'Request in Digital Insights Hub',
    'DIGITAL INSIGHTS HUB',
    'Your Digital Insights Report',
    'Digital Insights Reports',
    'someone on the Digital Insights team.',
    'DIGITAL INSIGHTS TEAM',
    'Digital Opportunity',
    'Your biggest digital opportunity report card',
    'Open your personalized brand visibility report.',
    'DIGITAL Opportunity Report',
    'Digital Opportunity Reporting',
    'Adobe Brand Intelligence',
    'Brand Experiences Intelligence',
    'Adobe Brand Experiences Intelligence Report',
    'Brand Experiences Intelligence (BEI) Report',
    REPORT,
    `${REPORT}s`,
    REPORT.toUpperCase(),
  ])('keeps %j', (text) => {
    expect(renameLegacyNames(text)).toBe(text);
  });

  it('renames every phrase in one string and leaves protected names between them', () => {
    expect(renameLegacyNames('Digital Opportunity Report: Adobe Brand Visibility and Adobe Digital Insights data, from the Digital Insights Hub'))
      .toBe(`${REPORT}: Adobe Brand Visibility and Adobe Digital Insights data, from the Digital Insights Hub`);
  });

  it('renames JSON string values but never keys or URLs', () => {
    const sheet = {
      ':type': 'sheet',
      data: [{
        'Digital Opportunity Report': 'Digital Opportunity Report',
        Title: 'Acme — Brand Visibility Report',
        Path: '/accounts/a/acme/insights/acme-com/Digital Opportunity Report',
        Link: 'https://example.com/Digital Opportunity Report',
        Count: 3,
        Empty: null,
      }],
    };
    expect(renameJsonValues(sheet)).toEqual({
      ':type': 'sheet',
      data: [{
        'Digital Opportunity Report': REPORT,
        Title: `Acme — ${REPORT}`,
        Path: '/accounts/a/acme/insights/acme-com/Digital Opportunity Report',
        Link: 'https://example.com/Digital Opportunity Report',
        Count: 3,
        Empty: null,
      }],
    });
  });

  it.each([
    ['/accounts/a/acme/insights/acme-com/acme-com-digital-opportunity-v2-report.pdf', 'acme-com-brand-experiences-intelligence-report.pdf'],
    ['/example-report/luma/luma-digital-opportunity-v2-report.pdf', 'luma-brand-experiences-intelligence-report.pdf'],
    ['/insights/acme/acme-adobe-summit-2026-report.pdf', null],
    ['/insights/acme/acme-com-extensive-report.pdf', null],
    ['/insights/acme/acme-com-aso-insights-report-v2.pdf', null],
    ['/accounts/a/acme/insights/acme-com/', null],
  ])('download name for %s', (path, name) => {
    expect(reportPdfDownloadName(path)).toBe(name);
  });
});

describe('BEI display-time responses', () => {
  const get = (path) => new Request(`https://act.aem.now${path}`);
  const url = (path) => new URL(`https://act.aem.now${path}`);
  const pdf = () => new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } });
  const PDF_PATH = '/accounts/a/acme/insights/acme-com/acme-com-digital-opportunity-v2-report.pdf';

  it('renames JSON responses and keeps unmatched bodies byte for byte', async () => {
    const raw = '{"data":[{"Report":"Digital Opportunity Report"}]}';
    const json = (body) => new Response(body, { headers: { 'Content-Type': 'application/json', 'Content-Length': String(body.length) } });
    const renamed = await renameLegacyResponse(json(raw), get('/a.json'), url('/a.json'), ON);
    expect(await renamed.json()).toEqual({ data: [{ Report: REPORT }] });
    expect(renamed.headers.has('Content-Length')).toBe(false);
    const untouched = '{ "data": [ {"path": "/a"} ] }';
    const kept = await renameLegacyResponse(json(untouched), get('/b.json'), url('/b.json'), ON);
    expect(await kept.text()).toBe(untouched);
  });

  it('gives stored report PDFs the new download name without touching the file', async () => {
    const response = await renameLegacyResponse(pdf(), get(PDF_PATH), url(PDF_PATH), ON);
    expect(response.headers.get('Content-Disposition'))
      .toBe('inline; filename="acme-com-brand-experiences-intelligence-report.pdf"');
    expect(await response.text()).toBe('%PDF');
  });

  it('does nothing when the switch is off, for HEAD, or for non-200 responses', async () => {
    const html = () => new Response('<p>Digital Opportunity Report</p>', { headers: { 'Content-Type': 'text/html' } });
    const cases = [
      [html(), get('/a/'), {}],
      [html(), get('/a/'), { BEI_RENAME_LEGACY_NAMES: 'false' }],
      [pdf(), get(PDF_PATH), {}],
      [html(), new Request('https://act.aem.now/a/', { method: 'HEAD' }), ON],
      [new Response('<p>Digital Opportunity Report</p>', { status: 404, headers: { 'Content-Type': 'text/html' } }), get('/a/'), ON],
    ];
    await Promise.all(cases.map(async ([response, request, env]) => {
      const result = await renameLegacyResponse(response, request, new URL(request.url), env);
      expect(result).toBe(response);
    }));
  });
});

describe('BEI HTML rewrite in the Workers runtime', () => {
  let mf;

  beforeAll(async () => {
    mf = new Miniflare({
      compatibilityDate: '2024-12-01',
      modules: [
        {
          type: 'ESModule',
          path: 'main.js',
          contents: `import { renameLegacyResponse } from './bei-rename.js';
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = new Response(await request.text(), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    return renameLegacyResponse(origin, new Request(url), url, { BEI_RENAME_LEGACY_NAMES: 'true' });
  },
};`,
        },
        { type: 'ESModule', path: 'bei-rename.js', contents: readFileSync(new URL('../src/bei-rename.js', import.meta.url), 'utf8') },
      ],
    });
  });

  afterAll(() => mf?.dispose());

  const rewrite = async (html) => (await mf.dispatchFetch('https://act.aem.now/report/', { method: 'POST', body: html })).text();

  it('renames text, the page title and link-preview metadata', async () => {
    const html = await rewrite(`<html><head>
<title>Acme &amp; Co | Digital Opportunity Report</title>
<meta property="og:title" content="Acme &amp; Co | Digital Opportunity Report">
<meta name="description" content="Your Brand Visibility Report, with Adobe Digital Insights data">
<meta property="og:url" content="https://act.aem.now/Digital Opportunity Report">
</head><body>
<p class="eyebrow">DIGITAL OPPORTUNITY REPORT</p>
<p>Your Digital&nbsp;Opportunity Report &lt;draft&gt; cites the Adobe Digital Insights Quarterly AI traffic report.</p>
<p>Adobe Brand Visibility shows where your brand appears. <strong>Brand Visibility</strong></p>
<img src="/img/Digital Opportunity Report.png" alt="Digital Opportunity Report cover">
<a href="/accounts/Digital Opportunity Report" title="Open the Digital Opportunity Report" aria-label="Digital Insights Hub" data-name="Digital Opportunity Report" class="Digital-Opportunity-Report">Digital Insights Hub</a>
<script>window.name = "Digital Opportunity Report";</script>
<style>/* Digital Opportunity Report */</style>
<textarea>Digital Opportunity Report</textarea>
</body></html>`);
    expect(html).toContain(`<title>Acme &amp; Co | ${REPORT}</title>`);
    expect(html).toContain(`<meta property="og:title" content="Acme &amp; Co | ${REPORT}">`);
    expect(html).toContain(`content="Your ${REPORT}, with Adobe Digital Insights data"`);
    expect(html).toContain('content="https://act.aem.now/Digital Opportunity Report"');
    expect(html).toContain(`<p class="eyebrow">${REPORT.toUpperCase()}</p>`);
    expect(html).toContain(`Your ${REPORT} &lt;draft&gt; cites the Adobe Digital Insights Quarterly AI traffic report.`);
    expect(html).toContain('<p>Adobe Brand Visibility shows where your brand appears. <strong>Brand Visibility</strong></p>');
    expect(html).toContain(`<img src="/img/Digital Opportunity Report.png" alt="${REPORT} cover">`);
    expect(html).toContain(`<a href="/accounts/Digital Opportunity Report" title="Open the ${REPORT}" aria-label="Digital Insights Hub" data-name="Digital Opportunity Report" class="Digital-Opportunity-Report">Digital Insights Hub</a>`);
    expect(html).toContain('<script>window.name = "Digital Opportunity Report";</script>');
    expect(html).toContain('<style>/* Digital Opportunity Report */</style>');
    expect(html).toContain('<textarea>Digital Opportunity Report</textarea>');
  });

  it('renames phrases split across streamed chunks and leaves other pages byte for byte', async () => {
    const filler = 'x'.repeat(64 * 1024);
    const long = `<p>${filler} Digital Opportunity Report ${filler}</p>`;
    expect(await rewrite(long)).toBe(`<p>${filler} ${REPORT} ${filler}</p>`);
    const plain = '<!DOCTYPE html><html><head><title>Acme &amp; Co</title></head><body><p a="1" b=\'2\'>Brand Visibility &nbsp; Adobe Digital Insights, Digital Insights Hub, Brand Experiences Intelligence Report</p></body></html>';
    expect(await rewrite(plain)).toBe(plain);
  });
});
