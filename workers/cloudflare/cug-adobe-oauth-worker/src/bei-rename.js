/* global HTMLRewriter */

/**
 * Display-time renaming of the old report names. Since the rebrand (decided
 * 8 Dec 2026, revised 14 Dec 2026) the customer-facing report is the
 * "Brand Experiences Intelligence (BEI) Report"; Digital Insights stays the
 * brand and hub name. Reports published before the switch keep their stored
 * pages, sheets and PDFs; this rewrites what the portal returns.
 *
 * Rules (digital-insights-hub docs/brand/2026-12-08-bei-rebrand-inventory.md):
 * - Ordered mapping, first match wins, Title Case and UPPER CASE phrases only.
 * - Never rewritten: "Adobe Brand Visibility" (product), "Brand Visibility"
 *   on its own, "Digital Insights" in any form (brand, hub, team, the Adobe
 *   Digital Insights research organization), and any URL, class name, data-*
 *   attribute or JSON key.
 * - HTML: only text nodes (outside script/style/textarea) and the title, alt,
 *   aria-label and meta content attributes.
 * - Stored PDFs are never rewritten; they get the new download name only.
 */

const REPORT_NAME = 'Brand Experiences Intelligence (BEI) Report';

// Words may be separated by spaces, no-break spaces or the raw &nbsp; entity.
const SEP = '(?:[\\s\\u00a0]|&nbsp;|&#160;|&#xa0;)+';

/**
 * Builds the Title Case and UPPER CASE alternatives of a phrase; mixed forms
 * such as "DIGITAL Opportunity Report" do not match. A word given as an array
 * lists its accepted spellings.
 */
function phrase(words) {
  const join = (convert) => words
    .map((word) => (Array.isArray(word) ? `(?:${word.map(convert).join('|')})` : convert(word)))
    .join(SEP);
  return `(?:${join((word) => word)}|${join((word) => word.toUpperCase())})`;
}

const REPORTS = ['Reports', 'Report'];
const REPORTS_OR_ASSESSMENTS = [...REPORTS, 'Assessments', 'Assessment'];

/** Old names in mapping order; every one becomes the report name. */
export const LEGACY_REPORT_NAMES = [
  phrase(['Adobe', 'Brand', 'Visibility', REPORTS_OR_ASSESSMENTS]),
  phrase(['Brand', 'Visibility', REPORTS_OR_ASSESSMENTS]),
  phrase(['Adobe', 'Digital', 'Opportunity', REPORTS]),
  phrase(['Digital', 'Opportunity', REPORTS]),
];

// An "an" before a name that loses its "Adobe" prefix becomes "a".
const LEGACY = new RegExp(`\\b(?:(an|An|AN)(${SEP}))?(${LEGACY_REPORT_NAMES.join('|')})\\b`, 'g');
const URL_LIKE = /^(?:[a-z][a-z0-9+.-]*:|\/|\.\.?\/|#)/i;

function replacement(match, article, separator, name) {
  let text = /s$/i.test(name) ? `${REPORT_NAME}s` : REPORT_NAME;
  if (name === name.toUpperCase()) text = text.toUpperCase();
  if (!article) return text;
  const lead = /^adobe/i.test(name) ? { an: 'a', An: 'A', AN: 'A' }[article] : article;
  return `${lead}${separator}${text}`;
}

/** Applies the ordered mapping to one string; unchanged text is returned as is. */
export function renameLegacyNames(text) {
  if (typeof text !== 'string' || !text) return text;
  LEGACY.lastIndex = 0;
  if (!LEGACY.test(text)) return text;
  return text.replace(LEGACY, replacement);
}

const renameValue = (value) => (URL_LIKE.test(value.trim()) ? value : renameLegacyNames(value));

/** Renames string values in parsed JSON. Keys are never touched. */
export function renameJsonValues(value) {
  if (typeof value === 'string') return renameValue(value);
  if (Array.isArray(value)) return value.map(renameJsonValues);
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [key, renameJsonValues(item)]);
    return Object.fromEntries(entries);
  }
  return value;
}

const SKIPPED_TEXT = 'script, style, textarea';
const RENAMED_ATTRIBUTES = ['title', 'alt', 'aria-label'];

function renameAttribute(element, name) {
  const value = element.getAttribute(name);
  if (value === null) return;
  const renamed = renameValue(value);
  if (renamed !== value) element.setAttribute(name, renamed);
}

/** Streams an HTML response through the mapping. */
export function renameHtmlResponse(response) {
  let skipped = 0;
  let buffer = '';
  return new HTMLRewriter()
    .on(SKIPPED_TEXT, {
      element(element) {
        skipped += 1;
        element.onEndTag(() => { skipped -= 1; });
      },
    })
    .on(RENAMED_ATTRIBUTES.map((name) => `[${name}]`).join(', '), { element(element) { RENAMED_ATTRIBUTES.forEach((name) => renameAttribute(element, name)); } })
    .on('meta[content]', { element(element) { renameAttribute(element, 'content'); } })
    .onDocument({
      // A phrase can arrive split across chunks; hold the text node until it
      // ends. Chunks are raw HTML text, so they are re-emitted as HTML.
      text(chunk) {
        if (skipped) return;
        buffer += chunk.text;
        if (!chunk.lastInTextNode) {
          chunk.remove();
          return;
        }
        const text = buffer;
        buffer = '';
        chunk.replace(renameLegacyNames(text), { html: true });
      },
    })
    .transform(response);
}

/** Rewrites string values of a JSON response; the body is untouched without a match. */
export async function renameJsonResponse(response) {
  const text = await response.text();
  LEGACY.lastIndex = 0;
  let body = text;
  if (LEGACY.test(text)) {
    try {
      body = JSON.stringify(renameJsonValues(JSON.parse(text)));
    } catch {
      body = text;
    }
  }
  const renamed = new Response(body, response);
  if (body !== text) renamed.headers.delete('Content-Length');
  return renamed;
}

const LEGACY_PDF = /\/([a-z0-9][a-z0-9-]*)-digital-opportunity-v2-report\.pdf$/;

/** New download name for a stored report PDF, or null for any other path. */
export function reportPdfDownloadName(pathname) {
  const match = LEGACY_PDF.exec(pathname);
  return match ? `${match[1]}-brand-experiences-intelligence-report.pdf` : null;
}

export const isLegacyRenameEnabled = (env) => env?.BEI_RENAME_LEGACY_NAMES === 'true';

/**
 * Applies the display-time rename to a proxied origin response. Off unless
 * BEI_RENAME_LEGACY_NAMES is "true" in wrangler.toml.
 */
export async function renameLegacyResponse(response, request, url, env) {
  if (!isLegacyRenameEnabled(env) || request.method !== 'GET' || response.status !== 200) return response;
  const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() || '';
  if (type === 'text/html') return renameHtmlResponse(response);
  if (type === 'application/json') return renameJsonResponse(response);
  const filename = type === 'application/pdf' && reportPdfDownloadName(url.pathname);
  if (filename && !response.headers.has('Content-Disposition')) {
    response.headers.set('Content-Disposition', `inline; filename="${filename}"`);
  }
  return response;
}
