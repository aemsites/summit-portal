/**
 * bei-steps: card 06, next steps. Four moves in a fixed order, Now then Next, each with a
 * Today → Goal track whose goal follows a fixed rule and whose benchmark is a named rival.
 *
 * Rows: kicker | headline | sub | step (audience, phase, title, text, team, goal tags) followed
 * by its
 * track (measure, today, goal, benchmark, positions "today, goal, benchmark" in %, met|open, rule)
 * or track (missing, label, reason).
 */
import {
  AUDIENCES, cellHTML, cellText, esc, goalChips, kickerRow, loadReportStyles, parseTags, readRows,
  registerCard, text, value,
} from '../../scripts/bei/bei.js';

const STEP_COLOR = { speed: '#52525b', humans: 'var(--aud-humans)', engines: 'var(--aud-engines)', agents: 'var(--aud-agents)' };

function trackHTML(cells) {
  const [measure, today, goal, bench, , , rule] = cells.map(cellHTML);
  if (cellText(cells[0]) === 'missing') {
    return `<div class="rm-bar is-missing"><p class="rm-bar-h"><span>${today}</span></p><p class="rm-note">${goal}</p></div>`;
  }
  const [n, g, p] = cellText(cells[4]).split(',').map((v) => Number.parseFloat(v));
  const vars = [`--n:${n || 0}%`, `--g:${g || 0}%`, Number.isFinite(p) ? `--p:${p}%` : ''].filter(Boolean).join(';');
  const peer = bench ? `<i class="rm-peer"><span>${bench}</span></i>` : '';
  const isMet = cellText(cells[5]) === 'met';
  const label = `${cellText(cells[0])}: today ${cellText(cells[1])}, goal ${cellText(cells[2])}${bench ? `, benchmark ${cellText(cells[3])}` : ''}`;
  const end = Math.max(g || 0, p || 0) > 80 ? ' is-end' : '';
  const goalText = isMet ? `${goal} · goal met` : goal;
  return `<div class="rm-bar${isMet ? ' is-met' : ''}" role="img" aria-label="${esc(label)}"><p class="rm-bar-h"><span>${measure}</span><span class="rm-bar-v"><b>${today}</b> → ${goalText}</span></p><div class="rm-track${end}" style="${vars}"><i class="rm-gap"></i>${peer}<i class="rm-goal"></i><i class="rm-now"></i></div><p class="rm-note">${rule}</p></div>`;
}

function stepHTML(step, index) {
  const aud = AUDIENCES[step.audience] || AUDIENCES.humans;
  const label = step.audience === 'speed' ? 'All audiences' : aud.label;
  const kicker = index === 0 ? '<p class="rm-k">Start here</p>' : '';
  const team = step.team ? `<span>${step.team}</span>` : '';
  const helps = step.tags.length
    ? `<span class="rm-helps"><small>Helps</small><span class="gx-tags">${goalChips(step.tags, 'none')}</span></span>` : '<span></span>';
  return `<li class="rm-step${index === 0 ? ' is-first' : ''}" style="--c:${STEP_COLOR[step.audience] || '#52525b'}"><span class="rm-n" aria-hidden="true">${index + 1}</span><div class="rm-b"><div class="rm-txt">${kicker}<h3>${step.title}</h3>${step.text ? `<p class="rm-p">${step.text}</p>` : ''}<p class="rm-tags"><span class="rm-aud"><i></i>${label}</span>${team}</p></div><div class="rm-side">${step.track}<p class="rm-foot">${helps}<a class="rm-ev" href="#${aud.id}" aria-label="See the evidence for ${aud.label}">Evidence <span aria-hidden="true">↑</span></a></p></div></div></li>`;
}

export default async function decorate(block) {
  const styles = loadReportStyles();
  const rows = readRows(block);
  const steps = [];
  rows.forEach((row) => {
    if (row.key === 'step') {
      const [audience, phase, title, stepText, team, tags] = row.cells;
      steps.push({
        audience: cellText(audience),
        phase: cellText(phase),
        title: cellHTML(title),
        text: cellHTML(stepText),
        team: cellHTML(team),
        tags: parseTags(cellText(tags)),
        track: '',
      });
    } else if (row.key === 'track' && steps.length) {
      steps[steps.length - 1].track = trackHTML(row.cells);
    }
  });
  const lanes = [['now', 'Now'], ['next', 'Next']].map(([phase, label], laneIndex) => {
    const items = steps.map((step, index) => (step.phase === phase ? stepHTML(step, index) : '')).join('');
    if (!items) return '';
    return `<div class="rm-lane${laneIndex ? ' is-next' : ''}"><b>${label}</b></div><ol class="rm-steps">${items}</ol>`;
  }).join('');
  const headline = value(rows, 'headline').replace(/<em>(.*)<\/em>/, '<span class="bx-red">$1</span>');
  const kicker = text(rows, 'kicker') || 'Next steps';

  block.classList.add('bx-card', 'lt-card', 'cb-card', 'cb-c-next');
  block.innerHTML = `${kickerRow(esc(kicker), 'next-steps')}<h2 class="cb-display">${headline}</h2><p class="cb-lede">${value(rows, 'sub')}</p><div class="rm"><p class="rm-key" aria-hidden="true"><span class="rm-key-now">Today</span><span class="rm-key-goal">Goal</span><span class="rm-key-peer">Benchmark</span></p><div class="rm-flow">${lanes}</div></div>`;
  await styles;
  registerCard(block, { id: 'next-steps', label: kicker });
}
