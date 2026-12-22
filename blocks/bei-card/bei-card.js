/**
 * bei-card: one audience card (02–05) with its evidence drawer. Variants: humans, engines, agents,
 * speed. The card is also a slide in Present mode.
 *
 * Rows: kicker | audience | goals | measured (yes/no) | score (not for speed) | verdict (speed) |
 * headline | question | take | number (number, caption) |
 * chart (kind, lead, caption, list[, …]) × 2 |
 * drawer-chart (speed: layout shift) | source | why (text, source) | do | the drawer's wide part:
 * serp | trend | notes | pages and context | wide (missing).
 */
import {
  AUDIENCES, ICONS, all, bigNumber, cellHTML, cellText, chartFigure, esc, goalChips, kickerRow,
  listItems, loadReportStyles, one, parseTags, readRows, registerCard, stageList, stagePills, text,
  value, whyDo,
} from '../../scripts/bei/bei.js';

const UNITS = {
  humans: ['position on Google page one', 'search visits'],
  engines: ['AI answers that mention the brand', 'AI visibility score out of 100'],
  agents: ['share of agent checks passed', 'share of agent checks passed'],
  speed: ['main content shown, mobile p75', 'response to a tap, mobile p75'],
};
const STATUS = { good: 'cv-good', warn: 'cv-ni', poor: 'cv-poor' };
const VERDICT = (label) => (label.startsWith('Passes') ? 'vd-pass' : 'vd-fail');

function question(audience, html) {
  if (!html) return '';
  const lead = { humans: 'People ask', engines: 'People ask AI assistants', agents: 'People ask personal agents' }[audience];
  const body = html.replace(/<em>(.*?)<\/em>/g, `<span class="aud-${audience}">$1</span>`);
  return `<h3 class="bx-ask" title="An example question"><span class="aud-${audience}">${lead}</span> “${body}”</h3>`;
}

function serp(row) {
  const items = listItems(row.cells[1]).map(({ fields: [position, host, tag, role] }) => {
    const cls = { self: 'is-self', rival: 'is-rival' }[role] || '';
    return `<li class="${cls}"><span class="pos">${esc(position)}</span><span class="dom">${esc(host)}</span>${tag ? `<span class="tag">${esc(tag)}</span>` : ''}</li>`;
  }).join('');
  return { title: cellHTML(row.cells[0]), body: `<ol class="bx-serp">${items}</ol>` };
}

function trend(row) {
  const months = cellText(row.cells[1]).split(',').map((m) => m.trim());
  const series = listItems(row.cells[2]).map(({ fields: [name, values, end], strong }) => ({ name, end, self: strong, values: values.split(',').map((v) => Number.parseFloat(v)) }));
  const flat = series.flatMap((s) => s.values).filter(Number.isFinite);
  const low = Math.floor((Math.min(...flat) - 3) / 10) * 10;
  const high = Math.ceil((Math.max(...flat) + 3) / 10) * 10;
  const x = (i) => 34 + (i * (330 - 34)) / Math.max(months.length - 1, 1);
  const y = (v) => 154.9 - ((v - low) / (high - low || 1)) * (154.9 - 12);
  const grid = [];
  for (let v = low; v <= high; v += 10) {
    grid.push(`<line x1="34" x2="330" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="26" y="${(y(v) + 4).toFixed(1)}" class="ax" text-anchor="end">${v}</text>`);
  }
  const axis = months.map((m, i) => `<text x="${x(i).toFixed(1)}" y="182" class="ax" text-anchor="middle">${esc(m)}</text>`).join('');
  let rival = 0;
  const ordered = [...series].sort((a, b) => Number(a.self) - Number(b.self));
  const labels = [];
  const lines = ordered.map((s) => {
    const cls = s.self ? 'ln-self' : `ln-r${Math.min(4, (rival += 1))}`;
    const points = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const last = s.values[s.values.length - 1];
    labels.push({ cls: cls.replace('ln', 'lb'), name: s.name, end: s.end, y: y(last) + 4 });
    return `<polyline class="ln ${cls}" points="${points}"/><circle class="pt ${cls}" cx="${x(s.values.length - 1).toFixed(1)}" cy="${y(last).toFixed(1)}" r="${s.self ? 4 : 3}"/>`;
  }).join('');
  labels.sort((a, b) => a.y - b.y);
  labels.forEach((label, i) => { if (i) label.y = Math.max(label.y, labels[i - 1].y + 15); });
  const ends = labels.map((l) => `<text x="340" y="${l.y.toFixed(1)}" class="lb ${l.cls}">${esc(l.name)} <tspan>${esc(l.end)}</tspan></text>`).join('');
  const aria = series.map((s) => `${s.name} ${s.values[0]} to ${s.end}`).join(', ');
  const title = cellHTML(row.cells[0]);
  const note = cellHTML(row.cells[3]);
  const svg = `<svg viewBox="0 0 440 190" role="img" aria-label="${esc(`${cellText(row.cells[0])}: ${aria}`)}"><g class="grid">${grid.join('')}</g>${axis}${lines}${ends}</svg>`;
  return {
    title: 'Score over time and by engine',
    body: `<div class="bx-trend"><p class="bx-mini-label">${title}</p>${svg}${note ? `<p class="bx-trend-note">${note}</p>` : ''}</div>`,
  };
}

function notes(row) {
  const items = [...(row.cells[1]?.querySelectorAll('li') || [])].map((li) => {
    const html = li.innerHTML;
    return `<li class="${/blocked/i.test(li.textContent) ? 'warn' : 'ok'}">${html}</li>`;
  }).join('');
  return { title: cellHTML(row.cells[0]), body: `<ol class="bx-steps">${items}</ol>` };
}

function pagesTable(row, contextRow) {
  const rows = listItems(row.cells[1]).map(({ fields }, index) => {
    const [label, verdict, ...vitals] = fields;
    const cells = [0, 2, 4].map((i) => `<td><span class="cv ${STATUS[vitals[i + 1]] || ''}">${esc(vitals[i])}</span></td>`).join('');
    return `<tr class="${index === 0 ? 'is-key' : ''}"><th scope="row"><b>${esc(label)}</b><span class="vd ${VERDICT(verdict)}">${esc(verdict)}</span></th>${cells}</tr>`;
  }).join('');
  const key = cellText(row.cells[2]);
  const context = contextRow ? `<p class="bx-perf-context">${cellHTML(contextRow.cells[0])}</p>` : '';
  return {
    title: cellHTML(row.cells[0]),
    body: `<div class="bx-ptable-wrap"><table class="bx-ptable"><thead><tr><th scope="col">Page</th><th scope="col">LCP<span>loading</span></th><th scope="col">INP<span>tap response</span></th><th scope="col">CLS<span>layout shift</span></th></tr></thead><tbody>${rows}</tbody></table></div><p class="bx-gauge-key"><span class="ki"><span class="cv cv-good">Good</span></span><span class="ki"><span class="cv cv-ni">At risk</span>needs improvement</span><span class="ki"><span class="cv cv-poor">Poor</span></span><span class="ki">${esc(key)}</span></p>`,
    context,
  };
}

function ringValue(figure) {
  const number = figure.match(/<b>([^<]*)<\/b>/)?.[1] || '';
  const n = Number.parseFloat(number.replace(/[^\d.]/g, ''));
  if (number.startsWith('#')) return Math.max(5, (11 - n) * 10);
  return Number.isFinite(n) && n <= 100 ? n : 50;
}

function drawerPanel(audience, data) {
  const aud = AUDIENCES[audience];
  const score = data.score ? `<span class="lt-score"><b>${esc(data.score)}</b>/100</span>` : '';
  const verdict = data.verdict ? `<span class="lt-score lt-fail">${esc(data.verdict)}</span>` : '';
  const [first, second] = data.charts;
  const stat = data.firstLead ? `<div class="lt-drawer-stat"><b>${bigNumber(data.firstLead.number)}</b><p>${data.firstLead.caption}</p></div>` : '';
  let evidence;
  if (audience === 'speed') {
    const pages = data.wide.find((w) => w.kind === 'pages');
    evidence = `<div class="bx-perf lt-embed"><div class="bx-perf-grid"><article class="bx-perf-pages"><p class="bx-visual-title"><span class="bx-ico">+</span>${pages?.title || 'Key pages'}</p>${pages?.body || ''}</article><article class="bx-perf-rivals"><p class="bx-visual-title"><span class="bx-ico">+</span>Homepage vs. rivals’ homepages · mobile</p><div class="bx-rival-charts">${data.charts.join('')}${data.drawerCharts.join('')}</div></article></div>${pages?.context || ''}<p class="bx-src bx-perf-src">${data.source}</p></div>`;
  } else {
    const wide = data.wide[0];
    const head = `<div class="bx-metric-head"><div class="bx-ring" style="--p:${ringValue(first || '')}" aria-hidden="true"><span>${bigNumber(data.firstLead?.number || '')}</span></div><p><strong>${data.headlineText}</strong> ${data.firstLead?.caption || ''}</p></div>`;
    evidence = `<div class="aud-${audience}-panel sl-nofix lt-ev-body"><div class="bx-panel-grid"><article class="bx-metric-card">${head}<div class="bx-chart">${first || ''}</div></article><article class="bx-visual-card"><p class="bx-visual-title"><span class="bx-ico">+</span>${wide?.title || 'The evidence'}</p><div class="bx-visual-body">${wide?.body || ''}${second || ''}</div><p class="bx-src">${data.source}</p></article></div></div>`;
  }
  const panel = document.createElement('div');
  panel.className = `lt-drawer-body ${aud.css}`;
  panel.dataset.panel = aud.id;
  panel.hidden = true;
  panel.innerHTML = `<p class="lt-slide-k"><span class="sl-aud"><i></i>${aud.label}</span>${score}${verdict}</p><h2 class="lt-slide-h">${data.headline}</h2>${stat}${data.question}<p class="lt-slide-take">${data.take}</p>${stageList(data.measured)}${whyDo(data.why, data.doFirst, 'drawer')}<details class="lt-evidence"${audience === 'speed' ? ' open' : ''}><summary>${ICONS.chevron}<span class="sl-closed">Show the evidence</span><span class="sl-opened">Hide the evidence</span></summary>${evidence}</details><div class="lt-drawer-foot"></div>`;
  return panel;
}

export default async function decorate(block) {
  const styles = loadReportStyles();
  const audience = ['humans', 'engines', 'agents', 'speed'].find((a) => block.classList.contains(a)) || 'humans';
  const aud = AUDIENCES[audience];
  const rows = readRows(block);
  const tags = parseTags(text(rows, 'goals'));
  const measured = text(rows, 'measured') !== 'no';
  const score = text(rows, 'score');
  const why = one(rows, 'why') ? { text: value(rows, 'why'), source: value(rows, 'why', 1) } : null;
  const numberRow = one(rows, 'number');
  const units = UNITS[audience];
  const chartRows = all(rows, 'chart');
  const charts = chartRows.map((row, i) => chartFigure(row, units[i] || ''));
  const drawerCharts = all(rows, 'drawer-chart').map((row) => chartFigure(row, 'layout shift, mobile p75'));
  const firstChart = chartRows[0];
  const firstLead = firstChart && cellText(firstChart.cells[0]) !== 'missing'
    ? { number: cellText(firstChart.cells[1]), caption: cellHTML(firstChart.cells[2]) } : null;
  const wide = [];
  const serpRow = one(rows, 'serp');
  if (serpRow) wide.push({ kind: 'serp', ...serp(serpRow) });
  const trendRow = one(rows, 'trend');
  if (trendRow) wide.push({ kind: 'trend', ...trend(trendRow) });
  const notesRow = one(rows, 'notes');
  if (notesRow) wide.push({ kind: 'notes', ...notes(notesRow) });
  const pagesRow = one(rows, 'pages');
  if (pagesRow) wide.push({ kind: 'pages', ...pagesTable(pagesRow, one(rows, 'context')) });
  const missingWide = one(rows, 'wide');
  if (missingWide) {
    wide.push({ kind: 'missing', title: cellHTML(missingWide.cells[1]), body: `<p class="bx-missing">Not measured in this report. ${cellHTML(missingWide.cells[2])}</p>` });
  }

  const headlineHTML = value(rows, 'headline');
  const data = {
    score,
    verdict: text(rows, 'verdict'),
    measured,
    headline: headlineHTML,
    headlineText: headlineHTML.replace(/<[^>]+>/g, ''),
    question: question(audience, value(rows, 'question')),
    take: value(rows, 'take'),
    why,
    doFirst: value(rows, 'do'),
    source: value(rows, 'source'),
    charts,
    drawerCharts,
    firstLead,
    wide,
  };

  let chips = '';
  if (tags.length) {
    chips = `<span class="gx-aff"><small>Affects</small><span class="gx-tags">${goalChips(tags, 'all')}</span></span>`;
  } else if (audience === 'speed' && measured) {
    chips = '<span class="cb-chip">Foundation for all three</span>';
  }
  const right = audience === 'speed' ? '' : `${stagePills(measured)}${score ? `<span class="pu-score"><b>${esc(score)}</b>/100</span>` : ''}`;
  const number = numberRow
    ? `<div class="cb-num"><b>${bigNumber(cellText(numberRow.cells[0]))}</b><p>${cellHTML(numberRow.cells[1])}</p></div>` : '';
  const kicker = text(rows, 'kicker');

  block.classList.add('bx-card', 'lt-card', 'cb-card', aud.css);
  if (!measured) block.classList.add('is-unmeasured');
  block.innerHTML = `${kickerRow(esc(kicker), aud.id)}<div class="cb-tag"><p><span class="sl-aud"><i></i>${aud.label}</span>${chips}</p><p class="cb-tag-r">${right}</p></div><div class="cb-main"><div><h2 class="cb-display">${headlineHTML}</h2>${data.question}<p class="cb-take">${data.take}</p></div>${number}</div><div class="cb-ev"><div class="cb-ev-head"><p class="sl-k">The evidence</p><button type="button" class="cb-ev-more" data-drawer="${aud.id}">Full evidence <span aria-hidden="true">→</span></button></div><div class="cb-ev-charts">${charts.join('')}</div><p class="cb-ev-src">${data.source}</p></div>${whyDo(why, data.doFirst)}`;
  await styles;
  const panel = drawerPanel(audience, data);
  registerCard(block, { id: aud.id, label: aud.label, group: kicker, audience, panel });
}
