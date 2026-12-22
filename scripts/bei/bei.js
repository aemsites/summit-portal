/**
 * Shared parts of the Brand Experiences landing page blocks (bei-*): reading the authored tables,
 * goal chips, the evidence charts and the page controller (contents rail, Present mode, evidence
 * drawer, chart tooltips, copy link, count-up and booth adaptations).
 *
 * The page follows Andrei Josan's landing page design (21 Dec 2026). Its markup and class names are
 * kept, so styles/bei-report.css is his stylesheet, reduced to the rules this page uses.
 *
 * Authored content model: every block is a table whose first cell is a key (`headline`, `chart`, …)
 * and whose other cells are values. Lists hold one item per row of a chart, fields joined by " | ";
 * a bold item is the brand's own. Digital Insights Hub writes these tables
 * (backend/app/services/brand_experiences/markup.py); see docs/da-portal-publishing.md there.
 */
import { getConfig, loadStyle } from '../ak.js';

// Audience names decided on 22 Dec 2026 (People, AI assistants, Personal agents), replacing
// Andrei's "Humans" and "Answering engines". The ids name the authored blocks and stay as they are.
export const AUDIENCES = {
  humans: { label: 'People', short: 'People', css: 'sl-humans', color: 'var(--aud-humans)', id: 'humans' },
  engines: { label: 'AI assistants', short: 'AI assistants', css: 'sl-engines', color: 'var(--aud-engines)', id: 'engines' },
  agents: { label: 'Personal agents', short: 'Personal agents', css: 'sl-agents', color: 'var(--aud-agents)', id: 'agents' },
  speed: { label: 'Page speed', short: 'Page speed', css: 'lt-found', color: '#a1a1aa', id: 'performance' },
};

export const ICONS = {
  download: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 15.5h12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  external: '<svg class="hv-ext" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M7 5h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  link: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  bulb: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5a5 5 0 0 0-3 9v2h6v-2a5 5 0 0 0-3-9ZM8 16h4M8.5 18h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 20 20"><path d="M5 10h10m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevron: '<svg class="lt-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  expand: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 3.5h-5v5M11.5 16.5h5v-5M3.5 3.5l5.5 5.5M16.5 16.5 11 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4.5v11l9-5.5Z" fill="currentColor"/></svg>',
};

const STAGES = [['Found', 'Measured'], ['Preferred', 'Not measured yet'], ['Chosen', 'Not measured yet']];

export function loadReportStyles() {
  return loadStyle(`${getConfig().codeBase}/styles/bei-report.css`);
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/* ---------- reading the authored table ---------- */

/** Rows as { key, cells }: the first cell is the key, the others the values. */
export function readRows(block) {
  return [...block.children].map((row) => {
    const cells = [...row.children];
    return { key: (cells[0]?.textContent || '').trim().toLowerCase(), cells: cells.slice(1) };
  }).filter((row) => row.key);
}

/** A cell's inline markup: its paragraphs' content, or the cell's when it has no paragraph. */
export function cellHTML(cell) {
  if (!cell) return '';
  const paragraphs = [...cell.querySelectorAll(':scope > p')];
  if (paragraphs.length) return paragraphs.map((p) => p.innerHTML.trim()).join(' ');
  return cell.innerHTML.trim();
}

export function cellText(cell) {
  return (cell?.textContent || '').replace(/\s+/g, ' ').trim();
}

/** List items of a cell: fields split on " | "; `strong` marks the brand's own row. */
export function listItems(cell) {
  return [...(cell?.querySelectorAll('li') || [])].map((li) => ({
    fields: li.textContent.split(' | ').map((field) => field.replace(/\s+/g, ' ').trim()),
    html: li.innerHTML,
    strong: !!li.querySelector(':scope > strong'),
  }));
}

export const one = (rows, key) => rows.find((row) => row.key === key);
export const all = (rows, key) => rows.filter((row) => row.key === key);
export const value = (rows, key, index = 0) => cellHTML(one(rows, key)?.cells[index]);
export const text = (rows, key, index = 0) => cellText(one(rows, key)?.cells[index]);

/** A row's link to a file, or null while DIH has not published it (placeholder href "#"). */
export function fileLink(rows, key) {
  const link = one(rows, key)?.cells[0]?.querySelector('a');
  const href = (link?.getAttribute('href') || '').trim();
  return href && href !== '#' ? link : null;
}

/** Bold in place of the authored emphasis, as Andrei's band and rows print it. */
export const emToB = (html) => html.replace(/<(\/?)em>/g, '<$1b>');

/* ---------- goals ---------- */

const goals = new Map();

export function setGoals(list) {
  list.forEach((goal) => goals.set(goal.code, goal));
}

export function goalTitle(code) {
  const goal = goals.get(code);
  return goal ? `${code}: ${goal.text}` : code;
}

/** "G1 Price leader, G3 Primary destination" -> [{ code, short, main }], main goal first. */
export function parseTags(source) {
  return String(source || '').split(',').map((part) => part.trim()).filter(Boolean)
    .map((part, index) => {
      const match = part.match(/^(G\d+)\s*(.*)$/);
      return { code: match ? match[1] : part, short: match ? match[2] : '', main: index === 0 };
    });
}

/** Goal chips. `labels`: 'all' (code and label), 'main' (label on the main goal only), 'none'. */
export function goalChips(tags, labels = 'all') {
  return tags.map((tag) => {
    const showLabel = labels === 'all' || (labels === 'main' && tag.main);
    const cls = ['gx-t', tag.main ? '' : 'is-sub', showLabel ? '' : 'is-code'].filter(Boolean).join(' ');
    const label = showLabel && tag.short ? `<span>${esc(tag.short)}</span>` : '';
    return `<span class="${cls}" data-goal="${tag.code.toLowerCase()}" title="${esc(goalTitle(tag.code))}"><b>${esc(tag.code)}</b>${label}</span>`;
  }).join('');
}

/* ---------- small parts ---------- */

/** "93%" -> 93<small>%</small>; "2.6 s" -> 2.6<small> s</small>; "#9" stays. */
export function bigNumber(source) {
  const number = String(source || '');
  const match = number.match(/^([^\d−-]*[−-]?[\d.,]+)(.*)$/);
  if (!match || !match[2]) return esc(number);
  return `${esc(match[1])}<small>${esc(match[2])}</small>`;
}

export function copyButton(id) {
  return `<button type="button" class="dl-copy" data-copy="${esc(id)}" aria-label="Copy a link to this section">${ICONS.link}<span>Copy link</span></button>`;
}

export function kickerRow(section, id) {
  return `<p class="cb-k"><span class="cb-k-sec">${section}</span><span class="dl-k-r">${copyButton(id)}<span class="cb-count"></span></span></p>`;
}

export function stagePills(measured) {
  return `<span class="cb-stage"><span class="pu-stage" title="Preferred and chosen: not measured yet"><span class="${measured ? 'is-on' : ''}">Found</span><span>Preferred</span><span>Chosen</span></span></span>`;
}

export function stageList(measured) {
  const items = STAGES.map(([name, note], index) => {
    const on = index === 0 && measured;
    const label = index === 0 && !measured ? 'Not measured in this report' : note;
    return `<li class="${on ? 'is-on' : ''}"><b>${name}</b><span>${label}</span></li>`;
  }).join('');
  return `<ol class="sl-stages" aria-label="Found, preferred, chosen">${items}</ol>`;
}

export function whyDo(why, doFirst, variant = 'card') {
  if (variant === 'drawer') {
    const whyPart = why ? `<div><p class="sl-k">Why it matters</p><p>${why.text}</p>${why.source ? `<p class="sl-src">${why.source}</p>` : ''}</div>` : '';
    return `<div class="lt-whydo">${whyPart}<div><p class="sl-k">${ICONS.bulb}Do first</p><p>${doFirst}</p></div></div>`;
  }
  const whyPart = why ? `<div><dt>Why it matters</dt><dd>${why.text}${why.source ? ` <cite>${why.source}</cite>` : ''}</dd></div>` : '';
  return `<dl class="pu-lines">${whyPart}<div><dt>${ICONS.bulb}Do first</dt><dd>${doFirst}</dd></div></dl>`;
}

/* ---------- evidence charts ---------- */

const pct = (number) => `${Number.parseFloat(number) || 0}%`;

function lead(number, caption) {
  return `<figcaption class="cb-lead"><b>${esc(number)}</b><span>${caption}</span></figcaption>`;
}

function rankChart(number, caption, items, note, unit) {
  const edge = (x) => {
    const at = Number.parseFloat(x) || 0;
    if (at >= 85) return ' is-end';
    return at <= 15 ? ' is-start' : '';
  };
  const marks = items.map(({ fields: [name, , x], strong }) => `<span class="cb-rk-m${strong ? ' is-self' : ''}${edge(x)}" style="--x:${pct(x)}"><em>${esc(name)}</em><i></i></span>`).join('');
  const ticks = Array.from({ length: 10 }, (_, i) => `<span style="--x:${((i / 9) * 100).toFixed(1)}%">${i + 1}</span>`).join('');
  const notePart = note ? `<p class="cb-chart-note">${note}</p>` : '';
  return `<figure class="cb-chart" data-unit="${esc(unit || 'position on Google page one')}">${lead(number, caption)}<div class="cb-rk"><div class="cb-rk-t">${marks}</div><div class="cb-rk-n">${ticks}</div></div>${notePart}</figure>`;
}

function splitChart(number, caption, items, unit) {
  const [own, other] = items;
  const ownLabel = `${esc(own?.fields[0])} ${esc(own?.fields[1])}`;
  const otherLabel = `${esc(other?.fields[0])} ${esc(other?.fields[1])}`;
  return `<figure class="cb-chart" data-unit="${esc(unit)}">${lead(number, caption)}<div class="cb-split"><i style="--w:${pct(own?.fields[2])}"></i></div><p class="cb-split-l"><span class="is-self">${ownLabel}</span><span>${otherLabel}</span></p></figure>`;
}

function barsChart(number, caption, items, unit) {
  const bars = items.map(({ fields: [name, label, width, flag], strong }) => {
    const cls = [strong ? 'is-self' : '', flag === 'blocked' ? 'is-off' : ''].filter(Boolean).join(' ');
    return `<li class="${cls}"><span class="cb-hb-n">${esc(name)}</span><span class="cb-hb-b"><i style="--w:${pct(width)}"></i></span><b>${esc(label)}</b></li>`;
  }).join('');
  return `<figure class="cb-chart" data-unit="${esc(unit)}">${lead(number, caption)}<ol class="cb-hb">${bars}</ol></figure>`;
}

function pairsChart(number, caption, items, names, unit) {
  const rows = items.map(({ fields, strong }) => {
    const [label, question, ownText, ownWidth, otherText, otherWidth] = fields;
    const hasOther = otherText !== undefined;
    const other = hasOther ? `<i style="--w:${pct(otherWidth)}"></i>` : '';
    const small = hasOther ? `<small>${esc(String(otherText).replace('%', ''))}</small>` : '';
    const values = `${ownText}|${otherText ?? ''}`;
    return `<li class="${strong ? 'is-gap' : ''}" title="${esc(question)}"><span class="cb-hb-n">${esc(label)}</span><span class="cb-pair-b" data-names="${esc(names.join('|'))}" data-values="${esc(values)}"><i class="is-self" style="--w:${pct(ownWidth)}"></i>${other}</span><b>${esc(String(ownText).replace('%', ''))}${small}</b></li>`;
  }).join('');
  const legend = names.map((name, i) => `<span class="${i === 0 ? 'is-self' : ''}">${esc(name)}</span>`).join('');
  return `<figure class="cb-chart" data-unit="${esc(unit || 'share of agent checks passed')}">${lead(number, caption)}<ol class="cb-pair">${rows}</ol><p class="cb-legend">${legend}</p></figure>`;
}

function speedChart(number, caption, items, goodLabel, goodX, status, unit) {
  const bars = items.map(({ fields: [name, label, width, state], strong }) => {
    const cls = [strong ? 'is-self' : '', strong && state !== 'good' ? 'is-bad' : ''].filter(Boolean).join(' ');
    return `<li class="${cls}"><span class="cb-hb-n">${esc(name)}</span><span class="cb-hb-b"><i style="--w:${pct(width)}"></i></span><b>${esc(label)}</b></li>`;
  }).join('');
  const sitewide = items.some(({ fields: [name] }) => name.endsWith('*'))
    ? '<p class="cb-chart-note">* Whole site: Chrome has too little data for that homepage alone.</p>' : '';
  const cls = status && status !== 'good' ? ' is-bad' : '';
  return `<figure class="cb-chart${cls}" data-unit="${esc(unit)}">${lead(number, caption)}<ol class="cb-hb cb-thr" style="--t:${goodX}%">${bars}<li class="cb-thr-l" aria-hidden="true"><span></span><span><em>${esc(goodLabel)}</em></span><b></b></li></ol>${sitewide}</figure>`;
}

/**
 * One evidence chart from a `chart` row: kind, lead number, caption, list[, extras].
 * `unit` names what the bars measure, for tooltips.
 */
export function chartFigure(row, unit = '') {
  const [kindCell, numberCell, captionCell, listCell, extra1, extra2, extra3] = row.cells;
  const kind = cellText(kindCell);
  const number = cellText(numberCell);
  const caption = cellHTML(captionCell);
  if (kind === 'missing') {
    return `<figure class="cb-chart is-missing"><p class="cb-missing"><strong>${esc(number)}</strong>Not measured in this report. ${caption}</p></figure>`;
  }
  const items = listItems(listCell);
  if (kind === 'rank') return rankChart(number, caption, items, cellHTML(extra1), unit);
  if (kind === 'split') return splitChart(number, caption, items, unit);
  if (kind === 'bars') return barsChart(number, caption, items, unit);
  if (kind === 'pairs') {
    const names = cellText(extra1).split(',').map((name) => name.trim()).filter(Boolean);
    return pairsChart(number, caption, items, names, unit);
  }
  if (kind === 'speed') {
    const goodX = Number.parseFloat(cellText(extra2)) || 0;
    return speedChart(number, caption, items, cellText(extra1), goodX, cellText(extra3), unit);
  }
  return `<figure class="cb-chart">${lead(number, caption)}</figure>`;
}

/* ---------- registration: the controller lays the page out once its blocks are in ---------- */

const state = { cards: [], panels: new Map(), teaser: null, timer: 0, order: null };

function schedule() {
  window.clearTimeout(state.timer);
  state.timer = window.setTimeout(async () => {
    const page = await import('./bei-page.js');
    page.layout(state);
  });
}

/** A card (scores, an audience, next steps) joins the contents rail, Present mode, the drawer. */
export function registerCard(block, { id, label, group = '', audience = null, panel = null }) {
  // Blocks load in any order and the layout moves the cards it has, so keep the authored order,
  // read before the first layout (ak.js puts each block in its section's .block-content).
  state.order ??= [...document.querySelectorAll('main .block-content > div[class], main .block')];
  block.id = id;
  block.dataset.label = label;
  block.dataset.group = group;
  block.dataset.slide = '';
  if (audience) block.dataset.audience = audience;
  if (!state.cards.includes(block)) state.cards.push(block);
  if (panel) state.panels.set(id, panel);
  schedule();
}

export function registerTeaser(section) {
  state.teaser = section;
  schedule();
}

export function registerCover() {
  schedule();
}
