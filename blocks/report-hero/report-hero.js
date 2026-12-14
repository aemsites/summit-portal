/** Generic report labels that the generated date replaces; stored reports keep the old name. */
const REPORT_LABELS = [
  'Digital Opportunity Report',
  'Adobe Brand Experiences Intelligence Report',
  'Brand Experiences Intelligence (BEI) Report',
  'Brand Experiences Intelligence Report',
];

/** The Worker supplies this only for report documents with a real Last-Modified date. */
function reportGeneratedDate() {
  const value = Date.parse(document.querySelector('meta[name="report-last-updated"]')?.content || '');
  if (!Number.isFinite(value)) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function typeText(el) {
  const full = el.textContent;
  el.textContent = '';
  el.classList.add('rh-typing');
  let i = 0;
  function tick() {
    if (i < full.length) {
      el.textContent += full[i];
      i += 1;
      const delay = 70 + Math.random() * 120;
      setTimeout(tick, delay);
    } else {
      el.classList.remove('rh-typing');
    }
  }
  tick();
}

export function buildInsightHero(block, rows) {
  const row = rows[0];
  if (!row) return;

  const [textCell, imgCell] = [...row.children];

  const textCol = document.createElement('div');
  textCol.className = 'rh-insight-text';
  const imgCol = document.createElement('div');
  imgCol.className = 'rh-insight-image';

  // Decorative SVG background image (top-right of the hero block)
  const bgImg = document.createElement('img');
  bgImg.src = '/img/icons/hero-bg.svg';
  bgImg.alt = '';
  bgImg.setAttribute('aria-hidden', 'true');
  bgImg.className = 'rh-insight-bg-svg';
  block.prepend(bgImg);

  // Measurement date. EDS strips data-* attributes (so block.dataset.date is
  // unreliable on a published page), so the authored date rides in as CONTENT:
  // a <p> like "Measured: June 2026". Pull it out (and remove the <p> so it
  // doesn't render as stray body text), then fall back to the data-date attr
  // (authoring/preview). If neither is present, no date badge is rendered —
  // better than a hardcoded wrong date.
  let measuredDate = '';
  if (textCell) {
    const dateP = [...textCell.children].find(
      (c) => c.tagName === 'P' && !c.querySelector('a') && /^\s*measured\b/i.test(c.textContent),
    );
    if (dateP) {
      measuredDate = dateP.textContent.replace(/^\s*measured\b[\s:·–-]*/i, '').trim();
      dateP.remove();
    }
  }
  measuredDate = measuredDate || block.dataset.date || '';

  // Process text cell: brand badge (generic globe + link; drop authored favicon/picture)
  const scopeParas = [];
  if (textCell) {
    [...textCell.children].forEach((child) => {
      if (child.tagName === 'P') {
        const anchor = child.querySelector('a');
        const picOrImg = child.querySelector('picture') || child.querySelector(':scope > img');
        const onlyAnchor = anchor
          && child.children.length === 1
          && child.firstElementChild === anchor;
        if (anchor && (picOrImg || onlyAnchor)) {
          if (picOrImg) {
            picOrImg.remove();
          }
          const globeIcon = document.createElement('img');
          globeIcon.className = 'rh-insight-badge-icon';
          globeIcon.src = '/img/icons/globe.svg';
          globeIcon.alt = '';
          globeIcon.setAttribute('aria-hidden', 'true');
          globeIcon.width = 16;
          globeIcon.height = 16;
          anchor.className = 'rh-insight-badge';
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';

          // Pretty-print the URL: drop protocol, www., and trailing slash
          const rawText = anchor.textContent.trim();
          let pretty = rawText;
          try {
            const u = new URL(anchor.href);
            pretty = u.hostname.replace(/^www\./, '')
              + (u.pathname === '/' ? '' : u.pathname)
              + (u.search || '');
          } catch {
            pretty = rawText.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
          }
          anchor.textContent = '';

          const urlEl = document.createElement('span');
          urlEl.className = 'rh-insight-badge-url';
          urlEl.textContent = pretty;

          const extIcon = document.createElement('span');
          extIcon.className = 'rh-insight-badge-ext';
          extIcon.setAttribute('aria-hidden', 'true');
          extIcon.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 20 20" fill="none"><path d="M11.25 3.75h5v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.25 3.75 9.375 10.625" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 11.25v4.375A1.875 1.875 0 0 1 13.125 17.5h-8.75A1.875 1.875 0 0 1 2.5 15.625v-8.75A1.875 1.875 0 0 1 4.375 5H8.75" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

          // Measurement date: from the authored "Measured: <date>" content line
          // (see measuredDate above), with data-date fallback for authoring.
          // Render the badge only when we actually have a date — no hardcoded
          // fallback, so a report without a date shows no (wrong) date.
          anchor.append(globeIcon, urlEl, extIcon);
          if (measuredDate) {
            const dateSuffix = document.createElement('span');
            dateSuffix.className = 'rh-insight-badge-date';
            dateSuffix.innerHTML = '<span class="rh-insight-badge-date-label">Measured</span>';
            dateSuffix.append(document.createTextNode(` ${measuredDate}`));
            anchor.append(dateSuffix);
          }
          anchor.setAttribute('aria-label', `Visit ${pretty} (opens in a new tab)`);

          const meta = document.createElement('div');
          meta.className = 'rh-insight-meta';
          meta.append(anchor);
          const generated = reportGeneratedDate();
          // The date replaces the generic report label under the website button.
          const scope = generated
            ? scopeParas.filter((p) => !REPORT_LABELS.includes(p.textContent.trim()))
            : scopeParas;
          if (generated) {
            const dateLine = document.createElement('p');
            dateLine.className = 'rh-insight-scope rh-insight-generated';
            dateLine.textContent = `Report generated: ${generated}`;
            scope.unshift(dateLine);
          }
          scope.forEach((p) => meta.append(p));
          scopeParas.length = 0;
          textCol.append(meta);
          return;
        }
      }
      // h1 → title (and inject lede right after). Remaining <p> → scope, deferred below badge.
      if (child.tagName === 'H1' || child.tagName === 'H2') {
        textCol.append(child);
        const lede = document.createElement('p');
        lede.className = 'rh-insight-lede';
        // Lede is overridable via data-lede on the block (e.g. the Cannes briefing
        // line); defaults to the summit "site experience / search / AI discovery" copy.
        lede.innerHTML = block.dataset.lede
          || 'Where your brand wins today in <strong>site experience</strong>, <strong>search</strong>, and <strong>AI discovery</strong>. And where the next move is.';
        textCol.append(lede);
        return;
      }
      if (child.tagName === 'P') {
        child.classList.add('rh-insight-scope');
        scopeParas.push(child);
        return;
      }
      textCol.append(child);
    });
    // Flush any scope paragraphs that appeared without a badge before them.
    scopeParas.forEach((p) => textCol.append(p));
  }

  // Image cell → image column
  if (imgCell) {
    [...imgCell.childNodes].forEach((n) => imgCol.append(n));
    imgCol.querySelectorAll('img').forEach((image) => {
      const removeScreenshot = () => {
        // eslint-disable-next-line no-console
        console.warn('Report header screenshot could not be loaded.');
        (image.closest('picture') || image).remove();
      };
      // Cached failures do not fire another error event after decoration.
      if (image.complete && image.naturalWidth === 0) removeScreenshot();
      else image.addEventListener('error', removeScreenshot, { once: true });
    });
  }

  row.replaceWith(textCol, imgCol);
}

function buildDashboardHero(block, rows) {
  const [headerRow, ...metricRows] = rows;
  const cells = [...headerRow.children];

  const header = document.createElement('div');
  header.className = 'rh-header';

  const textWrap = document.createElement('div');
  textWrap.className = 'rh-header-text';
  [...cells[0].childNodes].forEach((n) => textWrap.append(n));
  textWrap.querySelectorAll('a').forEach((a) => a.classList.add('rh-cta'));
  header.append(textWrap);

  if (cells[1]) {
    const imgWrap = document.createElement('div');
    imgWrap.className = 'rh-header-image';
    [...cells[1].childNodes].forEach((n) => imgWrap.append(n));
    header.append(imgWrap);
  }

  headerRow.replaceWith(header);

  if (metricRows.length) {
    const strip = document.createElement('div');
    strip.className = 'rh-metrics-strip';

    metricRows.forEach((row) => {
      const [valueCell, infoCell] = [...row.children];
      const card = document.createElement('div');
      card.className = 'rh-metric-card';

      const valueEl = document.createElement('div');
      valueEl.className = 'rh-metric-value';
      valueEl.textContent = valueCell?.textContent.trim() || '';

      const paras = infoCell ? [...infoCell.querySelectorAll('p')] : [];

      const labelEl = document.createElement('div');
      labelEl.className = 'rh-metric-label';
      labelEl.textContent = paras[0]?.textContent.trim() || '';

      const badgeText = paras[1]?.textContent.trim() || '';
      const badgeEl = document.createElement('span');
      badgeEl.className = 'rh-metric-badge';
      badgeEl.textContent = badgeText;
      const bl = badgeText.toLowerCase();
      // eslint-disable-next-line no-nested-ternary
      badgeEl.dataset.status = (bl.includes('poor') || bl.includes('critical')) ? 'bad'
        : (bl.includes('under') || bl.includes('warn')) ? 'warn' : 'good';

      const descEl = document.createElement('div');
      descEl.className = 'rh-metric-desc';
      descEl.textContent = paras[2]?.textContent.trim() || '';

      card.append(valueEl, labelEl, badgeEl, descEl);
      strip.append(card);
      row.remove();
    });

    block.append(strip);
  }
}

function buildTransitionHero(block, rows) {
  const [badgeRow, titleRow, subtitleRow, ...metricRows] = rows;

  if (badgeRow) badgeRow.classList.add('rh-badge');
  if (titleRow) titleRow.classList.add('rh-title');
  if (subtitleRow) subtitleRow.classList.add('rh-subtitle');

  if (metricRows.length) {
    const metricsWrap = document.createElement('div');
    metricsWrap.className = 'rh-metrics';
    metricRows.forEach((row) => {
      const cells = [...row.children];
      row.classList.add('rh-metric');
      if (cells[0]) cells[0].classList.add('rh-metric-value');
      if (cells[1]) cells[1].classList.add('rh-metric-label');
    });
    metricsWrap.append(...metricRows);
    block.append(metricsWrap);
  }
}

function buildCoverHero(block, rows) {
  const [labelRow, companyRow, titleRow, subtitleRow, elementsRow] = rows;

  if (labelRow) labelRow.classList.add('rh-label');
  if (companyRow) companyRow.classList.add('rh-company');
  if (titleRow) {
    titleRow.classList.add('rh-title');
    const accent = document.createElement('div');
    accent.className = 'rh-accent';
    titleRow.append(accent);
  }
  if (subtitleRow) subtitleRow.classList.add('rh-subtitle');
  if (elementsRow) {
    elementsRow.classList.add('rh-elements');
    const cells = [...elementsRow.children];
    cells.forEach((cell) => cell.classList.add('rh-element-card'));
  }
}

export default function decorate(block) {
  const rows = [...block.querySelectorAll(':scope > div')];

  const isInsight = block.classList.contains('insight');
  const isDashboard = block.classList.contains('dashboard');
  const isTransition = block.classList.contains('transition');

  if (isInsight) {
    buildInsightHero(block, rows);
    const heading = block.querySelector('.rh-insight-text h1, .rh-insight-text h2');
    if (heading && !document.querySelector('script[data-booth-mode]')) typeText(heading);
  } else if (isDashboard) {
    buildDashboardHero(block, rows);
  } else if (isTransition) {
    buildTransitionHero(block, rows);
  } else {
    buildCoverHero(block, rows);
  }
}
