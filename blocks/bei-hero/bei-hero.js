/**
 * bei-hero: the cover of a Brand Experiences landing page (Andrei's red hero).
 *
 * Rows: report | date | company (a link to the brand's site) | lede | download (optional link to
 * the full report PDF) | screenshot (picture of the homepage).
 */
import {
  ICONS, cellText, esc, fileLink, loadReportStyles, one, readRows, registerCover, text, value,
} from '../../scripts/bei/bei.js';

export default async function decorate(block) {
  const styles = loadReportStyles();
  const rows = readRows(block);
  const company = one(rows, 'company')?.cells[0];
  const link = company?.querySelector('a');
  const name = cellText(company);
  const date = text(rows, 'date');
  const report = text(rows, 'report') || 'Brand Experiences Intelligence Report';
  const download = fileLink(rows, 'download');
  const picture = one(rows, 'screenshot')?.cells[0]?.querySelector('picture, img');

  let title = esc(name);
  if (link) {
    const host = new URL(link.href, window.location.href).hostname.replace(/^www\./, '');
    // rh-insight-badge: the class the portal's report tracking and feedback read the site from.
    title = `<a class="rh-insight-badge" href="${esc(link.href)}" target="_blank" rel="noopener noreferrer" title="Visit ${esc(host)} (opens in a new tab)">${esc(name)}${ICONS.external}</a>`;
  }
  const kicker = `${esc(report)}${date ? ` · <span class="nw">${esc(date)}</span>` : ''}`;
  const action = download
    ? `<div class="hv-actions"><a class="bx-btn bx-btn-light hv-btn-lg rd-cta-btn" href="${esc(download.href)}" download data-offer="report">${ICONS.download}<span>Download full report <em>(PDF)</em></span></a></div>`
    : '';

  block.classList.add('hv-red');
  block.innerHTML = `<img src="/img/icons/hero-bg.svg" alt="" aria-hidden="true" class="hv-bg"><div class="hv-text"><p class="hv-kicker">${kicker}</p><h1 class="hv-name">${title}</h1><p class="hv-lede">${value(rows, 'lede')}</p>${action}</div><figure class="hv-shot"></figure>`;
  if (picture) {
    picture.querySelectorAll('img').forEach((img) => { img.removeAttribute('loading'); });
    block.querySelector('.hv-shot').append(picture);
  } else {
    block.querySelector('.hv-shot').remove();
  }
  await styles;
  registerCover();
}
