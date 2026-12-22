/**
 * bei-peer: a peer customer story, shown inside the next-steps card (Andrei's placement).
 *
 * Rows: kicker | company (name, industry, region) | headline | why | result (the first prints) |
 * link |
 * caveat | empty (no story selected).
 */
import {
  all, cellHTML, cellText, esc, loadReportStyles, one, readRows, text, value,
} from '../../scripts/bei/bei.js';

const VISUAL = '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><rect width="320" height="200" fill="#ececef"/><g transform="translate(112 22)"><rect width="96" height="178" rx="16" fill="#fff" stroke="#d4d4d8" stroke-width="2"/><rect x="34" y="8" width="28" height="5" rx="2.5" fill="#e4e4e7"/><rect x="10" y="22" width="76" height="40" rx="6" fill="#e4e4e7"/><rect x="10" y="70" width="52" height="7" rx="3.5" fill="#d4d4d8"/><rect x="10" y="83" width="70" height="5" rx="2.5" fill="#e4e4e7"/><rect x="10" y="98" width="35" height="34" rx="5" fill="#f1f1f3"/><rect x="51" y="98" width="35" height="34" rx="5" fill="#f1f1f3"/><rect x="10" y="140" width="76" height="14" rx="7" fill="#18181b"/></g></svg>';
const FIGURE = /([+−-]?\d[\d.,]*\s?(?:%|×|x\b|percent))/i;

export default async function decorate(block) {
  const styles = loadReportStyles();
  const rows = readRows(block);
  const kicker = text(rows, 'kicker') || 'Peer success story';
  const empty = one(rows, 'empty');
  block.classList.add('rm-peerc');
  block.setAttribute('role', 'figure');
  block.setAttribute('aria-label', kicker);
  if (empty) {
    block.innerHTML = `<div class="rm-peerc-b"><p class="rm-peerc-k"><span>${esc(kicker)}</span></p><p class="rm-peerc-s">${cellHTML(empty.cells[0])}</p></div>`;
    await styles;
    return;
  }
  const company = one(rows, 'company');
  const name = cellText(company?.cells[0]);
  const results = all(rows, 'result').map((row) => cellHTML(row.cells[0]));
  const first = results[0] || '';
  const figure = first.replace(/<[^>]+>/g, '').match(FIGURE)?.[1];
  const result = figure
    ? `<p class="rm-peerc-r"><b class="rm-peerc-n">${esc(figure)}</b><span>${first}</span></p>`
    : `<p class="rm-peerc-r"><span>${first}</span></p>`;
  const link = one(rows, 'link')?.cells[0]?.querySelector('a');
  const linkHTML = link ? ` <a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">${esc(link.textContent)}</a>` : '';
  block.innerHTML = `<div class="rm-peerc-v" aria-hidden="true">${VISUAL}<span>${esc(name)}</span></div><div class="rm-peerc-b"><p class="rm-peerc-k"><span>${esc(kicker)}</span><em>${esc(name)}</em></p><h3 class="rm-peerc-h">${value(rows, 'headline')}</h3>${result}<p class="rm-peerc-s">${value(rows, 'why')}</p><p class="rm-peerc-s rm-peerc-c">${value(rows, 'caveat')}${linkHTML}</p></div>`;
  await styles;
}
