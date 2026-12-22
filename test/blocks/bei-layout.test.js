import { expect } from '@esm-bundle/chai';
import { registerCard } from '../../scripts/bei/bei.js';

const settle = () => new Promise((resolve) => { setTimeout(resolve, 100); });

/** The report section as DIH writes it: ak.js puts its blocks in the section's .block-content. */
function reportSection(names) {
  document.body.innerHTML = '<main><div class="section"><div class="block-content"></div></div></main>';
  const content = document.querySelector('.block-content');
  return names.map((name) => {
    const block = document.createElement('div');
    block.className = name;
    content.append(block);
    return block;
  });
}

describe('bei page layout', () => {
  it('keeps the authored order whichever block loads first', async () => {
    const [scores, people, steps] = reportSection(['bei-scores', 'bei-card', 'bei-steps']);

    // On the live site the blocks' scripts arrive in any order: here next steps first, scores last.
    registerCard(steps, { id: 'steps', label: 'Next steps' });
    await settle();
    registerCard(people, { id: 'humans', label: 'People', group: 'Brand visibility', audience: 'humans' });
    await settle();
    registerCard(scores, { id: 'scores', label: 'Agentic readiness scores' });
    await settle();

    const order = [...document.querySelectorAll('.pu-doc-main > [id]')].map((el) => el.id);
    expect(order).to.deep.equal(['scores', 'humans', 'steps']);
    const rail = [...document.querySelectorAll('.pu-toc ol li a')].map((a) => a.textContent);
    expect(rail).to.deep.equal(['01Agentic readiness scores', '02People', '03Next steps']);
  });
});
