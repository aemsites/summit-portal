import { expect } from '@esm-bundle/chai';
import decorateCard from '../../blocks/bei-card/bei-card.js';

/** A bei-card as DIH writes it, in its section's .block-content, as ak.js groups it. */
function card(audience, rows) {
  document.body.innerHTML = '<main><div class="section"><div class="block-content"></div></div></main>';
  const block = document.createElement('div');
  block.className = `bei-card ${audience}`;
  block.innerHTML = rows.map(([key, cell]) => `<div><div><p>${key}</p></div><div><p>${cell}</p></div></div>`).join('');
  document.querySelector('.block-content').append(block);
  return block;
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
});
