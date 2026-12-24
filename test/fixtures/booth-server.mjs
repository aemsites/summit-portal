// Local-only fixtures. APIs remain unavailable unless --preview is explicitly enabled.
/* eslint-disable import/no-relative-packages */
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { BOOTH_DEMOS, findBoothDemo } from '../../workers/cloudflare/cug-adobe-oauth-worker/src/booth-demos.js';
import { BOOTH_INACTIVITY_MS } from '../../scripts/booth-session.js';

const root = resolve(import.meta.dirname, '../..');
const simulator = process.argv.includes('--simulator');
const preview = simulator || process.argv.includes('--preview');
// Opt in to locally rendered DA pages while keeping legacy regression fixtures as the default.
const beiRoot = preview && process.env.BEI_PREVIEW_CONTENT;
const portIndex = process.argv.indexOf('--port');
const explicitPort = portIndex !== -1 || process.env.PORT !== undefined;
const portValue = portIndex !== -1 ? process.argv[portIndex + 1] : process.env.PORT;
if (explicitPort && (!/^\d+$/.test(portValue || '') || Number(portValue) < 1 || Number(portValue) > 65535)) {
  throw new Error('--port / PORT must be an integer between 1 and 65535.');
}
let port = Number(portValue || (simulator ? 3001 : 3000));
const initialPort = port;
const fixtures = new Map();
const requestKeys = new Map();
const reportPath = '/accounts/e/example/insights/example-com/portal-landing/';
const otherReportPath = '/accounts/e/example/insights/example-org/portal-landing/';
const candidates = [
  { path: reportPath, label: 'Example.com', websiteHost: 'example.com', createdAt: Date.UTC(2026, 6, 30) },
  { path: otherReportPath, label: 'Example.org', websiteHost: 'example.org', createdAt: Date.UTC(2026, 7, 7) },
];
const designCandidates = [
  { path: '/accounts/a/amazon/insights/amazon-com/portal-landing/', label: 'Amazon — amazon.com', websiteHost: 'amazon.com', createdAt: Date.UTC(2026, 6, 30) },
  { path: '/accounts/a/amazon/insights/amazon-co-uk/portal-landing/', label: 'Amazon — amazon.co.uk', websiteHost: 'amazon.co.uk', createdAt: Date.UTC(2026, 7, 7) },
  { path: '/accounts/u/unity/insights/unity-com/portal-landing/', label: 'Unity — unity.com', websiteHost: 'unity.com', createdAt: Date.UTC(2026, 9, 17) },
];
const types = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
};

function fixtureContext(request, response) {
  for (const [key, value] of fixtures) {
    if (value.expiresAt <= Date.now()) fixtures.delete(key);
  }
  const cookie = request.headers.cookie?.match(/(?:^|;\s*)booth_preview=([\w-]+)/)?.[1];
  if (fixtures.has(cookie)) return fixtures.get(cookie);
  const key = randomUUID();
  const context = { state: 'entry', expiresAt: Date.now() + BOOTH_INACTIVITY_MS };
  fixtures.set(key, context);
  response.setHeader('Set-Cookie', `booth_preview=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${BOOTH_INACTIVITY_MS / 1000}`);
  return context;
}

function fixtureReport(context, path = reportPath) {
  const outcome = context.reports?.[path] || { delivery: 'ready', sent: false };
  Object.assign(context, {
    state: 'report',
    selectedPath: path,
    ...outcome,
    canChooseAnother: context.candidates?.length > 1,
    contactRequested: false,
  });
}

async function markedDocument(html, context) {
  const source = await readFile(resolve(root, 'workers/cloudflare/cug-adobe-oauth-worker/src/booth-shell.js'), 'utf8');
  const recovery = source.match(/<aside id="booth-recovery">.*?<\/aside><noscript>.*?<\/noscript>/s)?.[0];
  const safety = source.match(/<style id="booth-report-concealment">.*?<\/style><noscript>.*?<\/noscript>/s)?.[0];
  if (!recovery || !safety) throw new Error('Worker report loading/concealment markup is unavailable.');
  const loading = await readFile(resolve(root, 'styles/booth-loading.css'), 'utf8');
  return html.replace('<html lang="en">', '<html lang="en" class="booth-report-pending">')
    .replace('<head>', `<head>${safety.replace(/\$\{loadingCss\}/, loading)}`)
    .replace(
      /(?:data-booth-mode="request"\s+)?src="\/scripts\/booth-report\.js"/,
      `data-booth-mode="${context.state}" data-booth-expires-at="${context.expiresAt}" src="/scripts/booth-report.js"`,
    )
    .replace(/(<body[^>]*>)/, '$1<div id="booth-report-content" hidden>')
    .replace('</body>', `</div>${recovery}</body>`);
}

async function beiDocument(slug) {
  const [html, head] = await Promise.all([
    readFile(resolve(beiRoot, slug, 'index.html'), 'utf8'),
    readFile(resolve(root, 'head.html'), 'utf8'),
  ]);
  return html.replace('<head>', `<head>${head}`)
    .replace('</body>', '<script type="module" src="/scripts/booth-report.js"></script></body>');
}

function simulatorDocument(html, url) {
  if (url.searchParams.getAll('touchscreen').length === 1 && url.searchParams.get('touchscreen') === 'frame') {
    return html.replace('<head>', '<head><script src="/scripts/booth-touchscreen-device.js"></script>');
  }
  return simulator ? html.replace('<head>', '<head><script src="/test/fixtures/booth-touchscreen-device.js"></script>') : html;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let path = url.pathname;
  const boothDocument = url.searchParams.has('booth') || url.searchParams.get('touchscreen') === 'frame';
  response.setHeader('Cache-Control', 'no-store');
  if (preview && (path === '/booth' || path === '/content/index')) {
    const context = fixtureContext(request, response);
    if (url.searchParams.get('preview') === 'finish') fixtureReport(context);
    if (url.searchParams.get('preview') === 'entry') {
      Object.keys(context).forEach((key) => { delete context[key]; });
      Object.assign(context, { state: 'entry', expiresAt: Date.now() + BOOTH_INACTIVITY_MS });
    }
  }
  if (preview && path === '/') path = '/test/fixtures/booth-touchscreen.html';
  if (path === '/booth' || path === '/content/index') {
    if (preview && path === '/content/index' && url.searchParams.get('preview') === 'request') {
      path = '/test/fixtures/report-request-preview.html';
    } else {
      path = url.searchParams.getAll('touchscreen').length === 1 && url.searchParams.get('touchscreen') === '1'
        ? '/booth-touchscreen.html' : '/booth.html';
    }
  }
  if (preview && path.startsWith('/auth/booth/')) {
    const context = fixtureContext(request, response);
    const action = path.split('/').pop();
    const known = ['status', 'icon', 'demos', 'demo-picker', 'demo', 'lookup', 'picker', 'select', 'view', 'send', 'reset', 'exit', 'activity', 'scroll', 'request'];
    if (!known.includes(action) || request.method !== (['status', 'icon', 'demos'].includes(action) ? 'GET' : 'POST')) {
      response.writeHead(405, { 'Content-Type': 'application/json' });
      response.end('{"error":"Unsupported local fixture action."}');
      return;
    }
    let body = {};
    if (request.method === 'POST') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      try {
        body = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        response.writeHead(400, { 'Content-Type': 'application/json' });
        response.end('{"error":"Invalid fixture JSON."}');
        return;
      }
    }
    if (action === 'request') {
      // Local stand-in for the Worker: slow@ waits past the client timeout, down@ is a 503.
      const key = request.headers['idempotency-key'];
      const email = String(body.email || '').toLowerCase();
      const complete = body.fullName?.trim() && body.company?.trim() && body.website?.includes('.');
      if (!key || !complete || body.consent !== true) {
        response.writeHead(400, { 'Content-Type': 'application/json' });
        response.end('{"error":"Please complete every field (local fixture)."}');
        return;
      }
      if (email.startsWith('slow@') && !requestKeys.has(key)) {
        requestKeys.set(key, randomUUID());
        await new Promise((done) => { setTimeout(done, 11000); });
      }
      if (email.startsWith('down@')) {
        response.writeHead(503, { 'Content-Type': 'application/json' });
        response.end('{"error":"Report requests are unavailable right now."}');
        return;
      }
      if (!requestKeys.has(key)) requestKeys.set(key, randomUUID());
      process.stdout.write(`LOCAL REQUEST ${requestKeys.get(key)} campaign=${url.searchParams.get('campaign') || 'none'}\n`);
      response.writeHead(201, { 'Content-Type': 'application/json' });
      const submittedAt = new Date().toISOString();
      response.end(JSON.stringify({ requestId: requestKeys.get(key), submittedAt }));
      return;
    }
    if (action === 'demos') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ demos: BOOTH_DEMOS }));
      return;
    }
    if (action === 'icon') {
      const candidate = context.state === 'picker'
        && context.candidates?.find((item) => item.path === url.searchParams.get('path'));
      if (!candidate) {
        response.writeHead(403, { 'Content-Type': 'application/json' });
        response.end('{"error":"Choose an authorized local fixture report icon."}');
        return;
      }
      const icons = {
        'amazon.com': 'img/booth/picker-amazon.svg',
        'amazon.co.uk': 'img/booth/picker-amazon.svg',
        'unity.com': 'img/booth/picker-unity.svg',
      };
      const file = icons[candidate.websiteHost] || 'img/icons/globe.svg';
      response.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(await readFile(resolve(root, file)));
      return;
    }
    if (action === 'lookup') {
      if (typeof body.email !== 'string' || !body.email.trim()) {
        response.writeHead(400, { 'Content-Type': 'application/json' });
        response.end('{"error":"Enter an email for the local fixture."}');
        return;
      }
      const email = body.email.trim().toLowerCase();
      if (!['visitor@example.test', 'multi@example.test', 'figma-picker@example.test'].includes(email)) {
        Object.keys(context).forEach((key) => { delete context[key]; });
        const missing = email !== 'service-error@example.test';
        Object.assign(context, { state: missing ? 'unavailable' : 'entry', unmatched: missing, expiresAt: Date.now() + BOOTH_INACTIVITY_MS });
        response.writeHead(missing ? 404 : 502, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(missing ? { code: 'no_report', error: 'No prepared report is available.', expiresAt: context.expiresAt }
          : { error: 'Prepared reports cannot be checked right now. Ask the booth team.' }));
        return;
      }
      Object.keys(context).forEach((key) => { delete context[key]; });
      let selectedCandidates = candidates.slice(0, 1);
      if (email === 'multi@example.test') selectedCandidates = candidates;
      if (email === 'figma-picker@example.test') selectedCandidates = designCandidates;
      Object.assign(context, {
        state: 'picker',
        candidates: selectedCandidates,
        reports: {},
        expiresAt: Date.now() + BOOTH_INACTIVITY_MS,
      });
      if (context.candidates.length === 1) fixtureReport(context);
    }
    if (action === 'picker' || action === 'select') {
      if (!context.candidates?.length
        || (action === 'select' && !context.candidates.some((candidate) => candidate.path === body.path))) {
        response.writeHead(403, { 'Content-Type': 'application/json' });
        response.end('{"error":"Choose an authorized local fixture report."}');
        return;
      }
      if (action === 'select') fixtureReport(context, body.path);
      else {
        context.state = 'picker';
        delete context.selectedPath;
      }
    }
    if (action === 'demo-picker') {
      const unmatched = context.unmatched === true;
      Object.keys(context).forEach((key) => { delete context[key]; });
      Object.assign(context, { state: 'unavailable', unmatched, expiresAt: Date.now() + BOOTH_INACTIVITY_MS });
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ ...context, state: 'demos' }));
      return;
    }
    if (action === 'demo') {
      const demo = findBoothDemo(body.id);
      if (action === 'demo' && !demo) {
        response.writeHead(400, { 'Content-Type': 'application/json' });
        response.end('{"error":"Choose an available industry demo."}');
        return;
      }
      const unmatched = context.unmatched === true;
      Object.keys(context).forEach((key) => { delete context[key]; });
      Object.assign(context, {
        state: action,
        selectedPath: demo.path,
        unmatched,
        expiresAt: Date.now() + BOOTH_INACTIVITY_MS,
        ...(demo ? { demoId: demo.id, company: demo.company, industry: demo.industry } : {}),
      });
    }
    if (['reset', 'exit'].includes(action)) {
      Object.keys(context).forEach((key) => { delete context[key]; });
      Object.assign(context, { state: 'entry', expiresAt: Date.now() + BOOTH_INACTIVITY_MS });
    }
    if (action === 'activity') {
      if (context.state === 'entry' || !Number.isInteger(body.idleMs)
        || body.idleMs < 0 || body.idleMs >= BOOTH_INACTIVITY_MS) {
        response.writeHead(410, { 'Content-Type': 'application/json' });
        response.end('{"error":"Local fixture visit expired."}');
        return;
      }
      const expiresAt = Date.now() + BOOTH_INACTIVITY_MS - body.idleMs;
      context.expiresAt = Math.max(context.expiresAt, expiresAt);
      const key = request.headers.cookie.match(/booth_preview=([\w-]+)/)[1];
      response.setHeader('Set-Cookie', `booth_preview=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${BOOTH_INACTIVITY_MS / 1000}`);
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ expiresAt: context.expiresAt }));
      return;
    }
    if ((action === 'send' && context.state !== 'report')
      || (action === 'view' && !['demo', 'report'].includes(context.state))) {
      response.writeHead(409, { 'Content-Type': 'application/json' });
      response.end('{"error":"Open the example report first. This is a local fixture."}');
      return;
    }
    if (action === 'send') {
      context.sent = true;
      context.delivery = 'sent';
      context.reports ||= {};
      context.reports[context.selectedPath] = { sent: true, delivery: 'sent' };
    }
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(context.state === 'entry'
      ? { state: 'entry', canChooseAnother: false } : context));
    return;
  }
  if (path.startsWith('/auth/')) {
    response.writeHead(503, { 'Content-Type': 'application/json' });
    response.end('{"error":"Test server has no live booth APIs. Tests must explicitly intercept requests."}');
    return;
  }
  const asset = beiRoot && path.match(/^(.*\/)(screenshot-desktop\.png|executive-teaser\.png)$/);
  if (asset) {
    const [, folder, filename] = asset;
    const slug = folder === reportPath ? 'walmart' : BOOTH_DEMOS.find((item) => item.path === folder)?.id;
    if (slug) {
      try {
        const bytes = await readFile(resolve(beiRoot, slug, filename));
        response.writeHead(200, { 'Content-Type': 'image/png' });
        response.end(bytes);
      } catch {
        response.writeHead(404);
        response.end();
      }
      return;
    }
  }
  if (preview && path.startsWith('/example-report/')) {
    const demo = BOOTH_DEMOS.find((item) => item.path === path);
    if (!demo) {
      response.writeHead(404);
      response.end('Unknown local demo fixture.');
      return;
    }
    const report = beiRoot ? await beiDocument(demo.id)
      : (await readFile(resolve(root, 'test/fixtures/booth-preview-report.html'), 'utf8'))
        .replace('Example prepared report — test fixture', `${demo.company} — local demo fixture`);
    const context = boothDocument ? fixtureContext(request, response) : null;
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(context ? simulatorDocument(await markedDocument(report, context), url) : report);
    return;
  }
  if (preview && path === '/request-report' && boothDocument) {
    response.writeHead(302, { Location: '/booth' });
    response.end();
    return;
  }
  if (preview && path === '/request-report') path = '/test/fixtures/report-request-preview.html';
  if (path.startsWith('/accounts/')) {
    if (preview && boothDocument) {
      const context = fixtureContext(request, response);
      if (context.state !== 'report' || context.selectedPath !== path) {
        response.writeHead(302, { Location: '/booth' });
        response.end();
        return;
      }
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    const html = beiRoot && path === reportPath ? await beiDocument('walmart')
      : await readFile(resolve(root, 'test/fixtures/booth-preview-report.html'), 'utf8');
    const context = preview && boothDocument ? fixtureContext(request, response) : null;
    response.end(context ? simulatorDocument(await markedDocument(html, context), url) : html);
    return;
  }
  const file = resolve(root, `.${decodeURIComponent(path)}`);
  if (!file.startsWith(`${root}/`)) {
    response.writeHead(403);
    response.end();
    return;
  }
  try {
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    if (path === '/booth.html') response.end(simulatorDocument(bytes.toString(), url));
    else if (path === '/test/fixtures/booth-touchscreen.html') {
      response.end(bytes.toString().replace('<body>', `<body data-simulator="${simulator}">`));
    } else response.end(bytes);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

server.on('error', (error) => {
  if (simulator && !explicitPort && error.code === 'EADDRINUSE' && port < initialPort + 20) {
    process.stderr.write(`Port ${port} is busy; leaving that service alone and trying ${port + 1}.\n`);
    port += 1;
    server.listen(port, '127.0.0.1');
    return;
  }
  process.stderr.write(`Cannot start local booth server on port ${port}: ${error.message}\n`);
  process.exitCode = 1;
});
server.on('listening', () => {
  process.stdout.write(preview
    ? `LOCAL FIXTURES ONLY: http://localhost:${port}/ — no real email, auth, or lead recording.\n`
    : `Test-only booth fixture server: http://localhost:${port}/content/index\n`);
  if (simulator) process.stdout.write('Open the URL, tap Registration email, and use the on-screen keys or sample addresses. Keyboard scenarios are assumptions, not native OS emulation.\n');
});
server.listen(port, '127.0.0.1');
