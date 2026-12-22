import { expect } from '@esm-bundle/chai';
import decorateCard from '../../blocks/bei-card/bei-card.js';
import { placeRankLabels } from '../../scripts/bei/bei-page.js';

/** A bei-card as DIH writes it, in its section's .block-content, as ak.js groups it. */
function card(audience, rows) {
  document.body.innerHTML = '<main><div class="section"><div class="block-content"></div></div></main>';
  const block = document.createElement('div');
  block.className = `bei-card ${audience}`;
  block.innerHTML = rows.map(([key, cell]) => `<div><div><p>${key}</p></div><div><p>${cell}</p></div></div>`).join('');
  document.querySelector('.block-content').append(block);
  return block;
}

/** A page-one chart row as DIH writes it: chart | rank | lead | caption | markers | note. */
function rankRow(markers) {
  const list = markers.map(([name, position, self]) => {
    const fields = `${name} | ${position} | ${(((position - 1) / 9) * 100).toFixed(1)}%`;
    return self ? `<li><strong>${fields}</strong></li>` : `<li>${fields}</li>`;
  }).join('');
  const cells = ['chart', 'rank', '#6', 'on Google page one.'].map((cell) => `<div><p>${cell}</p></div>`);
  return `<div>${cells.join('')}<div><ul>${list}</ul></div><div><p></p></div></div>`;
}

/** Sets the chart's width and places its labels, as the page's ResizeObserver does on screen. */
function resize(chart, width) {
  chart.style.width = `${width}px`;
  placeRankLabels(chart.querySelector('.cb-rk-t'));
}

/** Labels in the same row never overlap and stay within reach of the track. */
function labelsApart(chart) {
  const track = chart.querySelector('.cb-rk-t').getBoundingClientRect();
  const rows = new Map();
  chart.querySelectorAll('.cb-rk-m').forEach((mark) => {
    const row = mark.classList.contains('is-up');
    rows.set(row, [...(rows.get(row) || []), mark.querySelector('em').getBoundingClientRect()]);
  });
  const inside = (rect) => rect.left >= track.left - 12.5 && rect.right <= track.right + 12.5;
  return [...rows.values()].every((rects) => rects.sort((a, b) => a.left - b.left)
    .every((rect, i) => inside(rect) && (i === 0 || rect.left >= rects[i - 1].right)));
}

describe('bei-card', () => {
  it('shows the audience score without the found, preferred and chosen labels', async () => {
    const block = card('humans', [
      ['kicker', 'Brand visibility'],
      ['measured', 'yes'],
      ['score', '55'],
      ['headline', 'Ahead of Amazon, <em>still short of the top spot.</em>'],
      ['take', 'IKEA ranks #3 on Google for "couch".'],
    ]);
    await decorateCard(block);
    await new Promise((resolve) => { setTimeout(resolve, 100); });

    const header = block.querySelector('.cb-tag-r');
    expect(header.textContent).to.equal('55/100');
    const drawer = document.querySelector('dialog.lt-drawer [data-panel="humans"]');
    expect(drawer.textContent).to.contain('55/100');
    [block, drawer].forEach((el) => {
      expect(el.textContent).not.to.match(/\bFound\b|\bPreferred\b|\bChosen\b|not measured yet/i);
    });
  });

  it('keeps page-one labels apart at any width (TD at #6, Scotiabank at #7)', async () => {
    const block = card('humans', [
      ['kicker', 'Brand visibility'],
      ['measured', 'yes'],
      ['score', '55'],
      ['headline', 'Sixth on page one.'],
      ['take', 'TD Bank ranks #6 on Google for "bank".'],
    ]);
    block.insertAdjacentHTML('beforeend', rankRow([['TD Bank', 6, true], ['Scotiabank', 7], ['BMO', 9]]));
    await decorateCard(block);
    const still = document.createElement('style');
    still.textContent = '.cb-rk-m { transition: none !important; left: var(--x) !important; opacity: 1 !important; }';
    document.head.append(still);
    const chart = block.querySelector('.cb-rk');

    resize(chart, 600);
    expect(labelsApart(chart)).to.equal(true);
    expect(chart.querySelectorAll('.cb-rk-m.is-up').length).to.equal(0);

    resize(chart, 330);
    expect(labelsApart(chart)).to.equal(true);

    resize(chart, 600);
    expect(chart.querySelectorAll('.cb-rk-m.is-up').length).to.equal(0);
    expect(chart.classList.contains('has-up')).to.equal(false);
    still.remove();
  });

  it('moves a label up a row when it fits nowhere beside its neighbour', async () => {
    const block = card('humans', [['kicker', 'Brand visibility'], ['measured', 'yes'], ['score', '40']]);
    block.insertAdjacentHTML('beforeend', rankRow([['Royal Bank of Canada', 4, true], ['Bank of Montreal', 5]]));
    await decorateCard(block);
    const still = document.createElement('style');
    still.textContent = '.cb-rk-m { transition: none !important; left: var(--x) !important; opacity: 1 !important; }';
    document.head.append(still);
    const chart = block.querySelector('.cb-rk');
    resize(chart, 330);

    expect(chart.querySelector('.cb-rk-m.is-up em').textContent).to.equal('Bank of Montreal');
    expect(chart.classList.contains('has-up')).to.equal(true);
    expect(labelsApart(chart)).to.equal(true);
    still.remove();
  });
});
