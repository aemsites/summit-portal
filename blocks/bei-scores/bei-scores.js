/**
 * bei-scores: card 01, "Agentic readiness scores": three scores out of 100, never averaged.
 *
 * Rows: kicker | headline | lede | score (audience, score or "—", headline, goal tags) × 3.
 */
import {
  AUDIENCES, ICONS, all, cellHTML, cellText, esc, goalChips, kickerRow, loadReportStyles,
  parseTags, readRows, registerCard, text, value,
} from '../../scripts/bei/bei.js';

const RADII = { humans: 80, engines: 66, agents: 52 };

function ring(scores) {
  const circles = scores.map(({ audience, score }) => {
    const r = RADII[audience];
    const c = 2 * Math.PI * r;
    const stroke = AUDIENCES[audience].color;
    const arc = Number.isFinite(score)
      ? `<circle class="arc" cx="90" cy="90" r="${r}" stroke="${stroke}" stroke-dasharray="${((score / 100) * c).toFixed(1)} ${c.toFixed(1)}"/>`
      : '';
    return `<circle class="trk" cx="90" cy="90" r="${r}" stroke="${stroke}"/>${arc}`;
  }).join('');
  const label = scores.map(({ audience, text: t }) => `${AUDIENCES[audience].label.toLowerCase()} ${t}`).join(', ');
  const legend = scores.map(({ audience, text: t }) => `<li class="${AUDIENCES[audience].css}"><i></i>${AUDIENCES[audience].label}<b>${esc(t)}</b></li>`).join('');
  const icon = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 11 12.5 32h23Z" fill="none" stroke="#d4d4d8" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="11" r="5.5" fill="var(--aud-humans)"/><circle cx="12.5" cy="32" r="5.5" fill="var(--aud-engines)"/><circle cx="35.5" cy="32" r="5.5" fill="var(--aud-agents)"/></svg>';
  return `<div class="sl-score" aria-label="Scores out of 100: ${esc(label)}"><div class="sl-ring"><svg viewBox="0 0 180 180" aria-hidden="true"><g transform="rotate(-90 90 90)">${circles}</g></svg><div class="sl-ring-c dl-ring-ico">${icon}</div></div><ul class="sl-score-leg"><li style="display:block"><span class="sl-score-k">Scores out of 100</span></li>${legend}</ul></div>`;
}

function headline(html) {
  // "Be found. Be preferred. <em>Be chosen.</em>" as Andrei sets it: each phrase kept whole.
  const match = html.match(/^(.*?)<em>(.*)<\/em>\s*$/);
  if (!match) return html;
  const phrases = match[1].split(/(?<=\.)\s+/).filter(Boolean).map((p) => `<span class="nw">${p.trim()}</span>`).join(' ');
  return `${phrases}<br><span class="bx-red">${match[2]}</span>`;
}

export default async function decorate(block) {
  const styles = loadReportStyles();
  const rows = readRows(block);
  const scores = all(rows, 'score').map(({ cells }) => {
    const label = cellText(cells[1]);
    const number = Number.parseFloat(label);
    return {
      audience: cellText(cells[0]),
      text: label,
      score: Number.isFinite(number) ? number : null,
      headline: cellHTML(cells[2]),
      tags: parseTags(cellText(cells[3])),
    };
  }).filter((s) => RADII[s.audience]);

  const items = scores.map((s) => {
    const aud = AUDIENCES[s.audience];
    const dial = Number.isFinite(s.score)
      ? `<circle class="arc" cx="22" cy="22" r="19" pathLength="100" stroke-dasharray="${s.score} 100"/>`
      : '';
    return `<li class="${aud.css}"><a class="dl-rr gx-rr" href="#${aud.id}"><span class="dl-rr-d" style="--v:${s.score ?? 0}"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="19"/>${dial}</svg><b>${esc(s.text)}</b></span><span class="dl-rr-t"><small>${aud.label}</small><span class="cb-r-h">${s.headline}</span></span><span class="gx-tags">${goalChips(s.tags, 'main')}</span><span class="dl-rr-go" aria-hidden="true">${ICONS.arrow}</span></a></li>`;
  }).join('');

  const kicker = text(rows, 'kicker') || 'Agentic readiness scores';
  block.classList.add('bx-card', 'lt-card', 'cb-card', 'cb-c-score');
  block.innerHTML = `${kickerRow(esc(kicker), 'readiness')}<div class="cb-intro-grid"><div><h2 class="cb-display">${headline(value(rows, 'headline'))}</h2><p class="cb-lede">${value(rows, 'lede')}</p></div><div class="cb-ring">${ring(scores)}</div></div><ul class="dl-rrows">${items}</ul>`;
  await styles;
  registerCard(block, { id: 'readiness', label: kicker });
}
