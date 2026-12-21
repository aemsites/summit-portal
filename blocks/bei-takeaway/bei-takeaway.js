/**
 * bei-takeaway: "Take it with you": the one-page executive teaser (preview and PDF) and the full
 * report. The teaser prints after the page is published, because its QR code carries the page's
 * link; until its files exist the card offers only what is there.
 *
 * Rows: eyebrow | title | intro | teaser (link to the PDF) | preview (link to its image) |
 * report (link to the full report PDF).
 */
import {
  ICONS, cellText, esc, fileLink, loadReportStyles, one, readRows, registerTeaser, text, value,
} from '../../scripts/bei/bei.js';

async function exists(url) {
  if (!url) return false;
  try {
    const response = await fetch(url, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

function lightbox(src) {
  const main = document.querySelector('main');
  if (main.querySelector(':scope > .bx-lightbox')) return;
  main.insertAdjacentHTML('beforeend', `<div class="bx-lightbox" hidden role="dialog" aria-modal="true" aria-label="Executive teaser preview"><div class="bx-lightbox-bar"><a class="bx-lightbox-download bx-btn bx-btn-light rd-cta-btn" href="#" download>${ICONS.download}<span>Download PDF</span></a><button type="button" class="bx-lightbox-close" aria-label="Close">×</button></div><img src="${esc(src)}" alt="Executive teaser, page one"></div>`);
}

export default async function decorate(block) {
  const styles = loadReportStyles();
  const rows = readRows(block);
  const teaser = fileLink(rows, 'teaser');
  const preview = fileLink(rows, 'preview');
  const report = fileLink(rows, 'report');
  const [hasTeaser, hasPreview] = await Promise.all([exists(teaser?.href), exists(preview?.href)]);

  const buttons = [];
  if (hasTeaser) buttons.push(`<a class="bx-btn bx-btn-dark rd-cta-btn" href="${esc(teaser.href)}" download data-offer="teaser">${ICONS.download}<span>Download teaser <em>(PDF)</em></span></a>`);
  if (report) buttons.push(`<a class="bx-btn ${hasTeaser ? 'bx-btn-ghost' : 'bx-btn-dark'} rd-cta-btn" href="${esc(report.href)}" download data-offer="report">${ICONS.download}<span>Full report <em>(PDF)</em></span></a>`);
  const section = block.closest('.section');
  if (!buttons.length && !hasPreview) {
    section?.remove();
    return;
  }
  const alt = preview ? cellText(one(rows, 'preview').cells[0]) : '';
  const previewHTML = hasPreview
    ? `<button type="button" class="bx-teaser-preview" data-lightbox="${esc(preview.href)}"${hasTeaser ? ` data-download="${esc(teaser.href)}"` : ''} aria-label="Enlarge the executive teaser"><img src="${esc(preview.href)}" alt="${esc(alt)}" loading="lazy"><span class="bx-teaser-cap">${ICONS.expand}Click to enlarge</span></button>`
    : '';
  const title = value(rows, 'title').replace(/<em>(.*)<\/em>/, '<span class="bx-red">$1</span>');

  block.classList.add('bx-card', 'bx-teaser-card');
  if (!hasPreview) block.classList.add('is-no-preview');
  block.innerHTML = `<div class="bx-teaser-copy"><p class="bx-eyebrow">${esc(text(rows, 'eyebrow'))}</p><h2 class="bx-title">${title}</h2><p class="bx-intro">${value(rows, 'intro')}</p><div class="bx-teaser-actions">${buttons.join('')}</div></div>${previewHTML}`;
  if (hasPreview) lightbox(preview.href);
  await styles;
  registerTeaser(section);
}
