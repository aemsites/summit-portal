/**
 * bei-goals: the dark band under the cover: the brand's three inferred goals and "What we found".
 *
 * Rows: title | source (label, optional link to the document) | goal (code, goal, short label,
 * quote) × 3 | found (audience, number, line, goal tags, caption) × 4 | empty (no goals inferred).
 * "x of 4 findings" and each goal's dots are counted from the findings' goal tags.
 */
import {
  AUDIENCES, all, cellHTML, cellText, emToB, esc, goalTitle, loadReportStyles, one, parseTags,
  readRows, registerCover, setGoals, text,
} from '../../scripts/bei/bei.js';

function sourceLabel(row) {
  if (!row) return '';
  const label = esc(cellText(row.cells[0]));
  const link = row.cells[1]?.querySelector('a');
  return link ? `<a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer" title="${esc(cellText(row.cells[1]))}">${label}</a>` : label;
}

export default async function decorate(block) {
  const styles = loadReportStyles();
  const rows = readRows(block);
  const goals = all(rows, 'goal').map(({ cells }) => ({
    code: cellText(cells[0]),
    text: cellText(cells[1]),
    short: cellText(cells[2]),
    quote: cellText(cells[3]),
  }));
  setGoals(goals);
  const found = all(rows, 'found').map(({ cells }) => ({
    audience: cellText(cells[0]),
    number: cellText(cells[1]),
    line: emToB(cellHTML(cells[2])),
    tags: parseTags(cellText(cells[3])),
    caption: cellText(cells[4]),
  }));

  const goalItems = goals.map((goal) => {
    const linked = found.filter((f) => f.tags.some((tag) => tag.code === goal.code));
    const dots = linked.map((f) => `<i style="--c:${AUDIENCES[f.audience]?.color}" title="${esc(AUDIENCES[f.audience]?.short)}"></i>`).join('');
    const key = goal.code.toLowerCase();
    const quote = goal.quote ? ` title="${esc(goal.quote)}"` : '';
    return `<li data-hl="${key}"${quote}><div class="ha-col"><span class="bx-g" data-goal="${key}" title="${esc(goalTitle(goal.code))}">${esc(goal.code)}</span><p class="ha-t">${esc(goal.text)}</p><p class="ha-s"><span class="ha-dots">${dots}</span>${linked.length} of ${found.length} findings</p></div></li>`;
  }).join('');

  const foundItems = found.map((f) => {
    const aud = AUDIENCES[f.audience] || AUDIENCES.humans;
    const chips = f.tags.map((tag) => `<span class="bx-g${tag.main ? '' : ' is-sub'}" data-goal="${tag.code.toLowerCase()}" title="${esc(goalTitle(tag.code))}">${esc(tag.code)}</span>`).join('');
    const ids = f.tags.map((tag) => tag.code.toLowerCase()).join(' ');
    const caption = f.caption ? ` title="${esc(`${f.number} ${f.caption}`)}"` : '';
    return `<li data-hl="${ids}"><a class="he-s" href="#${aud.id}" style="--c:${aud.color}"${caption}><span class="he-top"><span class="gs-aud"><i></i>${esc(aud.short)}</span><span class="he-g">${chips}</span></span><b class="he-n${/[a-z]{3,}/i.test(f.number) ? ' is-text' : ''}">${esc(f.number)}</b><span class="he-f">${f.line}</span></a></li>`;
  }).join('');

  const title = text(rows, 'title');
  const empty = one(rows, 'empty');
  const goalsPart = goals.length
    ? `<ol class="ha-cols">${goalItems}</ol>`
    : `<p class="cg-empty">${esc(cellText(empty?.cells[0]) || 'No brand goals were inferred for this report.')}</p>`;

  block.classList.add('hv-dark', 'cg', 'ha-hero', 'he-hero', 'hf-hero');
  block.setAttribute('role', 'region');
  block.setAttribute('aria-label', `${title}, and what we found`);
  block.innerHTML = `<div class="cg-head"><p class="hv-eyebrow">${esc(title)}</p><p class="cg-src">${sourceLabel(one(rows, 'source'))}</p></div>${goalsPart}<div class="he-row"><div class="cg-head"><p class="hv-eyebrow">What we found</p><p class="cg-src"><span class="he-legend"><span class="bx-g">G</span>hurts most<span class="bx-g is-sub">G</span>also hurts</span></p></div><ul class="he-stats">${foundItems}</ul></div>`;
  await styles;
  registerCover();
}
