const API_PATH = '/api/report-requests';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function detailsRow(label, value, href) {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const description = document.createElement('dd');
  term.textContent = label;
  if (typeof href === 'string' && /^https:\/\/[^/?#\\\s]+/i.test(href)) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = value;
    description.append(link);
  } else {
    description.textContent = value || '—';
  }
  row.append(term, description);
  return row;
}

function requestRow(request, admin) {
  const row = document.createElement('article');
  row.className = 'rrl-row';
  const top = document.createElement('div');
  top.className = 'rrl-contact';
  const submitted = document.createElement('time');
  if (admin) {
    const name = document.createElement('h3');
    const email = document.createElement('p');
    name.textContent = request.full_name;
    email.textContent = request.email;
    top.append(name, email);
  }
  submitted.dateTime = request.submitted_at;
  submitted.textContent = formatDate(request.submitted_at);
  top.append(submitted);

  const details = document.createElement('dl');
  details.append(
    detailsRow('Company', request.company),
    detailsRow('Website', request.website),
    detailsRow('Request source', request.request_source),
  );
  if (request.campaign_name) {
    details.append(detailsRow('Brand Experiences Intelligence campaign', request.campaign_name, request.campaign_link));
  }
  if (request.job_title) details.append(detailsRow('Role', request.job_title));
  if (request.primary_market) details.append(detailsRow('Market', request.primary_market));
  row.append(top, details);
  return row;
}

function setMessage(root, className, message, retry) {
  root.replaceChildren();
  const state = document.createElement('section');
  state.className = `rrl-state ${className}`;
  const text = document.createElement('p');
  text.textContent = message;
  state.append(text);
  if (retry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Try again';
    button.addEventListener('click', retry);
    state.append(button);
  }
  root.append(state);
}

function buildUrl(query, campaign, cursor) {
  const url = new URL(API_PATH, window.location.origin);
  if (query) url.searchParams.set('q', query);
  if (campaign) url.searchParams.set('campaign', campaign);
  if (cursor) url.searchParams.set('cursor', cursor);
  return `${url.pathname}${url.search}`;
}

export default function init(el) {
  el.classList.add('dashboard-page');
  const shell = document.createElement('section');
  shell.className = 'rrl-shell dashboard-shell';
  shell.innerHTML = `
    <a class="rrl-back" href="/adobe/dashboard">← Back to dashboard</a>
    <div class="dashboard-heading">
      <div>
        <h1>Report requests</h1>
        <p class="dashboard-intro">Review customer requests, request a report, then share it from the dashboard.</p>
      </div>
      <nav class="rrl-request-actions dashboard-request-more" aria-label="Request reports in Brand Experiences Intelligence">
        <span>Generate reports in Brand Experiences Intelligence</span>
        <div>
          <a href="https://digital-insights.corp.adobe.com/request-report">Request one report</a>
          <a class="rrl-bulk" href="https://digital-insights.corp.adobe.com/insights-campaigns">Request in bulk</a>
        </div>
      </nav>
    </div>
    <a class="dashboard-jump" href="#rrl-guidance">How to send reports to customers</a>
    <div class="rrl-layout">
      <section class="rrl-list" aria-labelledby="rrl-list-title">
        <h2 id="rrl-list-title">Customer requests</h2>
        <div class="rrl-controls">
          <label><span>Search report requests</span><input type="search" placeholder="Company, website, or source"></label>
          <label><span>Filter by campaign name</span><input class="rrl-campaign" type="search" placeholder="All campaigns"></label>
          <a class="rrl-export" href="/api/report-requests.xlsx">Export Excel</a>
        </div>
        <p>Upload the exported Excel (.xlsx) file directly when adding a campaign batch in Brand Experiences Intelligence. No conversion is needed.</p>
        <p class="rrl-privacy">Customer names and emails are visible to admins only and are excluded from your Excel export.</p>
      </section>
      <aside id="rrl-guidance" class="dashboard-resources" aria-labelledby="rrl-guidance-title" tabindex="-1">
        <h2 id="rrl-guidance-title">Resources &amp; guidance</h2>
        <section class="dashboard-resource-card">
          <h3>Send a report to a customer</h3>
          <ol class="rrl-steps">
            <li>Request one report or a bulk campaign in Brand Experiences Intelligence using the buttons above.</li>
            <li>Once the report is available in the dashboard, find the company and choose <strong>Share</strong>. Select the report format if prompted.</li>
            <li>Enter the customer's email and choose <strong>Send link</strong>, or use <strong>Copy link</strong> to share it yourself.</li>
          </ol>
          <p class="dashboard-resource-copy">Magic links work for three months, with no customer sign-in. This list does not generate or send reports.</p>
          <div class="dashboard-resource-actions">
            <a href="/adobe/dashboard?tab=insights">Find and share a report</a>
          </div>
        </section>
        <section class="dashboard-resource-card">
          <h3>Collect a customer request</h3>
          <p class="dashboard-resource-copy">Customers can use the public form without signing in. Their requests appear here for Adobe staff to follow up.</p>
          <div class="dashboard-resource-actions">
            <a href="/request-report">Open public request form</a>
          </div>
        </section>
      </aside>
    </div>
  `;

  const results = document.createElement('div');
  results.className = 'rrl-results';
  results.setAttribute('aria-live', 'polite');
  shell.querySelector('.rrl-list').append(results);
  el.replaceChildren(shell);

  const search = shell.querySelector('input');
  const campaignFilter = shell.querySelector('.rrl-campaign');
  const exportLink = shell.querySelector('.rrl-export');
  let cursor = null;
  let query = '';
  let campaign = '';
  let loadId = 0;

  const updateExport = () => {
    const url = new URL('/api/report-requests.xlsx', window.location.origin);
    if (query) url.searchParams.set('q', query);
    if (campaign) url.searchParams.set('campaign', campaign);
    exportLink.href = `${url.pathname}${url.search}`;
  };

  const load = async (append = false) => {
    loadId += 1;
    const currentLoad = loadId;
    if (!append) setMessage(results, 'is-loading', 'Loading report requests...');
    try {
      const response = await fetch(buildUrl(query, campaign, append ? cursor : null), {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (currentLoad !== loadId) return;
      if (response.status === 401) {
        setMessage(results, 'is-error', 'Sign in with Adobe ID to view report requests.', () => {
          window.location.assign(`/auth/portal?redirect=${encodeURIComponent(window.location.pathname)}`);
        });
        return;
      }
      if (response.status === 403) {
        setMessage(results, 'is-error', 'This area is available to Adobe employees signed in with Adobe ID.');
        return;
      }
      if (!response.ok) throw new Error('Requests could not be loaded.');
      const body = await response.json();
      if (currentLoad !== loadId) return;
      const admin = body.isAdmin === true;
      search.placeholder = admin ? 'Name, email, company, website, or source' : 'Company, website, or source';
      shell.querySelector('.rrl-privacy').hidden = admin;
      cursor = body.nextCursor;
      const rows = append ? [...results.querySelectorAll('.rrl-row')] : [];
      if (!body.requests.length && !rows.length) {
        if (campaign) {
          setMessage(results, 'is-empty', 'No report requests match the current filters.');
        } else {
          setMessage(results, 'is-empty', query
            ? `No report requests match “${query}”.`
            : 'No report requests yet. New customer requests will appear here.');
        }
        return;
      }

      if (!append) results.replaceChildren();
      results.querySelector('.rrl-more')?.remove();
      body.requests.forEach((request) => results.append(requestRow(request, admin)));
      if (cursor) {
        const more = document.createElement('button');
        more.className = 'rrl-more';
        more.type = 'button';
        more.textContent = 'Load more requests';
        more.addEventListener('click', () => load(true));
        results.append(more);
      }
    } catch {
      if (currentLoad !== loadId) return;
      setMessage(results, 'is-error', 'We could not load report requests. Please try again.', () => load());
    }
  };

  let searchTimeout;
  const filterRequests = () => {
    window.clearTimeout(searchTimeout);
    searchTimeout = window.setTimeout(() => {
      query = search.value.trim();
      campaign = campaignFilter.value.trim();
      cursor = null;
      updateExport();
      load();
    }, 250);
  };
  search.addEventListener('input', filterRequests);
  campaignFilter.addEventListener('input', filterRequests);

  load();
}
