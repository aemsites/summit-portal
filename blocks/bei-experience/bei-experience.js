/**
 * Brand Experiences Intelligence (BEI) experience block.
 *
 * Renders a self-contained report experience (markup + styles) that is authored
 * as text in a code cell, inside a shadow root so its styles cannot leak into the
 * portal chrome (and vice versa). Executable content is stripped; the block
 * provides the few interactions the experience needs:
 *   - tabs: `.bx-tab[aria-controls]` toggles its panel; `data-aud` matches the URL
 *     hash; `data-goal` highlights `.bx-goal-mini .bx-g[data-goal]` with `.is-on`
 *   - lightbox: `[data-lightbox]` opens `.bx-lightbox` with that image;
 *     an optional `data-download` sets `.bx-lightbox-download`'s href
 *
 * Authored content model: one row, one cell, containing a code block whose text
 * is the HTML of the experience (including its <style> elements).
 */

const BLOCKED_ELEMENTS = 'script, iframe, frame, object, embed, base, meta, link, form, noscript';
const URL_ATTRS = /^(href|src|xlink:href|action|formaction|poster|srcset)$/i;
const UNSAFE_URL = /^\s*(javascript|vbscript|data:text\/html)/i;

function sanitize(fragment) {
  fragment.querySelectorAll(BLOCKED_ELEMENTS).forEach((node) => node.remove());
  fragment.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach(({ name, value }) => {
      if (/^on/i.test(name) || (URL_ATTRS.test(name) && UNSAFE_URL.test(value))) {
        el.removeAttribute(name);
      }
    });
  });
  return fragment;
}

function wireTabs(root) {
  const tabs = [...root.querySelectorAll('.bx-tab')];
  if (!tabs.length) return;
  const minis = [...root.querySelectorAll('.bx-goal-mini .bx-g')];

  const select = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = root.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    minis.forEach((m) => m.classList.toggle('is-on', m.dataset.goal === tab.dataset.goal));
    if (focus) tab.focus();
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      let step = 0;
      if (e.key === 'ArrowRight') step = 1;
      if (e.key === 'ArrowLeft') step = -1;
      if (!step) return;
      e.preventDefault();
      select(tabs[(i + step + tabs.length) % tabs.length], true);
    });
  });

  const hash = window.location.hash.replace('#', '');
  select(tabs.find((t) => t.dataset.aud === hash) || tabs[0]);
}

function wireLightbox(root) {
  const box = root.querySelector('.bx-lightbox');
  if (!box) return;
  const img = box.querySelector('img');
  const download = box.querySelector('.bx-lightbox-download');
  const closeBtn = box.querySelector('.bx-lightbox-close');
  let opener = null;

  const close = () => {
    box.hidden = true;
    document.body.classList.remove('bei-locked');
    opener?.focus();
  };

  root.querySelectorAll('[data-lightbox]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      opener = trigger;
      if (img) img.src = trigger.dataset.lightbox;
      if (download) {
        download.hidden = !trigger.dataset.download;
        if (trigger.dataset.download) download.href = trigger.dataset.download;
      }
      box.hidden = false;
      document.body.classList.add('bei-locked');
      closeBtn?.focus();
    });
  });

  box.addEventListener('click', (e) => {
    if (e.target === img || e.target.closest('.bx-lightbox-download')) return;
    close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box.hidden) close();
  });
}

export default function init(el) {
  const code = el.querySelector('pre code, code, pre');
  const source = code?.textContent?.trim();
  el.textContent = '';
  if (!source) return;

  const template = document.createElement('template');
  template.innerHTML = source;

  const shadow = el.attachShadow({ mode: 'open' });
  shadow.append(sanitize(template.content));

  wireTabs(shadow);
  wireLightbox(shadow);
}
