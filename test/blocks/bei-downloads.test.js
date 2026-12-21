import { expect } from '@esm-bundle/chai';
import decorateHero from '../../blocks/bei-hero/bei-hero.js';
import decorateTakeaway from '../../blocks/bei-takeaway/bei-takeaway.js';
import { syncBoothNote } from '../../scripts/bei/bei-page.js';

/** A DA block table in its own section, as the page's markup arrives from DIH. */
function block(name, rows) {
  const section = document.createElement('div');
  section.className = 'section';
  const el = document.createElement('div');
  el.className = name;
  el.innerHTML = rows.map(([key, cell]) => `<div><div><p>${key}</p></div><div><p>${cell}</p></div></div>`).join('');
  section.append(el);
  document.querySelector('main').append(section);
  return el;
}

const PREVIEW = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>')}`;

const TAKEAWAY = [
  ['eyebrow', 'Take it with you · one page'],
  ['title', 'Take it to your <em>executives.</em>'],
  ['intro', 'The three audiences on one page.'],
  ['teaser', '<a href="/drafts/bei/acme/executive-teaser.pdf">Download teaser (PDF)</a>'],
  ['preview', `<a href="${PREVIEW}">Executive teaser for Acme</a>`],
  ['report', '<a href="#">Full report (PDF)</a>'],
];

describe('bei blocks: downloads', () => {
  let realFetch;

  beforeEach(() => {
    document.body.innerHTML = '<main></main>';
    realFetch = window.fetch;
  });

  afterEach(() => {
    window.fetch = realFetch;
  });

  it('offers the full report only once DIH has published its PDF', async () => {
    const unpublished = block('bei-hero', [['company', 'Acme'], ['download', '<a href="#">Download full report (PDF)</a>']]);
    await decorateHero(unpublished);
    expect(unpublished.querySelector('.hv-actions')).to.equal(null);

    const published = block('bei-hero', [['company', 'Acme'], ['download', '<a href="/acme-report.pdf">Download full report (PDF)</a>']]);
    await decorateHero(published);
    expect(published.querySelector('.hv-actions a').getAttribute('href')).to.contain('/acme-report.pdf');
  });

  it('shows the teaser once its files exist, and drops the card when nothing can be downloaded', async () => {
    window.fetch = async () => ({ ok: false });
    const waiting = block('bei-takeaway', TAKEAWAY);
    const section = waiting.closest('.section');
    await decorateTakeaway(waiting);
    expect(section.isConnected).to.equal(false);

    window.fetch = async () => ({ ok: true });
    const ready = block('bei-takeaway', TAKEAWAY);
    await decorateTakeaway(ready);
    const buttons = [...ready.querySelectorAll('.bx-teaser-actions a')].map((a) => a.textContent.trim());
    expect(buttons).to.deep.equal(['Download teaser (PDF)']);
    expect(ready.querySelector('.bx-teaser-preview img').getAttribute('src')).to.equal(PREVIEW);
  });
});

describe('bei page: booth download note', () => {
  const BOOTH_NOTE = 'PDFs are available in your emailed report.';

  function boothNote() {
    return document.querySelector('#booth-return .booth-download-note');
  }

  beforeEach(() => {
    document.body.innerHTML = `<main></main><div id="booth-return"><small class="booth-download-note">${BOOTH_NOTE}</small></div>`;
  });

  it('keeps the portal note while the page offers the full report', () => {
    document.querySelector('main').innerHTML = '<a data-offer="teaser" href="/t.pdf">Teaser</a><a data-offer="report" href="/r.pdf">Full report</a>';
    syncBoothNote();
    expect(boothNote().textContent).to.equal(BOOTH_NOTE);
    expect(boothNote().style.display).to.equal('');
  });

  it('promises only the one-page summary on a teaser-only page', () => {
    document.querySelector('main').innerHTML = '<a data-offer="teaser" href="/t.pdf">Teaser</a>';
    syncBoothNote();
    expect(boothNote().textContent).to.equal('The one-page summary (PDF) is in your emailed report.');
    expect(boothNote().style.display).to.equal('');
  });

  it('hides the note while the page offers no PDF, and restores it when one appears', () => {
    syncBoothNote();
    expect(boothNote().style.display).to.equal('none');

    document.querySelector('main').innerHTML = '<a data-offer="report" href="/r.pdf">Full report</a>';
    syncBoothNote();
    expect(boothNote().textContent).to.equal(BOOTH_NOTE);
    expect(boothNote().style.display).to.equal('');
  });
});
