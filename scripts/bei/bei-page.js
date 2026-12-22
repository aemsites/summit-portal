/**
 * The Brand Experiences landing page controller: lays the bei-* blocks out as Andrei's page
 * and adds its behaviours. Runs once the blocks have registered (scripts/bei/bei.js); layout
 * is idempotent.
 *
 * - contents rail with reading progress and the section in view;
 * - Present mode: the same cards as full-screen slides (Present button, ← →, Esc);
 * - the evidence drawer (one dialog, a panel per audience card);
 * - chart tooltips, Copy link, count-up on scroll, goal highlighting in the cover band;
 * - the teaser lightbox;
 * - booth adaptations when the portal's booth session is active (html.booth-report-active).
 */
import { AUDIENCES, ICONS, esc } from './bei.js';

const COVER_CLASSES = ['bx-cover', 'hv', 'hv-e', 'hv-r2', 'hv-r3', 'hv-r4', 'hv-h4', 'hv-compact', 'sl-nostats', 'cg-hero', 'ha-cover', 'he-cover', 'hf-cover'];
const REPORT_CLASSES = ['bx-card-section', 'pu-doc', 'cb-doc', 'dl-doc', 'gx-doc'];
const COUNT = '.cb-lead b, .cb-num b, .dl-rr-d b';
const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (n) => String(n).padStart(2, '0');

let wired = false;
let current = 0;

function grid(section) {
  const content = section.querySelector(':scope > .block-content') || section;
  let gridEl = content.querySelector(':scope > .pu-doc-grid');
  if (!gridEl) {
    gridEl = document.createElement('div');
    gridEl.className = 'pu-doc-grid cb-grid';
    gridEl.innerHTML = '<nav class="pu-toc cb-toc dl-toc" aria-label="Report sections"></nav><div class="pu-doc-main cb-main-col"></div>';
    content.prepend(gridEl);
  }
  return gridEl;
}

function tocHTML(cards, teaser) {
  let group = '';
  const items = [];
  cards.forEach((card, index) => {
    const aud = AUDIENCES[card.dataset.audience];
    const cardGroup = card.dataset.group || '';
    if (cardGroup !== group) {
      items.push(cardGroup
        ? `<li class="dl-toc-sep" aria-hidden="true"><span>${esc(cardGroup)}</span></li>`
        : '<li class="dl-toc-sep is-plain" aria-hidden="true"></li>');
      group = cardGroup;
    }
    const dot = aud ? '<i></i>' : '';
    items.push(`<li class="${aud ? `dl-toc-aud ${aud.css}` : ''}"><a href="#${card.id}"><span>${pad(index + 1)}</span>${dot}${esc(card.dataset.label)}</a></li>`);
  });
  if (teaser) items.push(`<li><a href="#teaser"><span>${pad(cards.length + 1)}</span>Take it with you</a></li>`);
  return `<p class="sl-k">In this report</p><ol>${items.join('')}</ol><button type="button" class="cb-present-btn" data-present>${ICONS.play}Present</button><p class="cb-toc-hint">Full-screen slides · ← → to move</p>`;
}

function chrome(main, cards) {
  let dots = main.querySelector(':scope > .cb-dots');
  if (!dots) {
    dots = document.createElement('nav');
    dots.className = 'cb-dots';
    dots.setAttribute('aria-label', 'Slides');
    main.append(dots);
    main.insertAdjacentHTML('beforeend', '<div class="cb-present-bar"><button type="button" data-prev aria-label="Previous slide">←</button><span class="cb-present-n"></span><button type="button" data-next aria-label="Next slide">→</button><button type="button" class="cb-exit" data-present-exit>Exit <kbd>Esc</kbd></button></div><div class="dl-tip" role="tooltip" hidden></div><p class="dl-toast" role="status" aria-live="polite"></p>');
  }
  dots.innerHTML = cards.map((card, index) => `<a href="#${card.id}" data-dot="${index}"><span>${esc(card.dataset.label)}</span></a>`).join('');
}

function drawer(main, cards, panels) {
  let dialog = main.querySelector(':scope > dialog.lt-drawer');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'lt-drawer';
    dialog.setAttribute('aria-label', 'The evidence');
    dialog.innerHTML = `<button type="button" class="lt-drawer-x" data-drawer-close aria-label="Close">${ICONS.close}</button><div class="lt-drawer-scroll"></div>`;
    main.append(dialog);
  }
  const scroll = dialog.querySelector('.lt-drawer-scroll');
  const ordered = cards.filter((card) => panels.has(card.id));
  ordered.forEach((card, index) => {
    const panel = panels.get(card.id);
    const next = ordered[index + 1];
    const foot = panel.querySelector('.lt-drawer-foot');
    if (foot) {
      foot.innerHTML = next ? `<button type="button" class="lt-btn" data-drawer="${next.id}">Next: ${esc(next.dataset.label)} <span aria-hidden="true">→</span></button>` : '';
    }
    if (panel.parentElement !== scroll) scroll.append(panel);
  });
}

const TEASER_NOTE = 'The one-page summary (PDF) is in your emailed report.';

/**
 * The booth bar's note promises the PDFs the emailed page offers: the teaser only on a teaser-only
 * page, nothing while the page offers no PDF.
 */
export function syncBoothNote() {
  const note = document.querySelector('#booth-return .booth-download-note');
  if (!note) return;
  note.dataset.bxText ??= note.textContent;
  const main = document.querySelector('main');
  const report = main?.querySelector('[data-offer="report"]');
  const teaser = main?.querySelector('[data-offer="teaser"]');
  note.textContent = report || !teaser ? note.dataset.bxText : TEASER_NOTE;
  note.style.display = report || teaser ? '' : 'none';
}

export function layout(state) {
  const main = document.querySelector('main');
  if (!main) return;
  syncBoothNote();
  document.body.classList.add('bx');
  main.classList.add('bx-page');

  const hero = main.querySelector('.bei-hero');
  hero?.closest('.section')?.classList.add(...COVER_CLASSES);

  const rank = (card) => {
    const index = state.order?.indexOf(card) ?? -1;
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  const cards = state.cards.filter((card) => card.isConnected).sort((a, b) => rank(a) - rank(b));
  const section = cards[0]?.closest('.section');
  if (section) {
    section.classList.add(...REPORT_CLASSES);
    section.id = 'report';
    const gridEl = grid(section);
    const column = gridEl.querySelector('.pu-doc-main');
    cards.forEach((card) => column.append(card));
    const steps = cards.find((card) => card.classList.contains('bei-steps'));
    const peer = main.querySelector('.bei-peer');
    if (peer && steps && !steps.contains(peer)) steps.append(peer);
    gridEl.querySelector('.pu-toc').innerHTML = tocHTML(cards, state.teaser);
    cards.forEach((card, index) => {
      card.dataset.slide = index;
      const count = card.querySelector('.cb-count');
      if (count) count.innerHTML = `<b>${pad(index + 1)}</b> / ${pad(cards.length)}`;
    });
    chrome(main, cards);
    drawer(main, cards, state.panels);
  }
  if (state.teaser) {
    state.teaser.classList.add('bx-card-section');
    state.teaser.id = 'teaser';
  }
  if (!wired) {
    wired = true;
    // eslint-disable-next-line no-use-before-define
    wire(main);
  }
  // eslint-disable-next-line no-use-before-define
  refresh(main);
}

/* ---------- behaviours ---------- */

function slides() {
  return [...document.querySelectorAll('.cb-doc [data-slide]')];
}

function go(index) {
  const all = slides();
  const target = all[Math.min(all.length - 1, Math.max(0, index))];
  target?.scrollIntoView({ behavior: motion() ? 'smooth' : 'auto', block: 'start' });
}

function present(on) {
  const root = document.documentElement;
  root.classList.toggle('cb-presenting', on);
  const url = new URL(window.location.href);
  if (on) url.searchParams.set('present', ''); else url.searchParams.delete('present');
  window.history.replaceState(null, '', url.toString().replace('present=', 'present'));
  requestAnimationFrame(() => go(current));
}

function setCurrent(index) {
  current = index;
  const all = slides();
  document.querySelectorAll('.cb-dots a').forEach((dot, i) => dot.classList.toggle('is-active', i === index));
  const counter = document.querySelector('.cb-present-n');
  if (counter) counter.textContent = `${pad(index + 1)} / ${pad(all.length)}`;
}

function countUp(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node && !/\d/.test(node.nodeValue)) node = walker.nextNode();
  if (!node) return;
  const match = node.nodeValue.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/s);
  if (!match) return;
  const [, pre, num, post] = match;
  const end = Number.parseFloat(num);
  const decimals = (num.split('.')[1] || '').length;
  const start = performance.now();
  const duration = 900 + Math.min(500, end * 4);
  const tick = (now) => {
    const k = Math.min(1, (now - start) / duration);
    node.nodeValue = pre + (end * (1 - (1 - k) ** 3)).toFixed(decimals) + post;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function toast(message) {
  const el = document.querySelector('.dl-toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-on');
  window.clearTimeout(el.dataset.timer);
  el.dataset.timer = window.setTimeout(() => el.classList.remove('is-on'), 1800);
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value });
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

function tipText(el) {
  const fig = el.closest('.cb-chart');
  const unit = fig?.dataset.unit || '';
  if (el.matches('.cb-rk-m')) {
    const position = Math.round((Number.parseFloat(el.style.getPropertyValue('--x')) / 100) * 9 + 1);
    return [el.textContent.trim(), `#${position} ${unit}`];
  }
  if (el.matches('.cb-split')) {
    const [a, b] = [...fig.querySelectorAll('.cb-split-l span')].map((span) => span.textContent);
    return ['Search visits', `${a} · ${b}`];
  }
  const name = el.previousElementSibling?.textContent.trim() || '';
  if (el.matches('.cb-pair-b')) {
    const names = (el.dataset.names || '').split('|');
    const values = (el.dataset.values || '').split('|');
    return [name, names.map((n, i) => (values[i] ? `${n} ${values[i]}` : '')).filter(Boolean).join(' · ')];
  }
  const val = el.nextElementSibling;
  const flag = el.closest('li')?.classList.contains('is-bad') ? ' · slower than good' : '';
  return [`${name} · ${val?.textContent.trim() || ''}`, `${unit}${flag}`];
}

function wireTips(main) {
  const tip = main.querySelector('.dl-tip');
  if (!tip) return;
  const hide = () => { tip.hidden = true; };
  const show = (el) => {
    const [title, sub] = tipText(el);
    tip.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`;
    const rect = el.getBoundingClientRect();
    tip.hidden = false;
    const half = tip.offsetWidth / 2 + 8;
    tip.style.left = `${Math.min(window.innerWidth - half, Math.max(half, rect.left + rect.width / 2))}px`;
    tip.style.top = `${rect.top}px`;
  };
  main.querySelectorAll('.cb-hb-b, .cb-pair-b, .cb-rk-m, .cb-split').forEach((el) => {
    if (el.dataset.tip || el.closest('.cb-thr-l')) return;
    el.dataset.tip = 'on';
    el.tabIndex = 0;
    el.addEventListener('mouseenter', () => show(el));
    el.addEventListener('focus', () => show(el));
    el.addEventListener('mouseleave', hide);
    el.addEventListener('blur', hide);
  });
  window.addEventListener('scroll', hide, { passive: true });
}

function wireCover(main) {
  main.querySelectorAll('.he-hero').forEach((band) => {
    if (band.dataset.wired) return;
    band.dataset.wired = 'on';
    const items = [...band.querySelectorAll('[data-hl]')];
    const on = (src) => {
      const ids = src.dataset.hl.split(' ');
      const isGoal = !!src.closest('.ha-cols');
      band.dataset.on = '1';
      items.forEach((el) => {
        const same = !!el.closest('.ha-cols') === isGoal;
        const hit = same ? el === src : el.dataset.hl.split(' ').some((g) => ids.includes(g));
        el.classList.toggle('is-on', hit);
      });
    };
    const off = () => {
      delete band.dataset.on;
      items.forEach((el) => el.classList.remove('is-on'));
    };
    items.forEach((el) => {
      el.addEventListener('mouseenter', () => on(el));
      el.addEventListener('mouseleave', off);
      el.addEventListener('focusin', () => on(el));
      el.addEventListener('focusout', off);
    });
  });
}

/** The evidence drawer; delegated, because the dialog is built after the cards have registered. */
function wireDrawer(main) {
  let opener = null;
  document.addEventListener('click', (e) => {
    const dialog = main.querySelector('dialog.lt-drawer');
    if (!dialog) return;
    if (e.target === dialog || e.target.closest('[data-drawer-close]')) {
      dialog.close();
      return;
    }
    const trigger = e.target.closest('[data-drawer]');
    if (!trigger) return;
    if (!dialog.contains(trigger)) opener = trigger;
    dialog.querySelectorAll('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== trigger.dataset.drawer;
    });
    dialog.querySelector('.lt-drawer-scroll').scrollTop = 0;
    if (!dialog.open) {
      dialog.addEventListener('close', () => opener?.focus(), { once: true });
      dialog.showModal();
    }
    dialog.querySelector('.lt-drawer-x').focus();
  });
}

function wireLightbox(main) {
  const box = main.querySelector('.bx-lightbox');
  if (!box || box.dataset.wired) return;
  box.dataset.wired = 'on';
  const img = box.querySelector('img');
  const download = box.querySelector('.bx-lightbox-download');
  let opener = null;
  const close = () => {
    box.hidden = true;
    document.body.classList.remove('bx-locked');
    opener?.focus();
  };
  main.querySelectorAll('[data-lightbox]').forEach((trigger) => trigger.addEventListener('click', () => {
    opener = trigger;
    img.src = trigger.dataset.lightbox;
    download.hidden = !trigger.dataset.download;
    if (trigger.dataset.download) download.href = trigger.dataset.download;
    box.hidden = false;
    document.body.classList.add('bx-locked');
    box.querySelector('.bx-lightbox-close').focus();
  }));
  box.addEventListener('click', (e) => {
    if (e.target === box || e.target.closest('.bx-lightbox-close')) close();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });
}

/** Booth: the portal's booth session (scripts/booth-report.js) owns its controls. */
function wireBooth() {
  const root = document.documentElement;
  const sync = () => {
    document.body.classList.toggle('sl-booth', root.classList.contains('booth-report-active'));
    syncBoothNote();
  };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(syncBoothNote).observe(document.body, { childList: true });
  sync();
}

/* ---------- page-one labels ---------- */

const RANK_GAP = 8; // px between two labels in a row, as in the report PDF
const RANK_MARGIN = 12; // px a label may reach past either end of the track, inside the card

/**
 * Keeps the labels on a page-one track apart: each sits centred over its marker, or starts or ends
 * at it (CSS .is-start / .is-end), and moves up a row (.is-up) when none of these fits (TD at #6
 * and Scotiabank at #7, 22 Dec 2026). Reads the track's width and each label's own width, not the
 * markers' current positions, which animate in.
 */
export function placeRankLabels(track) {
  const width = track.clientWidth;
  if (!width) return;
  const ends = [-Infinity, -Infinity];
  let up = false;
  const at = (mark) => (Number.parseFloat(mark.style.getPropertyValue('--x')) / 100) * width || 0;
  [...track.querySelectorAll('.cb-rk-m')]
    .map((mark) => ({ mark, x: at(mark) }))
    .sort((a, b) => a.x - b.x)
    .forEach(({ mark, x }) => {
      const label = mark.querySelector('em');
      const size = label?.offsetWidth || 0;
      // A start or end label reaches 4 px past the marker's edge (CSS .is-start / .is-end).
      const reach = mark.offsetWidth / 2 + 4;
      const spans = [['', x - size / 2, x + size / 2], ['is-start', x - reach, x - reach + size],
        ['is-end', x + reach - size, x + reach]];
      const fits = (row, [, left, right]) => left >= ends[row] + RANK_GAP
        && left >= -RANK_MARGIN && right <= width + RANK_MARGIN;
      let placed = null;
      [0, 1].some((row) => {
        const fit = spans.find((span) => fits(row, span));
        if (fit) placed = [row, ...fit];
        return Boolean(fit);
      });
      const [row, cls, , right] = placed || [1, ...spans[0]];
      mark.classList.remove('is-start', 'is-end', 'is-up');
      if (cls) mark.classList.add(cls);
      mark.classList.toggle('is-up', row === 1);
      up ||= row === 1;
      ends[row] = right;
    });
  track.closest('.cb-rk')?.classList.toggle('has-up', up);
}

/** Places every track's labels now and again whenever a track or a label changes size. */
function fitRankLabels(main) {
  const tracks = [...main.querySelectorAll('.cb-rk-t')];
  const observer = new ResizeObserver((entries) => {
    new Set(entries.map((entry) => entry.target.closest('.cb-rk-t'))).forEach((track) => {
      if (track) placeRankLabels(track);
    });
  });
  tracks.forEach((track) => {
    observer.observe(track);
    track.querySelectorAll('em').forEach((label) => observer.observe(label));
  });
  return observer;
}

function balanceGoalTitles() {
  document.querySelectorAll('.ha-cols').forEach((row) => {
    const titles = [...row.querySelectorAll('.ha-t')];
    titles.forEach((t) => { t.style.maxWidth = ''; });
    const lines = (t) => {
      const range = document.createRange();
      range.selectNodeContents(t);
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      return { lines: tops.size, width: range.getBoundingClientRect().width };
    };
    const byTop = new Map();
    titles.forEach((t) => {
      const key = Math.round(t.getBoundingClientRect().top);
      byTop.set(key, [...(byTop.get(key) || []), t]);
    });
    byTop.forEach((group) => {
      if (group.length < 2) return;
      const measures = group.map(lines);
      if (!measures.some((m) => m.lines > 1)) return;
      group.forEach((t, i) => {
        if (measures[i].lines === 1) t.style.maxWidth = `${Math.ceil(measures[i].width * 0.62)}px`;
      });
    });
  });
}

function wire(main) {
  const root = document.documentElement;

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-present]')) {
      current = 0;
      present(true);
    } else if (e.target.closest('[data-present-exit]')) present(false);
    else if (e.target.closest('[data-prev]')) go(current - 1);
    else if (e.target.closest('[data-next]')) go(current + 1);
    const copy = e.target.closest('.dl-copy');
    if (copy) {
      await copyText(`${window.location.origin}${window.location.pathname}#${copy.dataset.copy}`);
      const label = copy.querySelector('span');
      copy.classList.add('is-done');
      label.textContent = 'Copied';
      toast('Link copied. Paste it anywhere to open this section.');
      window.setTimeout(() => {
        copy.classList.remove('is-done');
        label.textContent = 'Copy link';
      }, 1800);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!root.classList.contains('cb-presenting')) return;
    if (e.target.closest('input, textarea, dialog, [role="dialog"]') || e.altKey || e.metaKey || e.ctrlKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      present(false);
      return;
    }
    const dir = {
      ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, j: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, k: -1,
    }[e.key];
    if (!dir) return;
    e.preventDefault();
    go(current + dir);
  });

  const rail = main.querySelector('.pu-toc ol');
  const doc = main.querySelector('.dl-doc');
  if (doc) {
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = doc.getBoundingClientRect();
      const read = (window.innerHeight * 0.5 - rect.top) / rect.height;
      const progress = Math.min(1, Math.max(0, read));
      main.querySelector('.pu-toc ol')?.style.setProperty('--p', progress.toFixed(3));
    };
    window.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    if (rail) update();
  }

  wireDrawer(main);
  wireBooth();
  if (new URLSearchParams(window.location.search).has('present')) present(true);
  window.addEventListener('beforeprint', () => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  let resize = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resize);
    resize = requestAnimationFrame(balanceGoalTitles);
  });
  document.fonts?.ready.then(balanceGoalTitles);
}

let observers = [];

function refresh(main) {
  observers.forEach((observer) => observer.disconnect());
  observers = [];
  const all = slides();
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      setCurrent(all.indexOf(entry.target));
      main.querySelectorAll('.pu-toc a').forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${entry.target.id}`));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  all.forEach((slide) => spy.observe(slide));
  // Above the first card nothing is in view: the rail shows no section.
  const top = () => {
    if (all[0] && all[0].getBoundingClientRect().top > window.innerHeight * 0.5) {
      main.querySelectorAll('.pu-toc a.is-active').forEach((a) => a.classList.remove('is-active'));
    }
  };
  window.addEventListener('scroll', top, { passive: true });
  const teaser = document.getElementById('teaser');
  if (teaser) spy.observe(teaser);
  observers.push(spy);
  setCurrent(current);

  const cardsEls = [...main.querySelectorAll('.cb-card')];
  if (motion()) {
    document.documentElement.classList.add('dl-motion');
    const reveal = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || entry.target.classList.contains('is-in')) return;
        entry.target.classList.add('is-in');
        entry.target.querySelectorAll(COUNT).forEach(countUp);
        reveal.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    cardsEls.filter((card) => !card.classList.contains('is-in')).forEach((card) => reveal.observe(card));
    observers.push(reveal);
  } else {
    cardsEls.forEach((card) => card.classList.add('is-in'));
  }
  window.addEventListener('beforeprint', () => cardsEls.forEach((card) => card.classList.add('is-in')), { once: true });

  wireTips(main);
  wireCover(main);
  wireLightbox(main);
  observers.push(fitRankLabels(main));
  balanceGoalTitles();
}
