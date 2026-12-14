# Summit Portal — Personalized Performance Reports

## Overview

**Brand Experiences Intelligence Report rename (December 8, revised December 14; not deployed, ships with the Hub report rename):**
The customer-facing full report is now the **Brand Experiences Intelligence
Report** (no "Adobe" prefix, and no "(BEI)": José, 14 Dec, the acronym is not
part of the name; BEI stays only in identifiers). **Digital
Insights stays** the overall brand and hub name (Digital Insights Hub, DIH), so
staff-facing labels such as `DIH: <CampaignId>`, **DIH campaign** and **Request
in Digital Insights Hub** are unchanged. The December 14 revision follows the
direction from Nicole Glauser and Paolo Mottadelli, confirmed by José. Decision
record and inventory: `docs/brand/2026-12-08-*` in
`Adobe-AEM-Foundation/digital-insights-hub`.

- **Static strings** in the booth, dashboard, report-download, report-request
  form and customer picker use the report name. The booth home line is
  **Open your personalized Brand Experiences Intelligence Report.** and
  the activation heading is **Amplify your brand experiences**. The Cannes
  "Let's talk" mailto subject is the report name.
- **Display-time renaming of old reports** (`workers/.../src/bei-rename.js`):
  `proxyToOrigin` rewrites proxied `text/html` (Cloudflare `HTMLRewriter`: text
  nodes outside `script`/`style`/`textarea`, plus `title`, `alt`, `aria-label`
  and `meta content`) and string values of proxied JSON. Ordered mapping, first
  match wins, Title Case and UPPER CASE only: Adobe Brand Visibility
  Report/Assessment, Brand Visibility Report/Assessment, Adobe Digital
  Opportunity Report and Digital Opportunity Report → Brand Experiences
  Intelligence Report(s); a preceding "an" before a dropped "Adobe" becomes
  "a". Never rewritten: Digital Insights in any form (Hub, team, Report, Adobe
  Digital Insights research organization), Adobe Brand Visibility (product),
  Brand Visibility alone, the new name itself, URLs, `href`/`src`, classes,
  `data-*`, JSON keys, URL-like values.
- **report-hero** replaces any of Digital Opportunity Report, Adobe Brand
  Experiences Intelligence Report (pages generated between the two decisions)
  Brand Experiences Intelligence (BEI) Report (interim) and Brand Experiences
  Intelligence Report with the report date.
- **Stored PDFs** are never rewritten. `{site}-digital-opportunity-v2-report.pdf`
  is served with `Content-Disposition: inline; filename="{site}-brand-experiences-intelligence-report.pdf"`.
  Summit 2026 (`-adobe-summit-2026-report.pdf`), `extensive` and ASO PDFs keep
  their names.
- **Switch:** `BEI_RENAME_LEGACY_NAMES = "true"` in both `wrangler.toml` var
  blocks. Set it to anything else and redeploy to switch off; stored content was
  never changed, so that is the full rollback.
- **Out of git:** DA pages (sign-in, booth pages, dashboard, example reports)
  and the private KV staff guide (`booth-guide:current`) still need their text
  edited; the domain, mailbox and Semrush lockup/logo are deferred. Historical
  design docs and dated entries below keep the old names. The mapping stays
  English only by José's decision: the 36 `/pt-br/` reports ("Relatório de
  Oportunidades Digitais") are left unchanged. The DA portal name "Adobe Digital
  Opportunities Portal" waits for José's new customer-facing portal name.
- **Download card:** the longer name made the `report-download` button too wide
  for phones, so it now wraps (`white-space: nowrap` removed); desktop is unchanged.

**Direct Excel company-list export (December 2; deployment pending):**
Report requests now offer **Export Excel** at `/api/report-requests.xlsx`.
The real `.xlsx` workbook has a first sheet named `Companies`, ready to upload
directly when adding a campaign batch in Digital Insights Hub, without manual
conversion. The columns, newest-first order, 1,000-request limit, text/campaign
filters and admin-only contact fields are unchanged. All workbook cells are
explicit text, so customer values are not interpreted as formulas. The Worker
uses `write-excel-file/universal`; ExcelJS is a test-only dependency matching
the Hub uploader's reader. The old CSV endpoint remains for existing callers;
Booth activity exports are unchanged. Deploy the Worker before publishing the
updated frontend. No production deployment is included.

Verification: 81 focused Worker tests, 22 private-route boundary checks and
21 browser tests pass, including actual ExcelJS workbook reads, both privacy
roles, literal formula-like text, filtered ordering, empty results and the
1,000-row cap. Playwright checked the synthetic `/content/index` on isolated
port 3017 on desktop and at 390px, including combined filters and the updated
download guidance. Port 3000 remains owned by another service. Changed
JavaScript passes lint; repository-wide lint retains 1,643 pre-existing JS
findings and 51 CSS errors. The broader booth-history run has one unrelated
existing guide-login redirect expectation failure. There is no top-level
`build` script; the Worker dry-run bundle succeeds without deploying.

**Campaign-name filter for report requests (November 26; deployment pending):**
`/adobe/report-requests` has a separate **Filter by campaign name** search field.
It matches part of a trusted DIH campaign name, ignoring case, and combines with
the existing customer-request search. Clearing it restores all campaigns,
including requests without a mapping. The optional `campaign` parameter is
shared by `/api/report-requests` and `/api/report-requests.csv`; filtering happens
before pagination or export limits, with literal `%`, `_` and backslash matching.
Load more and CSV export preserve both filters, and outdated responses cannot
replace results from a newer filter. Existing admin-only contact visibility and
private-search restrictions remain unchanged. No migration is needed. Deploy
the Worker before publishing the frontend; a frontend-only publication cannot
filter production requests. No production deployment is included.

Verification: 97 focused Worker checks and 21 browser checks pass. Real SQLite
checks cover combined search, cursor pagination, CSV alignment, literal
wildcards and both privacy roles. Playwright exercised the synthetic dashboard
at `/content/index` on isolated port 3017 at 390px and 1280px in both roles,
including filtering, clearing and empty results, without horizontal overflow.
Port 3000 belongs to another local service; no live customer data was used.
Changed JavaScript and CSS pass lint. Repository-wide JavaScript lint retains
1,643 pre-existing findings, and full CSS lint retains 51 unrelated errors,
with no findings in the changed files. There is no
top-level `build` script; the actual Worker dry-run bundle succeeds without
deploying.

**Customer data privacy (November 20; branch only, deployment required):**
customer names and emails in report requests and identified Booth history are
restricted server-side to Adobe OAuth sessions for `josec@adobe.com`,
`nglauser@adobe.com`, `ebill@adobe.com`, and `constantinp@adobe.com`.
The shared `isDataAdmin` check requires an exact, case-insensitive email match;
event credentials and link-based sessions never gain admin access.
`/auth/me` and the report-request list return a server-derived `isAdmin` flag.
Other authorized Adobe OAuth users retain company/request details and CSV export,
but JSON omits `full_name`/`email` and CSV omits customer-name/email columns
(including the empty Representative Email column). Their search matches only
company, website and source, not the combined identity-bearing search index.
Admin CSV retains the existing Hub columns and appends **Customer Name**.
Both `/api/booth-activity` and `.csv`, including HEAD, reject non-admins before
querying D1. The dashboard utility remains visible; its controls start disabled,
are enabled only after a successful admin check, and stay disabled for ordinary
users with **Please request this data from someone on the Digital Insights team.**
The dashboard's visible **Booth usage export (CSV)** entry mirrors that disabled
state and displays the same guidance directly beneath it. If access expires
while its panel is open, closing the panel returns keyboard focus to an enabled
staff-guide link instead of the now-disabled export entry.
The report list removes contact elements for ordinary users and explains that
their CSV excludes names/emails. Jose approved the synthetic browser mock.
Deploy the Worker protections before publishing the matching frontend. Pushing
this branch does not deploy the Worker or secure the live endpoints. No migration,
PR, merge or production deployment is included.

Verification: 88 focused Worker checks for intake, attribution, Stage isolation
and Booth exports pass, plus 11 routing/identity checks and 52 browser checks.
Real SQLite queries verify contact omission, private-search isolation, CSV
column alignment and cursor pagination across 52 synthetic records. Actual
components were checked at `/content/index` on an isolated local server at
390px and 1280px in both roles, including the dashboard entry and admin panel.
Port 3000 serves an unrelated process, so the preview used port 3017; no live
customer data was requested. The shared Playwright MCP profile was busy, so
the side browser's evaluate checks and existing Chromium test runner were used.
Full lint retains its 1,642 baseline findings, with no added JavaScript findings;
all three changed stylesheets pass. The repository has no `build` script, but
the real Wrangler `--dry-run --env summit` bundle succeeds without deploying.
The broader routing run retains the two previously documented guide-redirect
failures; no unrelated fixes are included.

**Shared-link viewer identity and staff-session preservation (November 17, branch only):**
`/auth/me` exposes email/name only for verified interactive (`oauth`/`staff`)
sessions. Link-based and legacy unverified sessions retain their signed
authorization subject and exact email/domain grants internally, but return
null identity fields. The header labels them **Viewing via shared link**,
**Viewing via email link**, or **Viewing via link**, with **Open portal** and
**Leave shared view** actions instead of claiming the link recipient is the
viewer. New copied links, explicit-recipient delivery, already-issued links,
session lifetimes and CUG entries/grant matching are unchanged.
Opening a token-bearing link with a current verified Adobe/Semrush staff
portal session strips the token and continues with that same session, without
setting cookies or adding customer grants. Normal CUG checks still apply
after the redirect; a staff login without access remains denied. Expired or
unverified staff sessions do not qualify. Booth boundaries remain separate.
This fixes DIH's existing Preview portal/customer-share URL without a DIH
contract change or inventing a portal login for a signed-out DIH user.
Both the header code and authentication Worker require publication for the
complete change (header first avoids a blank label with an older header).
No PR, merge or deployment is included in this branch.

Verification: 346 focused Worker checks pass, covering the real mint/redeem/CUG
flow, explicit-recipient exact-email delivery, legacy domain-only links,
verified staff preservation, expired/unverified sessions and booth/auth
boundaries. All 13 focused browser checks pass. The complete Worker suite has
631 passing tests, one existing skip and the same three pre-existing
guide-login redirect failures documented below. Repository lint retains its
1,642 baseline findings (1,381 errors, 261 warnings), with no new findings in
changed JavaScript. There is no top-level `build` script; the actual Wrangler
`--dry-run --env summit` bundle succeeds without deployment. A synthetic
Playwright check of the real header at `/content/index` confirms the shared
view label and menu at 1280px and 390px, without horizontal page overflow.
Port 3017 was used because an unrelated Docker service occupies port 3000;
this checkout has no authored `/content/index` file, so the existing local
fixture server supplied the page. No production sign-in or customer data
was used.

**Session durations (October 21, user-approved; deployment pending):**
internal Adobe/Semrush dashboard logins and freshly authenticated touchscreen
staff logins now last **five days from sign-in**, with matching signed-token
expiry and authentication cookie lifetimes. Entering the booth from an existing
interactive portal login still inherits that login's remaining time.
Visitor reports, industry demos, picker, Finish and idle Entry now share a
**one-day inactivity window** in the Worker and browser. Real visitor input can
renew a live visit after server confirmation; passive reads never renew it.
Manual clear still immediately revokes attendee access without signing staff
out, and expired/reset visits cannot be revived. Shared screens may retain
visitor details for up to 24 idle hours, so operators must clear between visitors.
Customer portal sessions remain four hours; email/share-link validity is unchanged.
The local simulator's cookie and deadline match the new one-day policy.
Deployment of the Worker and its bundled browser helper is required; existing
staff sessions keep their original expiry and need a fresh sign-in for five days.
Existing report tabs/visitor contexts should be cleared and reloaded after rollout.
No production deployment has been performed for this change.

**Verification (October 21):** all 393 browser unit tests pass with a single
browser; 119 focused Worker session/visitor tests and five local fixture-server
tests pass. The default four-browser suite also passed once, but later concurrent
runs hit the 120-second runner deadline in `test/scripts/booth-report.test.js`.
That file's 90 tests pass in isolation and the complete serial suite passes;
no concurrency workaround or runner configuration change is shipped.
The full Worker
suite has 521 passing tests, one existing skip and three existing guide-redirect
failures, also observed before the runtime changes:
`booth-history.test.js`'s **keeps normal report and guide authentication independent
of an active booth visit**, and `index.test.js`'s **keeps the guide destination after
closed booth tab** / **keeps the guide destination after another tab with a booth
login**. They expect `/auth/portal?redirect=...`, while the guide now sends
`/login?staff&redirect=...`; no guide authorization change is included here.
Full-project lint retains 1,642 existing findings (1,381 errors, 261 warnings);
comparison against the original files found no additional findings in changed
JavaScript. There is no top-level `build` script. The actual Worker/bundled-assets
Wrangler dry-run build succeeds without deployment. Local Playwright verification
at `/content/index` confirms report access survives the former fifteen-minute
limit, clears at the one-day deadline, and clears immediately on the manual
Finish action. Entry remains contained at 2160 x 3840, 1440 x 1100 and 390 x 844
with no browser runtime errors. These are isolated synthetic checks, not a
production login or physical touchscreen rehearsal.

**Semrush Spotlight 2026 header screenshot audit and repair (October 12, published):**
the full campaign partition contains 771 source rows, 475 included requests
and 296 excluded rows. Actual request status identifies 473 approved reports
and two still generating. The approved reports share 469 unique landing pages;
four pages each serve two approved requests. The repository's 500-row listing
cap was avoided by querying the full campaign partition.
All 469 sources were backed up and inspected, including 441 existing images,
27 missing image files and one already-empty screenshot cell. Local decoding,
OCR and visual review identified 88 recapture candidates. Production screenshot
service and ordinary isolated-browser retries yielded 52 visually approved
replacements. These versioned images were published; 35 remaining unusable
screenshots were hidden after unsuccessful retries, and the previously empty
cell stayed empty. The other 381 screenshots, including AstraZeneca's supplied
replacement, were preserved. Access challenges, age gates and qualification
declarations were not bypassed.
A fresh independent check of every source and visible asset confirmed 433
screenshots and 36 empty cells, with source/image hashes and authenticated
publication status matching the approved plan. All 468 previously live pages
remain live. One approved report is still preview-only, with an incomplete DA
publication phase and no published portal URL; its usable screenshot and
preview-only status were preserved, not promoted.
Edits preserve every byte outside the screenshot cell. All 87 repair journals,
before/after sources, original assets, replacement images and final verification
evidence are backed up and hash-checked privately outside Git. Report text,
metrics, links, domain badges, permissions, campaign/delivery state, report
artifacts, PDFs and Worker code are unchanged.

**AI Forum NYC header screenshot audit and repair (October 12, published):**
production campaign `cvcamp_c63809d5c96742ffa170cd45` has 290 source rows,
including 239 report requests and 51 excluded rows. The DA `ai-forum-nyc`
event tab maps to `AI Forum NYC`; its membership contains exactly 239 company
labels and 239 unique landing pages. All landing pages are published.
The audit found 198 usable screenshots, 17 security challenges, eight error
pages, one blank capture, one unstyled capture and 12 missing image files:
39 confirmed problematic NYC headers. Two further captures have incomplete
hero imagery and merit recapture/review, not automatic removal.
The reported AstraZeneca page was checked separately because it is not a
NYC member; its original image contained a CloudFront 403 error.
Protected publication-status reads confirm 228 existing images and 12
missing images across the 240 inspected pages. Ordinary origin 401 responses
were not treated as screenshot defects. Production validation already marked
some captures invalid: SATCO and MissionSquare's rejected input images match
their DA header images byte-for-byte. The deployed DA screenshot-copy path
does not consult validity metadata; the report-generation filter separately
expects a top-level `screenshots` list, but campaign metadata also uses nested
capture structures.
With approval, targeted captures were retried for all 41 NYC candidates and
AstraZeneca using the production screenshot service and ordinary isolated
browsers. Nineteen visually verified NYC replacements were published; the
remaining 22 NYC headers were cleared because retries
still produced errors, blocking screens, unavailable pages or unsuitable
captures. AstraZeneca was initially cleared after unsuccessful retries, then
restored with Jose's supplied manual screenshot, preserved byte-for-byte at
2000 x 1425 under `screenshot-desktop-20261012-manual.png`.
Replacements use versioned assets; HTML edits preserve every byte
outside the screenshot cell and retain report text, metrics, links and favicon.
Current source/image hashes were checked before writes, with fresh rollback
backups and authenticated preview/live verification per page. All 42 repaired
pages and all 20 replacement assets have live status 200. Private evidence
and backups remain outside Git. These are DA landing-only repairs: report
HTML, report screenshot blobs, PDFs and Worker code are untouched. Full report
regeneration is out of scope.

**Optional header screenshot failure handling (October 12, merged):**
the insight hero previously moved authored images into its screenshot column
without handling load failures. A missing file therefore left the browser's
broken-image icon inside a styled picture frame. The hero now removes only the
failed screenshot and its picture wrapper, including already-failed cached
images and failures after decoration. Empty cells stay empty; valid and pending
lazy screenshots, headings and the domain badge remain unchanged. Regression
coverage exercises seven image states alongside the existing portrait layout
checks, and a genuine 404 reproduction was verified at touchscreen, desktop
and mobile sizes. This shared JavaScript fix was merged in PR #180
(`84b7f3c`). No Worker deployment was performed for these screenshot repairs.
Changed-file lint and all ten focused checks pass. Full-project lint retains
its existing 3058 findings (2769 errors, 289 warnings); the repository has no
`build` script, so the requested full build check cannot run. No unrelated
lint fixes or build infrastructure were added.

**Entry copy refinement (October 12, deployed):**
the Entry headline is **See where your brand appears in AI search.**
and the form introduction is **Open your personalized brand visibility report.**
The abstract AI-search pitch and repeated subtitle are removed. Existing artwork,
typography and responsive profiles remain. The follow-up below keeps the form
introduction on one native touchscreen line; controls stay visible at the three
Figma sizes, 2160 x 3840 and its half-size fallback. Landscape stays one line and mobile
wraps without horizontal overflow. Canonical report naming elsewhere, privacy,
lookup and consent are unchanged. `josec-adobe-booth-entry-copy` was merged
in PR #177 and deployed from exact main
`9a8c0cdd79389019421e114e39f65686998e9e65` on October 12 at 08:01 UTC.
Worker `420ce322-43c7-48cf-8993-8d6fdbbbd6de` receives 100% of traffic,
superseding `ed1309ca-c719-4425-a428-2ac4a1eea51b`. The exact uploaded HTML
module matches the merged source and contains both approved strings without
the abstract pitch or duplicate subtitle. Four live runtime/CSS assets match
source and touchscreen entry remains staff-gated. Existing configuration,
secrets and bindings are preserved; no migration or attendee actions were
performed. Reload the booth to use the revised Entry copy.

**Entry report-offer sizing (October 12, deployed):**
slightly reduces the active desktop portrait introduction from 102px to 94px
at 2160 x 3840, retaining Adobe Clean Display, weight, gutters and natural
wrapping. The complete sentence fits the available 1936px width on one line;
the half-size fallback uses 47px and also fits. Landscape stays at 84px and
mobile at 32px; the narrower compact portrait can still wrap normally.
No nowrap, clipping or text replacement is used. Registration/privacy/actions
follow the shorter paragraph in normal flow. Review branch:
`josec-adobe-booth-entry-heading-fit` was merged in PR #178 and deployed in
the typography rollout below.

**Entry hero typography (October 12, deployed):**
the single hero headline uses 108px instead of 100px at native resolution and
1.08 line-height instead of 0.95. It keeps its existing 840px column, position,
font family and weight. The removed subtitle's space accommodates the taller
three-line heading without moving the form or artwork. Compact portrait keeps
its 120px font with the more open leading; landscape scales the base headline
to 108px, and mobile typography is unchanged. The 94px form introduction still
fits one native touchscreen line. Review branch:
`josec-adobe-booth-hero-typography` was merged in PR #179.

**Production typography rollout, October 12 at 08:23 UTC:** deployed exact
merged main `9a042a8bf5ee2c618c336858c6058e73bc6bf45c` to `summit-portal`.
Worker `c83cfc8a-bea4-43f8-9fd4-4e588117223c` receives 100% of traffic,
superseding `420ce322-43c7-48cf-8993-8d6fdbbbd6de`. Live Entry CSS matches
source byte-for-byte, including both the 94px offer and 108px/1.08 headline.
Three live runtime modules also match; stylesheet revalidation and touchscreen
staff protection remain intact. Existing configuration/secrets/bindings are
preserved, with no migrations or attendee operations. Reload the booth for
both typography refinements.

**Booth/portal isolation (October 9, deployed):** José
approved keeping the current hostname and removing the browser-wide kiosk lock.
Booth cookies no longer redirect ordinary guide, dashboard, report, PDF or asset
requests, and they never grant ordinary portal access. Booth report/demo URLs
carry `booth=1`; selected rendering dependencies and Finish preview fetches carry
the same explicit mode. The Worker still enforces the selected report, live
visitor permissions, fifteen-minute inactivity, reset races and download
restrictions for booth requests. Only server-marked documents mount booth controls;
ordinary reports retain normal links/downloads even with an active booth visit.
Staff booth sign-in explicitly sends `action:"booth-login"`; OAuth scopes access
according to its saved destination rather than unrelated booth cookies.
Existing portal authentication remains separate and survives booth entry/exit.
Old `booth_kiosk` cookies are ignored for ordinary browsing and expired on
authenticated booth entry; no new persistent kiosk lock is issued. This supersedes the
browser-wide restrictions described in historical rollout entries below.
Shared event hardware must use a dedicated browser profile without a portal
sign-in and managed browser/OS kiosk lockdown; this is not per-tab visitor
isolation. Coordinated frontend/Worker publication completed in the renewal
rollout below. Old booth/login tabs still need reloading; no authenticated
customer mutation was performed during verification.

A personalized digital performance report delivered to Adobe Summit attendees who are AEM Sites customers. Each report presents site-specific metrics — traffic, performance scores, AI search visibility, and SEO health — in a polished, data-rich single-page format.

The current content is a **sample report for Nike**, used during development. In production, the same block system will generate unique reports for each Summit attendee's site.

**Canonical report name:** **Brand Experiences Intelligence Report** (since December 8, 2026, revised December 14;
previously Digital Opportunity Report), including booth labels, page titles and
review/export wording. **Adobe Brand Visibility** remains the product name, not
an alternative report name. The approved
**Amplify your brand experiences** marketing heading remains configurable through
the bounded `heading` parameter; `brand=adobe|semrush` is unchanged. See
[`CONTEXT.md`](CONTEXT.md) for the domain glossary.

- **Framework**: `ak.js` (Author Kit / Document Authoring)
- **Content source**: https://main--summit-portal--gabrielwalt.aem.page
- **Initial import**: Created via the [Slicc browser extension](https://github.com/ai-ecoverse/slicc)
- **Design**: Fully responsive (single 1000px breakpoint), dark mode support via `light-dark()` CSS, rich data visualizations (SVG charts, gauges, animated counters), smooth animations (typing effect, count-up numbers)

### Pages
- `/adobe/booth-guide` — **responsive Adobe employee staff guide, local review approved; PR and production rollout pending**. Uses the attached guide (4), 20 sections and all 13 original screenshots, plus José's October 9 explanation of why insufficient data can prevent a robust report (new sites, low traffic or AI-agent access restrictions), an easy customer talk track and team follow-up to assess another website. These are possible reasons, never a diagnosis inferred from the booth lookup. Desktop has a sticky section index; mobile uses compact navigation with full guide content, searchable non-sensitive text, full-size screenshots, copyable talk tracks, scrollable tables and revision-scoped local checklist booleans. Real credentials/setup email stay collapsed initially. `booth-guide.html`, `scripts/booth-guide.js` and `styles/booth-guide.css` are a Worker-bundled generic shell; private JSON and original PNGs live only in private `SESSIONS` KV after approved publication, not DA/public media/Git. The page/data/images accept verified `@adobe.com` OAuth or staff-login sessions; anonymous page visits go to `/login?staff` with the guide as the post-login destination. This guide-specific access does not broaden report-request PII authorization; link/partner sessions and kiosk restrictions remain unchanged. Responses are no-store/no-referrer with a restrictive CSP. `booth-guide-banner` is auto-added above the dashboard's report picker without moving existing notices or export controls; its button opens the guide, not kiosk mode. Word remains unchanged. Build was brought up to current main before implementation and refreshed again before the branch handoff. José approved the local review and requested the branch/compare link to create the PR himself. No production deployment or private-content upload has occurred; the post-merge rollout requires both the Worker and private KV payload, not just frontend code synchronization.

- `docs/demo-guide/amplify-brand-visibility-guide.docx` and its Markdown source — **illustrated event-staff guide with a clickable major-section index**, an interest-led five-minute route, signal definitions, Never Say, expanded objections, readiness/recovery and a short first-screen setup test. The route supports AI visibility, SEO or performance and always includes a quick performance check. Staff setup displays exact parameter-free booth/sign-in URLs and points to the setup test. AI explanations identify Semrush Enterprise AIO within Adobe Brand Visibility, recurring industry prompts and frequency/topic breadth; performance identifies Google PageSpeed Insights, Lighthouse and CrUX. Company Finish guidance includes a complete capture, swipeable previews and the emailed magic link's 30-day access/download period. Missing reports use an industry example and separately agreed team follow-up for later generation, never an in-booth report request. Twelve images retain complete charts, measurements and controls; the performance card has a labeled guide annotation using current AEM Sites naming. The restricted staff Word copy includes the original credentials, approved Unity test email and unredacted protected Finish previews; those remain outside Git. Repository Markdown/Word redact credentials, test email and protected preview content. CONFIDENTIAL and HIGHLY CONFIDENTIAL notices remain prominent. Word bookmarks support index and section links without hard-coded page references. The six-check installer flow covers touch entry, Unity / `unity.com` lookup, clean rendering/scrolling, Finish/swipes, available picker return and clearing/browser Back privacy. Detailed report-control tests, on-site email tests and PASS/HOLD/sign-off were removed; José verifies delivery separately. Issues go to José Correia and the booth lead. Hub methodology, objections and messaging are grounded in `digital-insights-hub/frontend/src/components/features/reports/how-to-use/content.ts` and `docs/messaging/adobe-brand-visibility-messaging-brief.md`; no proprietary formula is included. Authorized exact-email Unity access remains published, with prior permissions preserved and no report HTML changes or regeneration. Live checks confirmed lookup, scrolling, Finish, swipes, picker return, clearing and Back privacy; physical display/keyboard checks still require event hardware. Report requests, plugin explanations, development history and evidence/review appendices remain excluded. Editable guide artifacts are excluded from public serving through `.hlxignore`.

  **Guide screenshot refresh, October 8:** Entry, industry picker and company Finish were recaptured from the deployed final booth design at a 1440 × 1100 CSS viewport and 2× density. Entry shows the de-emphasized, right-aligned Industry demos action; the picker includes category icons and Try another email; Finish shows the updated preview montage, glow and action layout. Only those three Word images and their geometry/industry alt text were replaced in place, preserving saved guide text, credentials, navigation, notices and the nine unchanged report/reference images. Protected Finish preview content remains exclusive to the restricted staff copy; the repository review image masks it. A follow-up capture also replaces the industry-example bottom menu (`10-finish-controls.png`) with its current compact white layout, blue Change industry button and outlined Clear for next visitor button; its full-width crop preserves the example-report notice and both actions. Both Word copies retain all text and section links.

- `docs/demo-guide/manifest.json` and `docs/demo-guide/plugin/` — **Chrome staff companion**, adapted from Jason's side-panel plugin. Load the `docs/demo-guide` root for the redacted review; the separate restricted staff ZIP/folder contains the actual credentials, approved setup email and protected Finish image and remains outside Git. All 20 guide sections, 13 current screenshots and a linked major-section index are retained. Features include searchable content, copyable Say/Ask lines, full-size images, locally persisted readiness/setup checks and per-checklist reset. Sensitive access/setup tables are closed by default, and private values are excluded from search. Screen following observes only identifiers and geometry on `https://act.aem.now`, follows the active tab in the same Chrome window and pauses for manual reference browsing. It cannot watch a separate kiosk/device. Live report matching distinguishes overview/header metrics, AI score, competitive/cited-page groups, platform visibility, search and performance; background suspension reconnects automatically with bounded retries and explicit failure messages. External guide links open new staff tabs. No analytics, visitor identifiers/scores/cookies, page commands, report generation/sending, visit reset, customer-tab closure or zoom changes. The source root remains excluded from public AEM serving. Chrome integration checked all sections/images/links, narrow layout, privacy boundaries, persistence, route/scroll following and forced-worker restart; the deployed Frescopa report verified the actual report DOM mappings. Installation and field checks are in `plugin/README.md`. The existing Word guides and original supplied plugin remain unchanged.

  **Staff companion refresh, October 9 (extension 1.1.0):** The attached `Amplify your brand visibility activation guide (4).docx` is now the plugin's authoritative content, superseding the older Markdown/Word artifacts for this deliverable. All current body paragraphs and table cells are retained, with comments/deleted revisions and fixed Word TOC page numbers excluded. The 20 sections include capability-led Adobe Brand Visibility messaging without Semrush/AIO breakdowns or score-calculation explanations, the renamed Statements to avoid, edited objections and revised four-check readiness/six-check setup flows. All 13 embedded screenshots are copied at their original resolution into `plugin/screenshots/`, including the updated competitor/platform charts and the added report-ready email with 30-day access wording. The repository review masks protected company Finish previews and substitutes private access/setup values; the separate `amplify-brand-visibility-plugin-v4.zip` retains the complete originals and real values outside Git. Guide metadata records the source document/hash and content revision. Checklist persistence is scoped to that revision so older completed checks cannot pass changed instructions. The Word document itself is unchanged. Browser review uses the complete staff package behind a token-authenticated, no-cache loopback preview rather than the redacted source.

  **Availability follow-up (extension 1.1.1):** Section 2 now explains that some analyzed websites do not provide enough data for a report we are confident sharing. Possible causes include new websites, limited traffic and blocked AI-agent access; staff have a short customer-facing talk track and guidance to ask the team about analyzing a different website. Do not diagnose an individual website from an unavailable email lookup or equate a missing report with poor performance. This user-directed addition is identified in `contentNotes`, with revision `2026-10-09-v4-availability`; the original Word hash remains unchanged. Public review JSON, complete private companion, staff ZIP and prepared private platform payload are synchronized. The previous ZIP is preserved outside Git. The platform page has an always-available mobile Index button, bounded scrollable mobile navigation and a fresh authorization/content check when restored from the browser's back-forward cache; denied employee sign-in gets a usable sign-out/sign-in link rather than an unlinked text error.

- `/docs/sales-playbook` — **legacy internal seller playbook**: how to read, present, and defend a Digital Opportunity Report so any seller can pitch a portal landing page. Staff-only; the dashboard now points to Digital Insights Hub Guides instead. Authored in DA from existing report blocks (`report-cards`, `table`, `report-callout`) plus the `copy-markdown` button and the `docs` theme block. Opens with a `docs` block that switches the page into the documentation theme (`blocks/docs/docs.css`). (`advanced-tabs` was deliberately avoided — its decorator hijacks every sibling `.section` in `main` as a tab panel, which breaks a long multi-section page.)
- `docs/universal-booth-access.html` — standalone, print-friendly concept brief for a reusable event-booth flow: registration-email lookup opens the existing portal-landing report directly, a booth-only Finish control returns to the same booth page for report email delivery and non-interactive sales guidance, with Adobe/Semrush presentation options and portrait display requirements.
- `/booth` — **reusable booth prototype**: the Worker bundles the final Figma Entry / Finish 6 shell, scoped assets and live report renderers, without DA imports. Staff setup and fresh exact-email/domain CUG discovery open one authorized report or an explicit website picker. Finish uses three swipeable excerpts from the selected report (overview/metrics, briefing, LLM visibility), with **Email my report** and an outlined **Finish and clear this screen** action. The default header is **Amplify your brand visibility**, with the exported Adobe wordmark. Cosmetic `heading` and `brand` settings never affect permissions or emailed links. Entry preserves keyboard support and readable privacy notices, adds an adjacent outlined **Browse Industry Reports** action, and displays the real three-step progress footer. Missing-report, industry and picker screens embed a campaign-attributed report request form (see the November 26 section). See the November 26 and October 8 final-design sections and `docs/implementations/booth-access/README.md` for rollout gates.
- `/booth?touchscreen=1` — **authenticated live presentation** (October 9, deployed): a persistent, laptop-fit portrait frame around the ordinary booth/report documents, with automatic schematic email keyboard and no operator controls. Staff sign-in escapes to the top-level page and returns to this presentation; lookup and email use the real production APIs. The inner layout stays **2160 × 3840 CSS pixels**; its explicit `touchscreen=frame` flag follows report, picker, Finish, reset and recovery without changing authorization. Keyboard Close blurs the field, preserves its text and restores pre-edit scrolling; document changes cancel old listeners and pending scroll restoration. Repeated report returns preserve Entry's resting bounds. This assumes 100% Windows scaling, not a measured hardware viewport or native Windows keyboard/DPR emulation. Use a separate browser/private window because the existing kiosk restriction is browser-wide. The matching Worker is deployed; the local diagnostic simulator remains separate. `heading` still changes the small shared brand label, not the Entry hero headline.
- `docs/implementations/booth-access/design/touchscreen-review.html` — local interactive Chrome review wrapper for the booth design: **2160 × 3840 CSS portrait event target by default**, with 1080 × 1920 as a fallback viewport check. The frame scales to fit smaller laptop displays, plus a larger scrollable inspection mode; fit-to-window is not proof of on-site legibility. It references `booth-preview.html` and repo icons: sending this file alone opens an empty preview for recipients. `design/export-touchscreen-review.mjs` generates a **single shareable HTML** with both screens, scripts and artwork embedded (Adobe Clean loads via Typekit when online, with a system fallback). Neither reviewer nor export is a production route; confirm the actual browser CSS viewport on event hardware.

**Booth Finish UX decision:** **Email my report** sends only the report link. Finish 6 removes **Please contact me** in favor of static guidance to speak to the team; it records no contact consent and books no meeting. Searching, opening a report and emailing its link never imply sales-contact consent. Recipient/path come solely from a booth-bound HttpOnly context with a renewable one-day inactivity expiry. Existing **30-day authored email/domain CUG grants** stay in use; an exact-address grant never adds an unauthorized domain. Durable Object serialization records each report's attempts before APO; uncertain delivery is explicit and non-retryable even after switching away and back. Reset clears attendee access but retains the scoped booth login, persistent kiosk restriction and separately disclosed lead history. The dedicated `booth_session` credential and signed `booth_device` are not general staff authentication. Selected HTML and rendering dependencies require the live selection and attendee permissions before origin fetch and again before return, including reset races. Private indexes/APIs, alternate report formats, PDFs, general sharing and unrelated reports are denied. Fresh report navigation and browser Back after reset return to Entry. Legacy signout removes credentials but does not unlock the kiosk browser; the freshly authenticated full exit below deliberately clears kiosk mode. Ordinary staff/customer browsing on unmarked browsers is unchanged. Physical touchscreen validation and managed kiosk lockdown remain rollout requirements; web code cannot protect against deliberate cookie deletion, developer tools, OS access or files previously downloaded.

**Historical booth inactivity policy (October 8, deployed; durations superseded by the October 21 change above):** Jose approved one **15-minute inactivity window**, replacing the two-minute screen reset and fixed ten-minute visit limit. Entry, picker, Finish, personal reports and industry demos share `scripts/booth-session.js`. Pointer/touch movement, scrolling, keyboard input and virtual-keyboard input/change renew the visitor deadline; active reading can continue beyond the original deadline. Same-origin `POST /auth/booth/activity` carries only elapsed idle milliseconds, rechecks staff/device binding and current personal-report permissions, and renews Durable Object expiry, KV retention and the context cookie. Input renewals are batched at most every 30 seconds (sooner near expiry); trailing renewals subtract time since the actual input rather than granting another fifteen minutes from the delayed request. A no-report response supplies its deadline so the fallback screen also renews consistently. KV's 60-second minimum retention never extends the authoritative visitor deadline. Passive status/asset/view requests do not renew access. Expired or cleared visits cannot be revived; failed renewal conceals/scrubs visitor content and exposes recovery. Clear waits for every in-flight operation, even when another operation has failed. Both screen cleanup and server expiry end the attendee visit, **not the four-day staff login**. Worker and matching bundled assets were deployed together at 13:48 UTC; close old report tabs and reload the kiosk before use.

**Identified booth lead history:** a first-party D1 ledger correlates the asserted business email and visit ID with valid searches (including no-match/service failures), authorized company/report selection, browser-confirmed report opening and mail-service-accepted report sends. Historical contact opt-ins remain privately retrievable; Finish 6 records no new contact event and suppresses anonymous contact counts, including outbox replay. Selected does not mean opened; opened does not prove reading, identity or physical attendance. Adobe OAuth staff can retrieve paginated JSON or complete action-filtered CSV at `/api/booth-activity` and `/api/booth-activity.csv`; booth credentials, partner OAuth and link-borne logins cannot retrieve emails. Records expire after **90 days**, are immediately excluded from retrieval at expiry, and are purged hourly. A Durable Object outbox retries D1 outages without resending mail or exposing a previous attendee after reset. Simple Analytics receives only best-effort action counts, not email addresses, hashes, visit IDs, company names, report URLs or attendee headers. Compact point-of-action notices link to Adobe's Privacy Policy; lookup notice version and historical opt-in timestamps are retained. Privacy/Legal review, the D1 migration, Worker/asset rollout and backup-retention review remain activation gates; the text is not a legal waiver or blanket marketing consent. See [booth access](docs/implementations/booth-access/README.md#identified-booth-leads-and-privacy-notices).

**Dashboard resources (October 27, branch review; not deployed):**
the **Present with confidence** card now links directly to **Digital Insights Hub
Guides** at `https://digital-insights.corp.adobe.com/reports/how-to-use`, alongside
the demo report. The Sales Playbook link and **Why a section may be missing**
card are removed. Dashboard composition also removes their legacy authored
callouts so neither resurfaces as fallback guidance. Customer requests, Slack
help, booth tools and unrelated authored guidance remain available. No DA
publication or Worker deployment is included.
Focused dashboard checks (15 tests), changed-file lint and desktop/mobile
synthetic previews pass. Full-project lint retains its 1,642 existing findings;
there is no top-level build script.

**Dashboard booth usage:** `/adobe/dashboard` (including its trailing-slash form)
adds a closed **Booth usage export** utility below the reports list, as a sibling
after the picker, rather than a top-of-dashboard banner or an interruption
between search and results. Expanded content links to `/booth` with a warning
that booth and portal access are separate and shared event devices need a
dedicated browser profile without a portal sign-in. The
introductory Adobe sign-in requirement is omitted on this authenticated page;
export authorization and session/permission error handling remain unchanged.
No copy action, playbook or event-setup promotion is presented: there is not yet usage
or event-request documentation for this experience. Existing authored dashboard
announcements remain unchanged and in their original locations. Expanding
`dashboard-tools` exposes all retained activity or action-filtered CSV downloads,
including emails that searched and searches with no report. Business-email
inclusion and **90-day deletion** are stated alongside the controls. Each CSV
row is an action, not a unique person; Email/Visit correlate the journey.
Guidance distinguishes mail-service acceptance from delivery and activity from
sales-contact consent, and clarifies responsibility for downloaded copies.
Exports use the existing same-origin Adobe-OAuth-only endpoint on demand,
validate CSV responses and read the complete stream before downloading;
session, permission, service and interrupted-export errors stay visible.
No identified data is put in browser storage or analytics.
`test/fixtures/dashboard-tools.html` is a local synthetic-data preview, not a
production dashboard or authenticated-data fixture. No DA content change or
new import infrastructure is needed. This frontend change requires merge/code
sync; it does not deploy or alter the Worker.

**Booth security hardening (deployed):** entering `/booth` replaces broad `auth_token` access with a signed `booth_session` (`booth-session` purpose), a bound `booth_device` (`booth-device` purpose) and persistent `booth_kiosk=1`. Scoped credentials preserve the original absolute staff expiry and epoch revocation; the kiosk marker lasts one year and survives reset, legacy signout, OAuth and re-login. Fresh sign-in remains booth-scoped and must revoke the old visit before replacing credentials. Legacy staff/device contexts migrate only through `/booth`; dashboard navigation cannot clear the boundary. **Staff administration must use a separate browser/device.** The marker is not authorization, and its absence does not unlock a browser still carrying scoped credentials. The Worker and matching report adapter are deployed; close old report tabs and reload the actual managed touchscreen before attendees use it.

**Booth reporting outages:** subsequent valid searches append to the durable outbox even while D1 is unavailable; expired entries are removed independently of D1 recovery. Retrying a saved selection may open the same authorized report; switching to another requires the deliberate picker transition and fresh revalidation. Confirmed send/contact outcomes remain explicit and do not become resend requests.

**Staff exit from booth mode (October 9, deployed):** **Staff: Sign out and exit
booth** first scrubs visitor details, waits for pending operations and confirms
a serialized reset, then opens `/login?staff&exit-booth`. This portrait-responsive
staff-only form requires credentials again; it offers **Back to booth** and does
not expose customer/SSO login or grant portal access. Fresh same-origin
`POST /auth/staff-login` with `action: "exit-booth"` verifies shared staff
credentials and confirms visit/KV cleanup before expiring `booth_context`,
`booth_session`, `booth_device`, `booth_kiosk`, `auth_token` and `signed_in`.
Success requires an explicit `exited` result and returns to ordinary `/login`;
subsequent report links use normal report-targeted login, not staff booth login.
Cleanup failure or timeout sends no clearing cookies; failed KV deletion retains
its retry key after attendee access is revoked. Fetch and response-body
waiting are bounded; duplicate submit/cancellation while pending are blocked,
and entered passwords are cleared after an attempt or navigation. Preparing
exit permanently retires that visit identifier, preventing late tabs from
recreating it; cancellation retains scoped staff/kiosk authentication and starts
the next visitor with a new context. Cancellation also preserves the live
touchscreen presentation; confirmed exit leaves it for ordinary login.
Expired staff credentials can still be
freshly verified to complete exit. Ordinary reset, inactivity, `/auth/logout`
and legacy `/auth/booth/exit` remain kiosk-preserving. This deliberately
supersedes legacy soft signout for the explicit exit action. Merged in PR #170
and activated with the coordinated Worker rollout below.

**Booth transition stability (October 9, deployed):** the shared loader uses a
fixed system face instead of swapping to a downloaded webfont, and pending/reset
documents cannot inherit the ordinary native report's 1.6× zoom. Pending content
lays out invisibly behind the overlay; clearing still removes it from layout.
After exact-path authorization and the portrait stylesheet, the adapter waits
for Author Kit decoration, required styles, report fonts and first-section image
decoding before reveal. Readiness has a ten-second deadline and fails into
concealed recovery; expired/reset documents cannot reappear after a late result.
Booth headings and headline metrics render their complete values without typing
or count-up animations; ordinary reports retain those effects. Public fonts under
`/styles/fonts/` are allowed as rendering dependencies rather than redirected
to booth HTML. Native, half-size and mobile synthetic navigation checks hold
decoration, Typekit and images, compare loader metrics across navigation, and
limit visible layout shift to 0.001 with first-screen bounds stable within 1px.
Merge/AEM Code Sync must publish `scripts/scripts.js` and block changes before
deploying the matching Worker adapter (`booth-transitions-1`).

**Coordinated booth rollout, October 9 at 11:31 UTC:** deployed merged main
`dd561f9f343202e87ddfe20d803060821b39e2e3` (PR #170) to `summit-portal`.
Worker version `1b8c740b-c465-4b36-8313-5b29e2d9f71b` serves 100% of traffic,
superseding `d5bfbf68-7e17-4cb2-b256-9921271da433`. Seven required origin
frontend files matched before activation; eleven bundled JS/CSS assets matched
afterward. Ordinary and kiosk report-login redirect chains, touchscreen staff
setup, the shared font under a kiosk marker, and the native-resolution exit form
were verified live. Production checks were read-only: no staff credentials,
customer lookup, email send or visitor reset was used. KV/D1/Durable Object
bindings, staff epoch and secrets were preserved; no new migration was needed.
Close old report tabs and reload the booth before use.

**Booth stylesheet readiness correction (October 9, deployed):** the shared
report adapter now awaits required stylesheet load/error events rather than
treating an in-flight stylesheet as a failure. This fixes the reproduced Cannes
stripe race in both direct booth reports and the live touchscreen presentation.
Same-origin global/block styles are matched by normalized URL, including absolute
and cache-busted links. Readiness rechecks late-added styles before reveal and
removes pending listeners on completion, failure or the existing ten-second
deadline. Authorization, concealment, fonts/images and recovery remain intact:
genuine outages and indefinitely stalled resources still require safe recovery.
Real published FrescoPa markup with local synthetic personal/demo contexts passes
delayed-CSS checks in direct and production-frame views with identical 2160 × 3840
hero geometry; failure/timeout checks never reveal the report afterward. No
protected customer data or live attendee mutations were used. The matching
report adapter is included in the 14:38 UTC Worker rollout recorded below.

**Booth report layout corrections (October 9, deployed):**
at the authorized 2160 x 3840 and 1080 x 1920 exact portrait viewports, the
initial per-KPI disclosures are superseded by the approved preview/shared-button
revision below. Full, unchanged text remains available by touch or keyboard.
No hover is required. Leaving
the profile restores the original description nodes, card semantics, listeners
and focus; ordinary reports and mobile KPI sheets remain unchanged. Summary
and brand callout text use the available padded width instead of a 65-character
cap, and the Performance insights **How to act** bar fills its parent rather
than shrinking to its content. The briefing, LLM visibility, search performance
and performance headings share 48px horizontal/24px vertical native padding,
scaled for the fallback; carousel tabs share the same horizontal inset.
Performance verdict labels are centered under their gauges regardless of label
width. Local real-public-report and long-copy regressions cover geometry,
touch/keyboard operation, responsive restoration and preserved booth flows.
The 2160 x 3840 touchscreen iframe passes the same checks; returning to mobile
restores the original KPI buttons and working insight sheet.
The authenticated Unity report was not retrieved; no live attendee operations
were performed. The matching bundled report adapter/CSS is deployed in the
14:38 UTC rollout below.

**Booth Entry/report rollout, October 9 at 14:38 UTC:** deployed merged main
`c56dc1ec8af8583abd3a0f43badf6a1acba170ff` (PR #173) to `summit-portal`.
Worker version `f45df51b-fde7-4c42-860a-7093bac15501` serves 100% of traffic,
superseding `3e996daa-39aa-4600-9486-a2e3e1d989bd`. Seven required origin
frontend files matched before activation; fourteen bundled JS/CSS/SVG assets,
including both new Entry glows, matched afterward with `no-cache` revalidation.
Direct and touchscreen booth entry remain staff-gated with private no-store
redirects; the employee guide retains its distinct Adobe identity gate.
Existing variables, staff epoch, secrets and KV/D1/Durable Object bindings were
preserved. No migration or private guide-content upload was performed.
Production checks were read-only: no staff credentials, attendee lookup,
email send or visitor reset was used. Close existing report tabs and reload
the booth so new documents use the deployed Entry and report assets.

**Approved KPI reading revision (October 9, deployed from review branch):**
Jose approved the attached charcoal reading panels and compact outlined
**Read full insights** button. Every authored explanation immediately shows
up to four readable lines; one touch/Space/Enter action expands all pillars
and **Show less** restores previews without hiding them. Foreground/background
colors are explicit; the earlier inherited dark control text was not legible
on the black strip. Original nodes, listeners, card semantics and focused
descendants are preserved on profile exit. Late cards inherit the current
reading state, removed cards leave no stale controls, and stable reconciliation
does not mutate text repeatedly. Panel padding uses border-box sizing so the
reading surfaces fit their columns rather than overlapping.

The Entry gray line was black backing showing at the white panel's bottom edge
when the touchscreen iframe is scaled. Native screenshots were clean, but
1440 x 1100, 1280 x 720 and 1106 x 1080 wrapper captures reproduced a full-width
gray raster row. Giving the layout the same white backing as the form removes
that row without changing the independently black hero, notch, geometry or
footer. Native/half-size and framed public-report checks preserve touch,
keyboard, mobile-sheet restoration, full-width callouts and padded headings.
Only local synthetic visits/public report content were used. The throwaway
design mockup remains local, outside the production change set.

**Urgent booth rollout, October 9 at 15:11 UTC:** at Jose's explicit request
to deploy before the demo, deployed tested commit
`efb901ed8bc74fe12f0f58caac34fc2abbc11fe7` from
`josec-adobe-booth-insight-previews` **before merge**.
Worker version `5aabc51b-5735-432e-94e4-a0e765157910` receives 100% of traffic,
superseding `f45df51b-fde7-4c42-860a-7093bac15501`. The three changed live
Entry/report CSS/JS assets match source byte-for-byte; the touchscreen staff
gate remains private/no-store. Existing variables, secrets and bindings were
preserved, with no migration or private-content update. The review branch still
needs merging so future main-based deployments retain these fixes. Close old
report tabs and reload the booth before the demo.

**Mid-report recovery diagnosis (October 9, fix deployed):**
the previously deployed `createBoothInactivity` path treats every renewal error as fatal.
Touch/scroll activity renews through `/auth/booth/activity`, throttled to 30
seconds; the shared request deadline is ten seconds for fetch and JSON body.
A timeout disables renewal and calls the report guard's fatal `fail()` handler,
which stops activity tracking, conceals the already-verified report and offers
**Retry and clear screen**. That action resets the visit rather than reconnecting
the current report. A local reproduction reaches this white recovery screen
at 40 seconds while the original 15-minute authorization still has over 14
minutes left. At diagnosis, both live source files matched the failing code.
Worker activity renewal also performs report discovery and can return 502 for
temporary discovery failure without revoking the record, but the client still
conceals it. Genuine revoked/expired access remains a distinct fatal case.
The demonstrated demo incident's exact failed request/status is not known.
The implemented correction below uses non-destructive retry within the last confirmed
expiry, with visible reconnection status, retaining immediate clearing for
confirmed authorization loss, real expiry and visitor reset. No production
behavior changed during diagnosis itself; the corrective rollout is recorded below.

**Renewal timing/recovery refinement (October 9, deployed):**
normal input-based renewals now wait until three minutes remain on the last
server-confirmed expiry, typically twelve minutes into a fresh fifteen-minute
session. No request is queued just by verifying/loading a report or shell.
Renewals use elapsed time since real input, not the delayed request time, and
do not repeat after success unless further visitor input needs reporting.

Network errors, request/body timeouts, malformed JSON, 408/429 and 5xx responses
retain already-confirmed access and show a quiet reconnecting message. Only
failed requests retry with a thirty-second backoff, bounded by the original
confirmed deadline. Success clears that message. No local grace extends
authorization; persistent failure still clears at confirmed expiry.
Definitive 401/403/410 and other non-transient errors retain fatal recovery.
HTTP denial status survives malformed or stalled error bodies, preventing
authentication loss from being mistaken for a network problem.

The shared policy covers Entry/picker/Finish, personal reports and demos.
Lookup/send/reset deadlines, uncertain delivery, staff/device checks, idle
cleanup and serialized reset waiting are unchanged. Late responses cannot
revive cleared or expired access. The real 2160 x 3840 touchscreen frame,
using public report markup and synthetic local access, retained the visible
report and enabled Finish during a 502, then recovered after its thirty-second
retry without reset or page errors. The review branch
`josec-adobe-booth-renewal-recovery` was merged in PR #176 and deployed together
with main's explicit booth/portal navigation boundary from PR #175.

**Production renewal/isolation rollout, October 9 at 23:33 UTC:** deployed exact
merged main `333b91c38a9fcd338ab39c5d746aa9d9445f8e0a` to `summit-portal`.
Worker version `ed1309ca-c719-4425-a428-2ac4a1eea51b` receives 100% of traffic,
superseding `5aabc51b-5735-432e-94e4-a0e765157910`. Five required origin
frontend modules, including the explicit staff-login intent, matched before
activation. Eight bundled JS/CSS assets match live source afterward; all five
renewal-related assets retain `no-cache` revalidation. Unauthenticated
touchscreen entry remains staff-gated. An ordinary report preserves its own
portal sign-in destination even with a legacy kiosk marker; the same explicit
`booth=1` request returns through Entry to staff sign-in.
Variables, staff epoch, secrets and KV/D1/Durable Object bindings were preserved.
No migration, private-content upload, staff authentication, attendee lookup,
email send or visitor reset was performed. Close old report/login tabs and
reopen `/booth?touchscreen=1` so new marked report URLs and renewal code are used.

The lead-history privacy exclusions apply to the new **server-side action events**. Existing ordinary portal browser analytics are unchanged.
- `/request-report` — public QR-code lead intake for a Brand Experiences Intelligence Report, authored in DA with an empty `report-request-form` block. It must receive a `turnstile-sitekey` metadata value before launch. It submits only to the same-origin Worker endpoint and never starts report generation.
- `/adobe/report-requests` — Adobe-IMS-only Sales follow-up list, authored in DA with an empty `report-requests-list` block and linked prominently from `/adobe/dashboard`. The existing `/adobe**` CUG rule protects the page; the Worker additionally enforces real Adobe OAuth plus an `@adobe.com` identity before exposing lead data.
- `/example-report/frescopa` — public, delivery-published FrescoPa sample report. It is a self-contained copy of the approved FrescoPa landing page and PDF, separate from the protected customer route under `/accounts/f/frescopa/`.

**Booth network recovery:** initial status or idle/reset failures keep lookup blocked and display a visible **Retry and clear screen** action. Entry API fetches **and JSON bodies share a ten-second deadline**, covering status, lookup, demo chooser/catalogue/selection, personal selection, picker, send, reset and exit. Timeout aborts the transport, invalidates stale UI callbacks, scrubs visitor details/previews and blocks new actions until server-confirmed clearing. Existing idle/absolute deadlines remain in force; reset still waits for the bounded prior operation and displays **Clearing this visit...** while waiting. Failed or timed-out reset stays fail-closed with manual recovery. Client abort cannot undo a server mutation or prove email delivery: timed-out send is explicitly uncertain, never automatically replayed or reported as successful. The server's existing serialized visit mutations and per-report delivery outcomes remain unchanged. The isolated `/booth?recover=1` reset also has a ten-second fetch/body deadline.

Server-marked report and demo documents are concealed before rendering and remain hidden until the adapter verifies their exact path and original expiry. Historical request documents fail closed and return to Entry; request mode is no longer supported. Deadline, idle and history cleanup are installed before verification, including when its request times out. After verification, the temporary server concealment wrapper is removed without replacing its nodes, preserving direct-body layout selectors and listeners. Recovery scrubs visitor fields and reveals Entry only after the server confirms a successful reset, never a blind local clear. The recovery target is 62px tall on portrait and mobile screens. These hardening changes are included in the coordinated October 9 Worker/asset rollout.

**Booth report switching and exports:** **Choose another report** on a report or Finish returns to the same attendee's authorized picker without another email lookup. It revokes the active selection before showing candidates, preserves the current inactivity deadline unless renewed by visitor input, and revalidates permissions on the next selection. Delivery outcomes remain separate per report; switching does not make a sent or uncertain send retryable. Touchscreen PDF/download controls are hidden and disabled, including late-decorated carousel/download controls and opaque export links. Attendees open PDFs through their emailed report on their own device; ordinary staff/customer downloads are unchanged. Booth links and forms no longer open separate tabs.

**Booth report portrait layout:** `scripts/booth-report.js` loads `styles/booth-report.css` only after staff-authorized status confirms an active report or approved industry demo, the exact pathname and a finite future expiry. Ordinary reports never opt in through viewport, URL parameters or browser storage. Confirmed insight booth reports at least 1000px wide and 1600px tall with aspect ratio at most 3:4 use a shared column capped at 1920px, fluid 24–40px narrative text, 18–32px captions and 64–96px action targets. Briefing slides stack copy above full-width SVG plots, preserving chart geometry; ISO month ticks split into readable month/year lines with accessible original dates, then restore outside portrait bounds. Touch chart values remain visible without hover. AI panels stack with readable subtitles, platform bars preserve icon/label/bar/value alignment, and comparison tables retain their columns. Performance cards stack without removing details or actions. Smaller/landscape booth reports keep their existing report layout. Feedback/brand controls remain available in document flow rather than overlapping the fixed Finish bar, whose measured height reserves bottom space. The report helper and stylesheet are both Worker-bundled: matching Worker assets must be deployed separately after review; a frontend merge alone does not update the deployed booth. CSS viewport/DPR and standing-distance legibility still require actual hardware rehearsal.

**Exact 9:16 composition:** within the same trusted booth context and minimum dimensions, only an exact 9:16 CSS viewport adds `html.booth-report-composition`. It keeps the Adobe fonts/colors, authored narratives, chart data and section order while arranging AI comparisons side by side and findings in an unboxed asymmetric grid, with all AI prose visible. Performance uses two columns (four pages in a 2×2 overview), keeping the original field/lab verdict, score, all three metric values and thresholds visible. Native 2160 × 3840 uses 36px prose, 56px section titles, 48px card titles and 96px primary targets; 1080 × 1920 uses 24px prose and 64px targets, with metric thresholds on a second row below 1600px width. Native **Read analysis** disclosures move, rather than copy, the original summary, recommendation and verification nodes; tested-page URLs stay visible below their page titles. Leaving the exact ratio or clearing booth mode restores the moved nodes' original positions and listeners. Later decoration shares the existing chart observer, with no additional reset/expiry timers. Nearby ratios and the previous broader portrait chart/date/touch behavior retain their existing layout; ordinary native portrait reports use the separate exact-resolution scaling below.

**Stats decoration-order stability:** direct-versus-framed checks using the public FrescoPa document exposed a shared race: a callout/source relocated into stats before stats decoration was erased when the stats block rebuilt its children. Stats now retain and reattach those original footer nodes, preserving their listeners and content in either load order. This is a report-content race, not evidence of a native email-form return defect; no hardware return-shift diagnosis is claimed.

**Booth report focus:** if activating the exact composition moves a focused analysis descendant, only its disclosure opens and the same element is refocused after attachment. Without analysis focus the overview stays closed. Exiting restores original positions, listeners and focus, without additional timers.

**Booth report asset freshness:** Worker injection and the shared lazy import use the matching `?v=booth-controls-1` adapter URL. Entry JS/CSS use `?v=booth-final-figma-4`; the keyboard import retains `?v=booth-recovery-2`. These control/seam revisions were deployed **October 8 at 14:07 UTC**. Entry, preview, visibility-helper, report-adapter, keyboard, loading styles and booth images receive `no-cache` revalidation. The previous screens, loading and session renewal were deployed October 8 at 13:48 UTC, including the corrected loading-CSS Text-module rule. A newly authorized adapter upgrades an older Finish control without duplicating reset timers or bottom padding. Close existing report documents, reload `/booth` and reopen the selected report; existing tabs do not hot-reload modules.

**Booth seam and compact controls (October 8, deployed):** the desktop Entry
layout paints dark only through the hero/rounded-notch region, then white
behind the white panel. This removes the subpixel gray seam at the fractional
panel boundary without rounding geometry or moving approved Figma coordinates.
The report menu uses a white surface, blue navigation pills and outlined gray
**Clear for next visitor** / **Choose another report** buttons. Its measured
height still reserves report space; hidden controls, notices, focus, disabled
states and reset authorization are unchanged. Menu buttons are 64–72px tall;
shared staff signout is a compact outlined pill (48px minimum, 64px native)
on Entry, Industry and Finish. Presentation now belongs to the authorized
report stylesheet rather than an injected duplicate style. The local synthetic
`test/fixtures/booth-controls-browser.js` checks screenshot pixels at DPR 0.4,
native/half-size/mobile controls, menu reservation and demo clearing.

**Control rollout, October 8 at 14:07 UTC:** deployed merged main
`d2752a61d40b42e9632cbf3fad135cef73e6fa35` (PR #165) to `summit-portal`.
Worker version `1af6ce7f-89d2-4a92-bc64-08c57fd344e7` serves 100% of traffic,
superseding `d7fe9620-1e83-4354-825b-bd8292efd450`. Live Entry/report JS and
CSS, loading CSS and origin `scripts/lazy.js` match the merged source byte-for-byte.
The unauthenticated `/booth` route still redirects to `/login?staff` with a
private, no-store response. No customer lookup or email was performed.

**Login fragment routing (October 9, deployed):** booth-restricted
browsers may fetch the exact public `/fragments/nav/header`,
`/fragments/nav/footer` and `/fragments/nav/header/languages` dependencies.
Previously those requests redirected through `/booth`; the fragment loader
embedded the returned login or booth document as navigation, producing duplicate
login cards, `undefined` link text or booth setup text in the header.
Other fragments/private documents remain restricted, and navigation responses
remain private/no-store with booth credentials stripped before origin fetch.
The shared fragment loader rejects redirects before parsing or decorating any
returned page; header failures use the framework logger rather than silently
disappearing. Routing and browser regressions cover stale kiosk markers, scoped
booth credentials and redirected login markup. This fix requires both frontend
merge/AEM Code Sync and a separate matching Worker deployment.

**Portrait staff login (merged, live):** `/login?staff&redirect=%2Fbooth`
keeps the existing username/password authentication and redirect flow, with a
staff-only portrait profile in `blocks/portal-login/portal-login.css`.
At 2160 × 3840 the content/card is 1440px wide, the page heading is 80px,
field text is 44px, inputs are 144px tall and **Sign in** is a 120px pill.
Labels, help and error text are 32px. At 1080 × 1920, fields and the submit
target are 80px with 24px text. The form remains in normal document flow;
the upper-screen placement leaves space below it for keyboard interaction.
The profile requires staff-only markup, width >=1000px, height >=1600px and
aspect ratio <=3:4; customer login, mobile and ordinary desktop sizes retain
their previous layout. Both wrapper conventions and existing color themes
are supported. This is origin-served block CSS, **not a Worker asset**:
merge/AEM Code Sync publishes it; no Worker deployment is required.
`test/fixtures/portal-login.html?staff&redirect=%2Fbooth` is a local visual
fixture, not real authentication. Layout/error/submission regressions live in
`test/blocks/portal-login.test.js`; real staff credentials were not used.

**Figma report picker (October 8, deployed):** the multi-report selection screen
matches frame `404:1500` in Adobe Brand Visibility UI, including the black
marquee, exact heading/subtitle, two-column gray cards, website icons and
outlined return pill. At 2160px wide the marquee starts at y277 and is 963px
tall; cards start at y1352 and are 928 × 180 with 64px icons. The same layout
supports the reference 2160 × 2881 and native 2160 × 3840, with scaled/mobile
adaptations. A single 280KB composite Figma export preserves the illustration
and its effects instead of rebuilding them from multi-megabyte source layers.
The shell uses `?v=booth-picker-figma-1`; earlier deployed versions above are
historical and superseded by this rollout.

Icons load independently through staff-gated, private/no-store
`GET /auth/booth/icon?path=...`. The Worker revalidates the current visitor's
original candidate set and fresh CUG/mapping authorization before and after
loading, without renewing inactivity expiry. Internal picker snapshots are
not public HTTP actions; sheet and favicon requests stay outside the actor's
selection/reset queue. Changing selection or visitor discards pending icons.
Amazon/Unity use exact Figma exports; other valid trusted-index website hosts
use bounded HTTPS favicon requests without visitor or origin credentials.
Remote SVG/HTML, private literal hosts, cross-host redirects and oversized
images are rejected. Missing icons retain a globe and visible availability
hint without blocking selection. Host validation does not pin DNS.
The local synthetic `figma-picker@example.test` lookup and
`test/fixtures/booth-picker-browser.js` verify geometry, icons and recovery;
they do not query customers or send email. Merged main
`d91bf81` (PR #167) includes the approved
portrait-login fix. On October 8 at **16:11 UTC**, the matching `summit-portal`
Worker was deployed as version `fc171729-76d0-4d59-9b58-3418964e8e84`,
serving **100% of traffic** and superseding `9d1d86b2-673a-4af9-8b86-fd9dab65a8df`.
Live picker JS/CSS, loading CSS, artwork, icons/globe and origin login CSS
match merged source byte-for-byte. Anonymous booth access redirects to staff
login; icon/internal/status APIs reject anonymous callers with private/no-store
responses. No customer lookup, reset or email was performed. The merge adds no
schema migrations; a remote D1 migration-list query was denied (7403), so no
claim is made about unrelated pending migrations. Bindings, epoch and hourly
cron are unchanged. Close old report tabs and reload `/booth`.

### November 26 NRF EMEA Figma refresh and embedded booth requests (not deployed)

Implements the [Brand Visibility for NRF EMEA](https://www.figma.com/design/nwCKkvTon2FEpdtn3nYd7y/Brand-Visibility-for-NRF--EMEA?node-id=16-439)
R1 screens at the 2160 × 3840 touchscreen size (the 2048 × 2732 frames use the
same geometry in 2048 units):

- **Entry:** shorter hero (921px) with the Figma "AI Gradient" glow
  (`img/booth/entry-ai-gradient.svg`) instead of the red glow; 112px offer
  heading, 64px label, 54px help text and 144px actions with a 64px gap. The
  staff shortcut is now the outlined **Browse Industry Reports**.
- **No report:** eyebrow, heading, **Browse Industry Reports** (blue) and **Try
  another email** (dark), a divider, then the embedded **Request your Digital
  Opportunity Report** form (grey card, two-column fields, required marks,
  consent checkbox; **Request my report** stays disabled until complete).
- **Industry chooser:** Figma typography, grey 181px cards, three refreshed
  icons (coffee, healthcare, media), the step-2 progress footer, and **Try with
  another email** / **Request a report**.
- **Report picker:** each card shows *Report generated: Month D, YYYY* from the
  report index `Created` column (`createdAt` on booth candidates), plus **Request
  a new report** beside **Back to email lookup**.
- **Confirmation (not in Figma):** **We'll take it from here.** with the
  submitted website, a grey "What happens next" card mirroring the public form's
  steps, **Finish and clear this screen** / **Browse Industry Reports**, and a
  one-minute automatic clear.
- **Report header (all portal report pages):** a blue status dot and italic
  *Report last updated: Month D, YYYY* before the theme switch at ≥900px. The
  Worker (`src/report-date.js`) adds `<meta name="report-last-updated">` from the
  report document's own `Last-Modified` for `/accounts/**/insights/**` and
  `/example-report/*` HTML only; without a valid header nothing is shown.

iPads and desktops: the request form uses two columns from 600px, the
confirmation wraps long websites, and the footer always reserves the staff
button's height so it no longer covers the progress bar at 1024–1440px (this
overlap pre-dated the change on Entry). Checked at 744×1133, 820×1180, 834×1194,
1024×1366, 1133×744, 1180×820, 1366×1024, 1440×900 and 1920×1080 for overflow,
clipped text, 44px targets, 16px+ field text (no iOS zoom) and keyboard scrolling.

**Request telemetry (November 26, follow-up):** each new booth request also
records a private `report_requested` booth activity event (D1 migration
`0007_booth_report_requested.sql`) on the same Visit as the lookup, with the
booth URL campaign, plus an anonymous `booth_report_requested` count with
`campaign_id`. The dashboard export offers **Booth report requests**. Live
checks on November 26 confirmed campaign IDs on `search`, `no_report`,
`report_selected`, `report_viewed`, `report_scroll` and `report_sent` events.

**Staff guide and kiosk exits (November 26, follow-up):** the published
`/adobe/booth-guide` (KV content version `2026-11-26-v5-requests`) no longer
contains the shared staff credentials or fixed booth URLs. Staff get the booth
link and sign-in from the event's Digital Insights Hub campaign
(https://digital-insights.corp.adobe.com/insights-campaigns). It also documents
Browse Industry Reports, picker report dates and the embedded request form,
with refreshed screenshots. The redacted repo copy
(`docs/demo-guide/plugin/guide.json`) matches. Booth report pages no longer
render the header's account area (**Sign in**, email menu, **My Portal**), which
let visitors leave the kiosk flow. Test requests and their booth activity from
the November 26 live checks were deleted from production.

**November 26 evening Figma follow-up:** copy now says **Your Adobe team**
instead of Adobe Sales (form intro, confirmation and its second step, "A member
of the Adobe team will be in touch with your report"), "Explore an example
report from your industry." and "…available for your company yet." A green
**Submitted** check fills the form card for 1.6 seconds before the confirmation
(leaving the screen cancels it). The website field shows the team's guidance
tooltip (public website, 1,000 monthly unpaid-search visits, single-market
focus): a floating pop-up from 600px wide while the field is focused or hovered
(taps pass through), and always-visible help text on phones so taps never shift.
The report date moved from the portal top bar into the report hero, as
**Report generated: <date>** in place of the "Digital Opportunity Report" line,
still from the Worker's `report-last-updated` meta. Industry and picker actions
are left-aligned per Figma. The staff guide's "Adobe Sales" wording was updated
in KV and the repo copy.

Requests use the new staff-scoped `POST /auth/booth/request`
(`handleBoothReportRequest` in `src/report-requests.js`): same validation,
consent and storage as the public form, `request_source = 'Booth request
form'`, campaign from the booth URL only, no Turnstile, 40 requests per 10
minutes per booth login, and an idempotency key that makes retries after a
timeout safe. Details survive failures; fields lock while sending; errors appear
only after submit so taps never shift; the privacy link stays on the booth. See
`docs/implementations/booth-access/README.md#embedded-booth-report-request-november-26`.
The front-end form lives in `scripts/booth-request.js` (Worker-bundled with
`img/booth/required.svg` and `checkmark.svg`). Asset versions are
`booth-request-form-1`. No D1 migration is needed. Rollout requires the Worker
deployment (bundled booth assets and the new route) plus the frontend code sync
for the header date.

### Touchscreen keyboard and navigation hardening

`scripts/booth-keyboard.js` and `styles/booth-keyboard.css` are shared by the
standalone Entry shell. The former booth request form is retired. Focused editable
fields and their labels are scrolled into the usable viewport after layout or
visual-viewport resize, visual panning and supported VirtualKeyboard geometry
events. Bottom controls move above reported occlusion; the page gains enough
scroll room to reach the email and its action. No browser keyboard
overlay policy is forced. When a touch keyboard supplies neither geometry nor
viewport reduction, a conservative half-screen editing reserve provides scroll
room; this is a fallback assumption, not native keyboard detection. After a
positive layout/visual-viewport reduction or keyboard geometry, restoration
releases the reserve **even if the text field stays focused**. Typing alone
does not recreate it; a new field focus or deliberate tap on the dismissed
field permits an unreported keyboard to reopen. Field-to-field movement while
the keyboard is open preserves its unshrunk baseline. Blur, checkbox focus
and pagehide release the reserve; reset blurs the field.
Pinch zoom retains native panning. Ordinary pages never mount this helper.

The security report guard's reset, recovery and pagehide synchronously blur and
scrub visitor fields, including historical request documents, even when server
clearing fails. Integrating the touchscreen changes does not add a second reset
lifecycle. Visitor input now renews the shared inactivity deadline as described
in the current booth inactivity policy above.

Entry counts `input` and `change` as activity, so
virtual-keyboard typing without key/pointer events renews the fifteen-minute idle
window and server visit expiry. Within confirmed personal/demo
report documents, taps, modified clicks and auxiliary clicks on external links,
other pages, mail links, new-tab links and downloads are prevented with a visible
booth status message. Same-page fragment navigation, disclosures, carousel
controls and the separate Finish/demo/reset bar remain available. Ordinary
reports and Entry Privacy Policy links retain their existing behavior.
This is not OS/browser kiosk lockdown; long-press menus, browser chrome and
privacy-policy navigation still need managed-device policy.

`test/fixtures/booth-keyboard-browser.js` checks exact Entry email visibility,
email/action scroll reachability, resize cases at native/scaled portrait
sizes, restoration with focus retained, an 820px unreported overlay stress model, blur cleanup and input-only
idle renewal against local synthetic fixtures in a `hasTouch: true` browser
context. `test/fixtures/booth-report-browser.js` additionally exercises an
existing authenticated customer report with local branch assets, touch
tabs/disclosures, link/download containment and a Finish montage fetched from
that same real report. The isolated test intercepts booth state/shell and all
mutations, including view/reset; it never performs a customer lookup or sends
email. Credentials and customer report contents are not stored in fixtures.
Geometry/pinch/lifecycle unit tests supplement this; none emulates the
native OS keyboard. Confirm the real CSS viewport, scaling and keyboard height
on the 2160 × 3840 physical display. Keyboards taller than the fallback reserve
require reported geometry, content-resize configuration or device-specific
adjustment. **The matching Worker assets were deployed October 8; a branch push
alone does not update production.**

**October 8 recovery validation (deployed; rollout below):** regressions first
reproduced stalled Entry requests/bodies and the retained-focus phantom reserve,
then passed with the fixes. After merging main `4f79f0cb4abb476d1b1009f878df5e608a06a098`,
**141 targeted frontend tests** and **157 Worker tests** (shell/injection,
demo/activity/history and booth handlers), changed-file ESLint/Stylelint and the
summit Worker deployment **dry run** pass. `test/fixtures/booth-recovery-browser.js` verifies
visible timeout recovery, email scrubbing and idle reset without releasing the
held lookup. Entry/personal report/Finish, all ten synthetic industry demos,
retired-request behavior and ordinary unmarked report behavior are checked
without real customer mutations or email. Entry dismissal models cover native
2160 x 3840 and scaled 1728 x 3072, 1440 x 2560, 1080 x 1920 and 864 x 1536 CSS
viewports. The physical display is **40-inch portrait, 2160 x 3840 physical
pixels**, with a built-in **Windows 11** mini-PC. Target browsers are Microsoft
Edge and Google Chrome; browser versions, scaling/DPR and native keyboard policy
remain unconfirmed.
At 250% scaling (864 x 1536 CSS), the existing large-report portrait profile
does not activate; this remains a device configuration/acceptance gate, not a
breakpoint redesign. Earlier protected-customer verification is historical;
no fresh authenticated customer report certification is claimed by this fix.
Hardware keyboard/reach/privacy policy, real Turnstile and inbox receipt remain
separate gates. Repository-wide pre-existing lint issues remain outside scope.

**Ordinary report native portrait display:** at exactly **2160 × 3840 CSS pixels**, insight reports now enlarge the existing composition by **1.6×**: the 1200px shared column renders at **1920px**, with proportional text, charts and controls. The viewport-wide Cannes stripe compensates for CSS zoom to avoid horizontal overflow. Nearby dimensions, 1080 × 1920, mobile and landscape remain unchanged. Authorized booth reports retain their existing large-format profile without double scaling. This is viewport-specific frontend styling, not an access-mode change; actual hardware CSS viewport/DPR still needs confirmation.

### October 8 final Figma screens and unmatched/demo tracking (deployed)

Implemented the final [Entry frame](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=312-388)
and [Finish 6 frame](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=244-579):
exported Adobe wordmark and new, losslessly optimized hero artwork; final
header/headline/form geometry; horizontal email/outlined-clear actions and
registration-address hint; real **Enter email / View report / Save and share**
progress indicators. Native 2160 × 3840 and the 2160 × 2881 reference use the same
design coordinates; 1080 × 1920 and mobile retain responsive touch targets.
The three previews still render actual report content, not Figma placeholders.
Long preview titles keep complete lines rather than shrinking into a clipped
partial line when the live report's subtitle and metadata need space.

Entry keeps the nonblue, white-label **Industry demos** pill. Confirmed no-match
shows recovery first; the visitor must explicitly open the chooser. Its copy says
no report is available yet and invites exploring an industry example with the
booth team. All booth request buttons/routes are removed. Public `/request-report`
and its validation/consent are unchanged for ordinary visitors.

The private activity CSV now records `no_report`, `demo_selected` and
`demo_viewed` against the normalized search email and the same Visit. Selection
and actual opening are distinct; changing industry preserves correlation.
Reset, expiry, a different operator or a new lookup prevent reuse for another
visitor. Direct staff demo viewing invents no attendee email. Status, API payloads
and browser storage never expose the private correlation; Simple Analytics gets
only anonymous counts. This records report availability and example viewing,
**not sales-contact consent or a new report request**.

Adobe OAuth can export missing-report emails at
`https://act.aem.now/api/booth-activity.csv?kind=no_report`; use the complete CSV
and **Visit** to associate subsequent industry selections/views. Booth credentials
cannot download it. The existing outbox, idempotency and 90-day retention remain.
Applied D1 migration `0003_booth_demo_activity.sql` before Worker deployment;
it preserved historical rows/indexes and extended allowed event kinds.
CSS uses `?v=booth-final-figma-1`; merged Entry/adapter/keyboard JS uses
`?v=booth-recovery-2`. No live customer search/send was performed.

**Production rollout, October 8 at 09:47 UTC:** deployed latest main
`e92398dcbcb12149a67fc1453daf7d146fdf5441`, including PRs #157 and #158,
to the `summit-portal` Worker (`--env summit`). Version
`051e6ea0-e88b-47d8-a1f2-037360f73480` serves 100% of traffic.
The production D1 migration preserved all 41 existing activity rows and the four
activity indexes; no migrations remain pending. Live versioned runtime, adapter,
keyboard, presentation, preview, CSS and final artwork match this revision
byte-for-byte. Anonymous `/booth` redirects to staff setup; status, demo catalogue
and private activity CSV remain unauthorized. KV/D1/Durable Object bindings,
staff epoch and hourly retention cron are unchanged. Close existing report tabs
and reload `/booth` on the managed touchscreen. Physical-device acceptance,
Privacy/Legal approval and inbox-receipt checks remain separate gates.

Validation covered all ten industry journeys, personal report/send/reset and
swipe/keyboard previews, reference/native/fallback/mobile geometry, private
correlation and migration preservation. The complete frontend suite passed
254 tests with one concurrent browser; parallel runs intermittently stalled
in frame-driven layout tests. Worker tests passed 437 with one existing skip;
changed-file ESLint/Stylelint and the optimized Worker dry run passed.

### October 8 report-to-entry recovery correction (deployed)

Replaying the deployed Worker's recovery HTML reproduced the concealed report,
disabled retry button and `Cannot set properties of null (setting 'textContent')`
before any reset request was sent. The Worker emitted bare status text while the
adapter assumed a message paragraph existed. The simplified local fixture
already had that paragraph, so earlier local journeys missed the production
contract mismatch.

Worker injection now supplies an alert paragraph. The adapter also normalizes
legacy injected HTML, preserving its retry control and isolated recovery link;
reset/failure messages use the verified paragraph reference. The report's
navigation guard allows only the explicit `/booth?recover=1` recovery link in
that recovery panel, while other external links and downloads stay blocked.
Worker injection and lazy loading use the matching `?v=booth-clear-1` adapter.
No D1 migration or authorization change is required.

**Production rollout, October 8 at 10:12 UTC:** deployed merged main
`2974aad25b3ce73830171e6848c2f4add97418bf` (PR #159) to the `summit-portal`
Worker, version `4d79da8a-1e79-4e03-a362-b72cfb901634`, serving 100% of traffic.
The live `booth-clear-1` adapter and origin lazy module match this revision
byte-for-byte and use the same import version. Anonymous Entry redirects to
staff setup; status, demos and private CSV remain unauthorized. The isolated
recovery page remains available with bounded, server-confirmed reset. No D1
migrations were pending; bindings, staff epoch and cron are unchanged. No live
attendee lookup, reset or email was performed. Close old report tabs and reload
`/booth` before testing on the touchscreen.

Regressions reproduce the old markup failure, cover failed verification/reset
and manual recovery link activation, and require the Worker/lazy import contract.
The local browser verifier reads actual Worker markup rather than substituting
its own: personal/demo clearing, legacy HTML, Finish-to-entry, reset retry,
verification failure and idle clearing return to a usable blank Entry.
Existing visitor scrubbing, server-confirmed reset and fail-closed concealment
remain. No real customer lookup, context mutation or email is used.

### Report selection and preview loading (October 8, deployed)

The report picker retains the previously approved centered outlined **Back to
email lookup** action, including its 120px/45px native touchscreen sizing and
smaller-screen touch minimums. Report and demo selections show a full-screen
**Opening your report...** indicator immediately, with covered controls inert.
Failed selections restore usable controls and an explicit error.

The Worker supplies the same loading treatment in its initial HTML and critical
CSS while the selected report remains concealed. Recovery actions appear only
on failure; legacy recovery markup still works. Report content is revealed
after access confirmation and portrait stylesheet loading, not before.
Stylesheet stalls have a ten-second recovery deadline; expiry/reset still
prevent late reveal. No-JavaScript instructions remain visible.

Finish reserves the preview area with a reduced-motion-aware progress indicator.
Renderer imports now overlap the authorized HTML fetch instead of waiting for
it. With independently delayed 300ms HTML/renderer requests, the same local
cold-Finish probe measured 636ms before and 461ms after; this is a synthetic
measurement, not a production latency claim. Email and clearing stay available
while previews load. No attendee HTML is cached or stored.

The report-adapter version is `booth-loading-1`; Entry uses `booth-final-figma-3`
with the final visual corrections below. The shared
`styles/booth-loading.css` is Worker-bundled and revalidated. The local fixture
replays current Worker concealment/loading markup rather than maintaining a
simplified copy. `test/fixtures/booth-loading-browser.js` checks delayed/failed
selection, verified styled reveal, stable Finish loading, overlapping downloads,
reduced motion and return sizing at 2160/1080/390px. These changes are included in
the 13:48 UTC Worker rollout recorded below.

### Latest three-screen Figma alignment (October 8, deployed)

Aligned the latest [Entry](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=320-136),
[Industry](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=328-112)
and [Finish](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=320-2475)
frames after the designer's final review. All three share the 277px header.
Entry matches the 136px notch, 112px gutters, 54px field/help typography,
light-gray 6px field border, 454 by 120px action and exact exported open-in glyph.
The hero uses the current exported art/glow with the design's clipped image frame.
The staff's **Industry demos** action and disclosed private email tracking remain
intentional additions absent from Figma. The subsequent requested refinement
uses a white background, #505050 text and #8f8f8f outline rather than a dark fill.
The October 9 refinement places it immediately beside **View my report**, with
a 120px native height and a left-aligned second row on narrow screens.
The privacy notice now sits between the email field and actions; the staff
button remains explicitly non-submitting.

The chooser supersedes the older node documented below: white 950 by 165px
cards, 1px black borders, 10px corners, 36px column/54px row gaps and 24px
company labels. It uses the newly exported cart, healthcare and media icons,
plus the seven unchanged industry icons. The centered blue **Try another email**
action is 427 by 120px, verified against the actual Figma instance; the generic
generated component's conflicting width is not used. The availability note is
removed, while the staff signout control and conditional no-match copy remain.
All canonical company/industry labels and routing identities already matched.

Finish retains live, swipeable selected-report excerpts, not the Figma sample
brand or scores. Its 1960 by 752px montage includes the exact exported rainbow
glow, with 1410 by 724px center and 910/853 by 696px side cards. CTAs use the
467/601 by 120px dimensions, 80px gap and 54px email explanation. The Entry and
Finish progress footers match the common 112px gutters and 80px gaps.
Geometry scales by viewport width with mobile/touch minimums and the footer
anchored to the taller 2160 by 3840px touchscreen.

Entry JS/CSS use `booth-final-figma-3`; all revised image assets revalidate and
the new glow is Worker-bundled. This branch incorporates main's activity-based
15-minute session renewal without weakening report concealment/loading gates.
`booth-final-design-browser.js` and the updated industry verifier compare native
geometry within one pixel; the original report/loading/privacy journeys remain.
The production rollout is recorded below.

The production packaging check must use Wrangler itself, not only Vitest's
text-asset importer. `styles/booth-loading.css` is explicitly a Wrangler Text
module; otherwise esbuild exports an empty CSS-module object and the loader
endpoint/report injection contain `[object Object]`. The shell regression now
builds the real summit bundle and compares its loading CSS asset to the source.

**Production rollout, October 8 at 13:48 UTC:** fast-forwarded this worktree to
merged main `49309aeba5918b6e80f002121eb8144220a10afc` (PR #163).
The first deployment exposed the missing loading-CSS Text rule in the live
asset comparison. Corrected it in `261d9592897e00e2d1680a768cc17f2fd3b344db`,
pushed to `josec-adobe-booth-loading` for follow-up merge, and redeployed
`summit-portal`. Final version `d7fe9620-1e83-4354-825b-bd8292efd450` serves
100% of traffic, superseding intermediate version
`9a905781-f270-4d24-94c2-e0e93bd97f8c`.
Live runtime/CSS/artwork hashes, including the loading stylesheet, match source;
the unauthenticated staff gate remains intact. No customer lookup or email was
performed. Close old report tabs and reload the actual booth before use.

### October 9 entry refinement (deployed)

The current Figma registration label is one sentence above the input, with no
duplicated help line below. The unchanged 90-day tracking/no-sales-contact
disclosure moves below the field and above both actions, with 30px lighter
gray portrait text and a blue underlined Privacy Policy link. Native portrait
positions follow the updated `320:136` frame, not the preceding form spacing.
The link retains Adobe's global policy URL; notice version/consent semantics
are unchanged. Small viewports retain readable contrast and wrapping.

Entry also follows the new `401:144` 2048 x 2732 stacked-art portrait and
`351:1522` 2732 x 2048 landscape frames. The compact 3:4 portrait selects below
2100px; landscape selects at aspect ratio at least 1. Both scale their own
design units from the existing 1000px desktop boundary. The layout keeps all
controls in view at the three designed resolutions and at 2160 x 3840,
with the existing half-size/mobile fallbacks. Frame-specific changes apply
only while Entry is visible, preserving Industry/picker/Finish layouts.
The exact exported glows are committed and Worker-bundled; the webpage image
bytes were already identical. Two intentional Figma corrections preserve usability:
the compact portrait field respects both gutters rather than overflowing the right
edge, and the landscape policy link remains visible instead of white on white.
Local geometry/typography checks match the designed content positions within
one pixel, with adjacent touch-sized demos and unchanged Finish behavior.
This ships with the portrait report-layout fixes in the 14:38 UTC Worker
rollout recorded above.

### Final Figma industry chooser (October 8, deployed)

Implemented [Screen 3 Choose an industry](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=320-3714).
The 2160 × 2881 reference has a 277px header, 112px body gutters, two columns
of 928 × 181px light-gray cards with the ten exact exported 64px industry icons,
and a centered 489 × 120px outlined return button. The chooser alone replaces
the progress footer with the availability note and designed staff signout label.
It scales to the 2160 × 3840 touchscreen, retains touch-size minimums at
1080 × 1920, and uses one column on mobile.

The missing-email introduction appears only after a confirmed no-match;
the staff shortcut instead says to explore an industry example without making
a false claim about an email. Canonical catalogue names, report destinations,
selection/view tracking, confirmed clearing and authorization are unchanged.
Industry labels use the already-loaded Adobe Clean Bold rather than incorrectly
substituting the kit's Display Black for an unavailable Display Bold weight.
The existing canonical **Automotive** spelling is retained.
Entry JS/CSS use `booth-industry-figma-1`; all ten icons are Worker-bundled.
The synthetic browser verifier checks native Figma geometry within one pixel,
loaded icons, every industry, touch profiles and reset/history privacy.
No migration is needed. The same rollout includes the Finish preview bar fix.

**Production rollout, October 8 at 11:41 UTC:** deployed merged main
`aabdd0a92e9da6760dbb6fd6995ece3397c2dc8d` (PR #160) to `summit-portal`,
version `025e07bc-95e2-4e78-9a9b-be865998f32c`, serving 100% of traffic.
Live Entry JS/CSS, the preview runtime/helper, all ten industry SVGs, the
report adapter and origin lazy module match merged source byte-for-byte.
Changed assets revalidate; anonymous Entry redirects to staff setup and
status, demos and private CSV remain unauthorized. The bounded manual recovery
page remains available. No D1 migrations were pending; bindings, staff epoch
and cron are unchanged. No live attendee lookup, reset or email was performed.
Close old report tabs and reload `/booth` on the touchscreen.

### Finish preview chart fills (October 8, deployed)

The static LLM visibility preview now applies the completed `rav-animate` chart
state. Previously, the real data percentages were present but CSS kept fills at
zero width because previews intentionally omit the normal report's scroll
observer. Competitor and platform bars preserve their authored values, relative
widths and colors; genuine zero scores stay empty. Ordinary report animations
are unchanged. The preview imports `rav-core.js?v=booth-preview-bars-1`, and the
Worker revalidates both the preview runtime and visibility helper with `no-cache`.
This correction is included in the verified production rollout above.

### Industry demo fallback and fresh booth requests (October 7 historical)

Entry now offers quiet **Staff: show an industry demo** and **Request my report**
actions. A genuine lookup 404 with `code: no_report` offers a demo, a report request
or another email; lookup outages remain explicit failures, not false no-matches.
The industry chooser exposes all ten approved companies from the single Worker
catalogue in `src/booth-demos.js` and opens their existing public example reports.

At that time, demo/request contexts were separate, staff-bound, ten-minute modes with no visitor
email, candidate list or delivery state. Switching modes clears previous visitor
access while preserving existing identified lookup history and its outbox retry.
Demos have persistent **Example report** labeling, **Change industry**,
**Request my report** and **Clear** controls, never a personal Finish/email action
or personal report-view event. Public documents receive these controls only on
the exact selected path of a live, initialized booth device. Ordinary public
visitors and protected customer report authorization remain unchanged.

Requests open the existing `/request-report` in the same tab, without email,
company or consent prefill. The confirmed kiosk profile uses a single-column
form: native 2160 × 3840 fields have 64px text and 128px touch targets;
1080px-wide fields retain 32px text and 76px targets even with a reduced keyboard
viewport. The existing endpoint, Turnstile, required fields, optional details,
idempotency and explicit sales-contact consent remain. A successful submission
offers **Finish and clear this screen**; reset, pagehide/history recovery,
fifteen-minute inactivity and server expiry remove visitor fields. Input/change
events renew inactivity for virtual keyboards. Failed verification removes the
form and shows recovery; failed clearing hides visitor content and permits retry.

Merged [#152](https://github.com/aemsites/summit-portal/pull/152) also contains the
carousel PDF-click fix documented below. Local browser checks exercise all ten demos, no-match/outage distinction,
fresh form validation/consent, synthetic completion, inactivity/history privacy,
failed verification and the existing personal report/Finish journey. Form/chooser
checks cover native portrait, 1080 × 1920 and mobile, plus a keyboard-reduced form.
Verification passed 388 Worker tests (one existing skip), 212 frontend tests
and changed-file ESLint/Stylelint. After explicit deployment approval, merged
main `f9d7c454eb350d36d6de0e7e3605df1bcdb046ce` was deployed on October 7 as
Worker **`10608171-3483-4835-95ef-4e290b4ac677`**, serving **100%** of traffic.
Live booth/runtime control modules and portrait form CSS match merged source.
Anonymous `/booth` still redirects to staff setup; catalogue and status return
401. Existing KV/D1 bindings, staff epoch, secrets and temporary timing
diagnostics are unchanged. Close old report documents and reload `/booth` to
load the new flow. Real Turnstile/submission and physical kiosk rehearsal remain
rollout gates. See [booth access](docs/implementations/booth-access/README.md#industry-demo-and-report-request-recovery).

### October 7 Finish 6 production rollout

**Touchscreen follow-up:** Jose confirmed that the placeholder three-part
footer progress bar should stay removed. The real Finish step badge remains.
Entry demo/request and recovery/list request/back actions are now separate
outlined neutral buttons, not small underlined links. Native targets are
approximately **130px high with 52px type**, fallback targets at least **72px
with 26px type**, and mobile targets at least **64px with 22px type**.
Two equal columns on desktop become a full-width stack on mobile; visible
spacing, focus rings and a neutral hover state distinguish each action while
keeping report lookup primary. Actions and consent behavior are unchanged.

**Entry review corrections:** the privacy notice is shortened and visually
quieter, while preserving Adobe's email/activity recording, booth-measurement
purpose, 90-day retention, no implied sales-contact request and Privacy Policy
link. It remains visible beside the lookup action and accessible to assistive
technology. The local fixture no longer opens a sample report for every email:
only `visitor@example.test` matches, any other email produces the no-report
warning, and `service-error@example.test` still simulates an outage.
Industry selection remains explicit after the warning; no demo opens
automatically. This changes local fixtures, not production CUG matching.

The current branch replaces Finish 5 with
[Screen 2_Finish_version 6](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=244-579).
Its **1950 × 725px** montage shows the selected report's LLM visibility
(visibility/citations, Competitive landscape and Platform visibility), hero
plus four summary metrics, and first Your briefing / Executive overview slide.
All three excerpts remain visible; horizontal swipes, side taps and keyboard
navigation rotate the foreground without another request. Static shared
builders reuse real report content, not the Figma sample images. Inner report
controls are inert, chart labels are escaped, and reduced motion is supported.
The front excerpt is **1411 × 724px**, with fixed framing and a two-line overview
heading. Missing sections have explicit messages; unsupported heroes retain
retry. The single authorized no-store fetch, expiry/abort/revision guards and
reset/pagehide privacy clearing remain.

Version 6 centers the **STEP 03 OF 03** badge and blue **Email my report** pill,
uses the exact exported Open In icon, then a gray **Prefer to meet later?**
informational panel and smaller dark reset pill. At Jose's direction there is
**no Please contact me action or contact-interest Simple Analytics event**.
The retired contact route returns 404, including direct actor calls.
Historical first-party contact records/outbox entries remain private and retain
their original 90-day lifetime; replay no longer sends anonymous contact counts.
Search/view/email do not imply contact consent. The separate public request-form
consent behavior is unchanged. Mock toolbar and placeholder footer progress
remain omitted; the static Finish step badge now follows the approved design.

Entry 3 is unchanged. The exact-dimension local reviewer at
`http://localhost:3000/` includes native **2160 × 3840**, reference **2160 × 2881**
and fallback **1080 × 1920** sizes. Following explicit approval, merged
[#153](https://github.com/aemsites/summit-portal/pull/153), main `b53db04`,
was deployed on October 7 at 15:31 UTC as Worker
**`baeeaccd-e9b2-4a4e-bdb4-5068491316cb`**, serving **100%** of traffic.
Live Finish 6 runtime, preview renderers, styles and icon match merged source.
Anonymous `/booth` retains its staff-login redirect; status and demo catalogue
retain 401 responses. Reload `/booth` and reopen the report to load the new
version; existing tabs do not hot-reload. Authenticated email delivery and
physical kiosk rehearsal remain unverified. See [current booth flow](docs/implementations/booth-access/README.md#october-7-fixed-entry-3--finish-6).

### October 7 initial approved Figma booth implementation (historical Finish 5)

The initial booth rollout implemented the designer's
[Final Design](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=5-2)
as fixed [Entry 3](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=92-648)
and [Finish 5](https://www.figma.com/design/D8EQjOoLp0gRdZoIMk1SEj/Adobe-Brand-Visibility-UI?node-id=209-2214).
Legacy `entry`/`finish` URL settings no longer select or propagate variants.
Entry keeps the website/glow artwork in native Figma coordinates and the
rounded white email surface; there is no artwork rotation. Adobe Clean Display
Black loads through Adobe's `hah7vzn` Typekit kit while body text retains
`pbq1nqa`; actions use Spectrum blue pills and the exported arrow.
The 2160 × 2881 reference composition scales from 1000px; taller 2160 × 3840
displays add white space, while mobile stacks the hero and uses two metric columns.

**Actual-report preview:** `scripts/booth-preview.js` makes one same-origin,
`no-store` GET of the exact server `selectedPath` after returning from the report.
Full-page navigation does not retain the previous report DOM. Finish is a
client-side view, so the valid server context remains in `report` state and the
existing exact-path authorization permits this request. No new endpoint,
email lookup, report discovery, generation, iframe or exported preview image
is used. Narrow sanitized extraction supplies the existing insight-hero and
dark-stat builders with the report's real title, illustration, metadata and values.
The preview is read-only and static: no links, metric controls, typing or number
animations, report scripts, portal chrome or relocated footer.
Shared builder defaults remain unchanged on ordinary reports.

The preview stays **above Email my report**, as Jose explicitly chose. Its native
width is 1950px, with 552.5px hero / 447.65px metric-strip minimum heights and
26px corners; real report text can increase its height rather than being clipped.
Loading, explicit failure and Retry preview states do not disable email/contact
actions. Missing metrics are identified rather than fabricated. Requests are
aborted/revision-guarded and preview content cleared on reset, pagehide and expiry,
without storing attendee report HTML in local/session storage. Hero/stat module
imports use `?v=booth-preview-1` to avoid previously cached versions without the
new named exports.

Approved production differences: no mock preview toolbar, screen switcher,
step badges or placeholder progress; canonical report naming, business-email
identification, accessible Adobe attribution, 90-day privacy notices, separate
**Please contact me** consent and confirmed server reset remain intact.
The tagline/exported Finish illustrations and **Talk through your report here**
section are removed. **Prefer to meet later?** remains as a single full-width
contact panel. At Jose's request, the delivery/privacy sentence beneath
**Email my report** is removed; the business-address hint, Entry activity notice
and separate contact-consent notice remain. **Finish and clear this screen** is reset-only.
The Worker bundles only the arrow, website illustration and website glow from
`img/booth/`, plus the shared renderer modules using Text/Data rules. Deploy the
updated Worker separately; local implementation does not imply deployment or
real email delivery. The legacy review/export prototype is unchanged.

**Production Worker rollout, October 7:** deployed merged main `0386931`
([#150](https://github.com/aemsites/summit-portal/pull/150)) to `summit-portal`
with `--env summit`, version `16ecfbdb-877b-46af-9bf6-21401751509d`, at
`https://act.aem.now`. The deployment is active at 100%; live preview-module,
stylesheet and both shared-renderer hashes match merged source. Anonymous
`/booth` still redirects to staff login and `/auth/booth/status` returns 401.
Existing D1 migrations are current; KV/D1 bindings, staff epoch and hourly purge
remain unchanged. Full Worker regression: 333 passed, one existing skip.
No customer lookup, report send or contact request was performed during rollout.
Previous rollback version: `8983a8ec-97ff-4de9-a59c-f1560839a046`.
Reload the live booth and reopen reports; already-open documents do not hot-reload.

**October 7 production latency investigation (not a runtime fix):** the supplied
multi-report HAR measures lookup at 11.730s, select at 9.157s and Finish status at
5.055s, almost entirely waiting for server responses. The report document and
Finish preview take 163ms and 168ms respectively. There is no HTTP redirect to
Entry on the Finish transition. A local delayed-status reproduction confirms
that the default visible Welcome panel remains onscreen until initial status
selects Finish; a neutral initial checking state is needed, without displaying
unverified attendee content.

Lookup and selection each freshly fetch all three private datasets; these
fetches already run in parallel. Both also await identified D1 activity export
after persisting the Durable Object outbox. Staff JWT verification is local;
anonymous analytics runs through `waitUntil`, not the response-critical promise.
Synthetic real-handler probes independently confirm origin/D1 delay propagation,
status's KV-read dependency and status queuing behind an in-flight report-view
action. The HAR does not contain that view request, so this queue mechanism is
not yet proven to explain its specific slow status response. Discovery also
rescans CUG entries per report: synthetic 4,000/10,000-row datasets take roughly
0.4s/2.3s locally with no injected network delay, not measured production CPU time.
Production queue, storage, dataset-fetch and matching timings remain unknown;
stage-level instrumentation is required before attributing the observed seconds
or selecting a backend optimization. No authorization freshness, expiry/reset,
outbox failure behavior or production code was changed during this investigation.

**Follow-up diagnostics and initial loading state (deployed October 7):**
the shell now starts with all attendee panels hidden and a visible
**Checking this booth...** status, including before module execution. Initial
status selects the authorized screen; failures retain staff/retry recovery
without exposing an unverified Finish. The Worker adds request-local
`Server-Timing` for staff verification, coordinator round trip/application queue,
actor execution/storage, KV, per-dataset fetch/body reads and D1 export.
Fixed labels and numeric dataset row counts contain no emails, report paths,
cookies or identifiers; 401 responses omit diagnostics. The
`BOOTH_TIMING_ENABLED` flag defaults off and is temporarily enabled in the summit
deployment configuration, to be disabled after the production capture.
Cloudflare clocks only advance on I/O: CPU matching is explicitly labelled
unavailable, not reported as zero cost. I/O spans may include preceding CPU work,
and parallel/nested spans must not be summed. Local profiling and production
CPU observations are needed alongside the next HAR. Authorization, serial
execution, expiry/reset, outbox export and mail/contact behavior remain unchanged.
Deployed source commit `3a5dab3` with `--env summit`, version
`7874a428-b9f9-40b2-83c0-1db759b72cdd`, active at 100%.
The live booth-script hash matches committed source; anonymous booth access
still redirects to staff setup, and anonymous status remains 401 with no timing
header. Previous rollback version: `16ecfbdb-877b-46af-9bf6-21401751509d`.
The follow-up authenticated HAR is analyzed below; direct production CPU timing
remains unavailable.
No live customer lookup, email send or contact request was performed during
rollout verification.

**Second production HAR, October 7:** the instrumented multi-report flow measures
lookup at 6.482s, selection at 4.796s and Finish status at 2.842s. Fresh dataset
response-header fetches take 15-79ms each, with body spans of 4-16ms; KV reads
take 5-6ms. The snapshots contain 9,989 index rows, 9,258 CUG rows and 10,281
mapping rows. Lookup's first I/O after matching is labelled KV write (5.486s);
selection's first I/O after matching is labelled D1 export (4.394s). Because
the runtime clock is frozen during matching, those figures cannot be treated
as isolated KV/D1 service latency. Local CPU profiling of the real discovery
code with synthetic 10,000-row sheets measures 2.423s and identifies the linear
`matchSheetGroups` search as the dominant CPU hotspot. Repeated report-by-rule
scanning is the leading explanation; production CPU time is not directly measured.
Finish's actor execution is only 6ms versus a 2.781s round trip. Its reported
application queue span (3.886s) exceeds that round trip and is not a literal
elapsed duration; runtime-clock limitations prevent precise queue attribution.
The HAR again lacks a view POST, so the blocking operation remains unconfirmed.
The proposed fix is a per-fresh-snapshot CUG lookup index preserving longest
scope and exact/glob tie behavior, not authorization caching or weaker
revalidation. No additional runtime change or deployment has been made from
this capture.

**October 7 request-local CUG optimization:**
booth discovery now builds a prefix `Map` once from each fresh CUG snapshot and
looks up only the current report path's prefixes. Longest scope, authored
exact/glob tie order, duplicate precedence and narrower restrictions remain
equivalent to the unchanged linear matcher. Fresh parallel dataset loading,
independent mapping checks, authorized alias selection, coordinator serialization
and awaited activity export are unchanged; there is no cross-request permission
cache or Entry preloading. Ordinary report CUG matching is untouched.

The real lookup/selection regression failed before the fix with 500,500 rule-prefix reads
for 1,000 reports/rules (budget: 2,000), then passed with the index. Matcher
equivalence includes 2,600 seeded path checks and explicit edge cases; fresh
revocation/regrant and the full Worker suite pass (366 tests, one existing skip).
The unchanged synthetic, no-network discovery harness measures 10,000 rows per
sheet at 2,337ms before versus 30ms after this change; 1,000/4,000-row cases fall
from 41/386ms to 9/18ms. A separate local 10,000-rule measurement builds the index
in 1.15ms with approximately 838KiB additional retained heap. These are synthetic
Node measurements, not production guarantees. Changed-file ESLint and the
summit deployment dry-run pass. The production rollout is recorded below;
a new live HAR is still needed, and Finish queue attribution remains unresolved.

The same synthetic harness also runs the real handler/coordinator flow against
10,000-row sheets: lookup 24ms, selection 25ms and status below 1ms, each within
a local-only 1s diagnostic budget. All I/O is mocked and only three reports are
authorized; these numbers do not include real edge transport or service latency.
An isolated-browser synthetic Entry -> report -> Finish check at 2160 x 3840
also passes, with the native preview visible and no horizontal overflow. This
UI fixture does not execute the production Worker or measure its latency.

**Production indexed-matching rollout, October 7:** deployed merged main
`78c4bd1` ([#151](https://github.com/aemsites/summit-portal/pull/151)) with
`--env summit`, version `4a6291d9-6437-46c3-9e89-9eca1ee8f906`, at
`https://act.aem.now`. The deployment is active at 100%; the live bundled
booth-script hash matches merged source. Anonymous `/booth` redirects to staff
login and `/auth/booth/status` remains 401 without diagnostic headers.
Bindings, staff epoch, hourly purge and activity-export behavior are unchanged.
Timing diagnostics remain enabled for the before/after HAR comparison; disable
them and redeploy once those captures are complete. No real customer lookup,
email send or contact request was performed during rollout verification.
Immediate rollback version: `7874a428-b9f9-40b2-83c0-1db759b72cdd`.
Reload the live booth and capture lookup, selection, report viewing and Finish
with Preserve log; local timing improvements do not establish live latency.

**October 7 design review:** Rosie explicitly selected **Entry 3** in the
[Figma comment notification](https://outlook.office365.com/owa/?ItemID=AAkALgAAAAAAHYQDEapmEc2byACqAC%2FEWg0AkZKfnox9bkCk%2FxUI0FD3PwAHB%2B1wJwAA&exvsurl=1&viewmodel=ReadMessageItem).
Its hero and form are unchanged from the October 6 native Figma reference;
pixel differences are confined to upper-right prototype controls.
[Sara/Rosie's direction](https://outlook.office365.com/owa/?ItemID=AAkALgAAAAAAHYQDEapmEc2byACqAC%2FEWg0AkZKfnox9bkCk%2FxUI0FD3PwAHB%2B1wKQAA&exvsurl=1&viewmodel=ReadMessageItem)
requested removal of the tagline, prominent email action and a generic/blank
preview. Jose subsequently approved **Finish 5**, explicitly chose the actual
selected report instead of a generic example, kept the preview above the CTA,
and confirmed removal of the talk-through guidance. These user decisions govern
the implementation. Comment coverage remains limited to retrieved notifications,
not complete native Figma comment-resolution or version history.

**Local Windows 11 touchscreen simulator:** run `npm run preview:touchscreen`
and open the printed localhost URL (default **3001**, automatically tries the
next free port without stopping existing services). `-- --port 3010` selects an
explicit validated port. It extends the existing `test/fixtures/booth-touchscreen`
workbench, not a production route. The actual Entry/report/picker/industry/Finish
modules run against synthetic local data and fake sends/resets only. Requests
and contact controls remain retired. `visitor@example.test` opens one private
example; `multi@example.test` opens the picker; arbitrary other addresses return
no-match; `service-error@example.test` models an outage.

The confirmed device is a **40-inch, 2160 × 3840 physical-pixel Windows 11**
screen. Assumed 100%/125%/150%/200%/250% device scaling selects actual resting CSS
viewports 2160 × 3840, 1728 × 3072, 1440 × 2560, 1080 × 1920 and 864 × 1536.
250% explicitly warns that the existing large-touch profile is inactive.
Fit/fill-width/1:1 separately magnify the preview; host DPR/browser zoom are
not emulated. The adjustable schematic QWERTY email keyboard opens on editable
focus/retap and accepts clickable keys and physical typing. **Hide & restore**
ends editing (explicit blur), keeps the entered text and restores the pre-edit
scroll position. A separate **Diagnostic: dismiss without blur** preserves focus.
Scenarios cover unreported overlay, actual iframe layout shrink and a
clearly synthetic VirtualKeyboard geometry API. A blocking local-only pre-init
hook advertises one touch point inside the opted-in frame before production
helpers mount, reattaching on navigation with bounded listeners. It does not
force overlaysContent or patch the product's keyboard reserve. Changing scaling/scenario
ends editing; plain magnification does not.

The operator panel measures route, inner viewport, focused field/label/action
bounds, usable rectangle and the product's keyboard class/inset. It exposes,
rather than clears, retained fallback space after **unreported** dismissal.
The fake fixture cookie expires after one day; local activity renews
the server's inactivity deadline. All sample state disappears on server restart.
All industry reports reuse synthetic content. `preview:booth` retains
the existing layout-only server on 3000; unopted direct pages do not receive
touch/API facades, and non-preview APIs still return 503. `test/` is excluded
from delivery by `.hlxignore`; no root `.assetsignore` exists. See the
[one-command guide and real-device checklist](docs/implementations/booth-access/README.md#local-windows-11-touchscreen-simulator).
This cannot certify native Windows keyboard layout/policy, Edge compatibility,
coarse-pointer CSS/touch/pinch behavior, standing reach, screen readers,
performance, real authentication/Turnstile, delivery or kiosk lockdown.

**Simulator verification (October 8, local only):** 125 targeted booth,
keyboard, adapter and preview unit tests plus four Node server isolation/port
tests pass with changed-file ESLint/Stylelint. The new interactive Playwright
verifier checks on-screen and physical typing/input events, field/label/action
coverage, five scaling presets, resize/geometry dismissal with focus retained,
overlay-reserve warnings, navigation/fake send/reset, small-host controls,
independent magnification, adjustable height and visible foreign-origin errors.
Existing keyboard, personal-report, ten-demo and Entry/report recovery browser
verifiers also pass with fresh foreground contexts.

**Touchscreen interaction corrections (October 8, branch only):** reproduced
and corrected two production helper defects: top-aligning the label on every
needed scroll, and losing the first held submit tap when blur collapsed scroll
space between pointerdown/up. The helper now scrolls the minimum needed for the
label, email/help and primary action; submit pointerdown retains editing focus
until the ordinary native click/validated form submission. It does not submit
on pointerdown or add another submit handler. Entry imports the revised helper
as `?v=booth-keyboard-scroll-1`; Worker asset revalidation stays intact.
Valid on-screen Enter already used the same native form; name-only/invalid
emails remain blocked by browser validation.

The broken demos were **local fixture rendering**, not evidence of broken
production reports: the fixture loaded booth shell CSS, partially built only
hero/stats, and left AI visibility/carousel authored rows undecorated. It now
uses report styles, normal section/block wrappers and the real block builders,
including six synthetic chart bars and three working briefing tabs. No fake
PDF download is offered. The intentionally extended fixture scroll range is
labelled. The actual-click regression was observed red before correction;
it covers all five scaling presets in overlay/resize/geometry modes, wheel
scrolling while typing, Hide/reopen, native validity, one lookup per held
submit click, and framed/direct report decoration. Unreported native dismissal
without blur/viewport/geometry signals remains unknowable; the diagnostic
exposes it rather than inventing a signal. Native Windows acceptance is still
required. This follow-up is authorized for branch push/compare review, **not
deployment or a PR**.

The branch incorporates main through `d2752a6` (final Figma/loading,
fifteen-minute activity renewal, scaled Entry seam and compact report controls),
preserving the new session module and Worker concealment/loading markup. The
simulator injects its pre-init hook only after awaiting the fixture's current
report wrapper, not into a Promise. Asset-list merge conflicts retain current
upstream shell/adapter versions alongside the revised keyboard helper version.

**Post-integration verification:** 161 targeted frontend tests, four local
server tests and 128 Worker booth/shell/history tests pass. Changed-file
ESLint/Stylelint and whitespace checks pass. Real-browser verification covers
the 15-scenario interaction matrix, on-screen Enter in all three modes, physical
Enter, invalid-email blocking, single-line scores, all ten decorated demos,
personal/picker/Finish/send/reset, retained-focus diagnostics, recovery, loading
and final Figma geometry, plus the compact-controls/scaled-seam verifier.
No page/console errors or missing assets occurred in
the interaction matrix. Repo-wide `npm run lint` still fails on unrelated
existing code (1,385 errors/243 warnings); the unchanged footer failure was
confirmed directly against main. This branch does not repair that baseline.

## Project Structure

```
├── blocks/                    # Block implementations (JS + CSS per block)
│   ├── header/                # Site header with nav, help icon, dark mode toggle
│   ├── footer/                # Site footer with copyright + legal links
│   ├── report-hero/           # Hero greeting with brand badge and decorative SVG
│   ├── report-stats/          # Metric cards with gauges and trend badges
│   ├── report-carousel/       # Tabbed carousel with SVG charts and findings
│   └── report-download/       # Download CTA with PDF card preview
├── content/                   # Authored content (served by AEM CLI)
│   ├── index.plain.html       # The report page
│   ├── nav.plain.html         # Header navigation content
│   └── footer.plain.html      # Footer content
├── img/                       # Static assets (SVGs, icons, logos)
├── styles/
│   └── styles.css             # Global styles with design tokens
├── scripts/
│   ├── ak.js                  # Core framework (NEVER MODIFY)
│   ├── scripts.js             # Page initialization
│   ├── lazy.js                # Post-LCP loading (footer, sidekick)
│   └── postlcp.js             # Header loading
```

## Blocks

### report-hero (insight variant)
Full-width red banner with a personalized greeting ("Hello, Erika!"), a site description, a brand badge linking to the customer's site (with favicon), and a site screenshot. Features a typing animation on the heading and a decorative SVG background. The screenshot is hidden on mobile.

### report-stats (dark variant)
A horizontal strip of four metric cards on a black background. Each card shows a KPI label, animated count-up value, a color-coded trend badge (positive/negative/critical/optimal), and a description. The performance score card includes an SVG semicircle speedometer; the red fill arc and needle are animated with geometry suited to a ≤180° sweep (selectors `.rs-gauge-fill` / `.rs-gauge-needle` when present). **Experiment:** `.report-stats.dark` pins light-theme colors (`color-scheme: light` + fixed values) so the hero KPI strip stays black with white type regardless of the page color theme toggle.

On insight/Cannes pages, the light **Search performance** block renders the shared `.rav-stats` strip (same markup and CSS as **report-ai-visibility**): sentence-case labels, large values, sublabel descriptions, and a bottom hairline — laid out in a **2×2 grid** (AI visibility keeps 3-across). Severity (`poor` / `good` / `warning`) tints the value only. The strip is a direct child of `.report-stats`; relocated “How to act” / data-source footers sit in a sibling `.rav-panels-outer` below. Summit pages keep the legacy `.rs-grid` card layout.

### report-carousel
A tabbed carousel with three persona views — Executive overview, Marketer insights, and IT/Engineering learnings. Each tab contains multiple slides with a "Top insight" callout and an SVG data visualization (column charts, line charts, donut charts, horizontal bars, stacked bars, big figures, metric strips, or recommendation lists). Includes dot navigation, prev/next arrows, and a slide counter. `bigfigure` accepts the documented single pipe-delimited row (`value | unit | label`) as well as the legacy three-`<p>` form — the renderer reads the pipe parts first so the documented form (what the DIH template emits) doesn't drop the unit/context. Slides use `min-height` (not a fixed `height`) so tall content like a 3-item `recommendationlist` grows to fit instead of clipping; on mobile the `.rc-slide-visual` 300px height cap applies only to SVG charts, not to text-content visuals (`recommendationlist`/`metricstrip`), which must grow.

**Swipe navigation:** primary touch/pen horizontal swipes advance or reverse slides within the selected tab, including the three-pillars overview. Vertical scrolling, pinch zoom and interactive links remain available. Single-slide navigation is a no-op, and delayed exit animations check the current tab/slide before hiding a node, preventing blank content after rapid back-and-forth navigation.

**PDF activation:** Simple Analytics auto-events can decorate the authored PDF link before the carousel initializes, adding an inline `return false` handler. Previously both cloned download buttons inherited that cancellation, then changed to `_blank`; analytics recorded the event but neither native navigation nor its callback opened the PDF. Both clones now preserve the inherited handler as a normal click listener, ignoring its stale return value while retaining tracking and explicit `event.preventDefault()`. PDF URLs, authorization, disabled/unavailable states and new-tab behavior are unchanged. Browser regressions cover both analytics load orders and both buttons; native mouse, Enter and touch activation were confirmed with the actual auto-events script at 2160×3840, including a tracking callback that never completes. The authenticated Amundi production example could not be retested because it redirects to sign-in. This frontend fix was merged in #152; its live module matches merged source after code sync. It does not require a Worker deployment.

### report-download
A split layout with a heading, description, and download CTA on the left, and an interactive PDF card preview on the right. The card has a red patterned background, the report title, and hover effects. Shows metadata (last updated date, page count). PDF title text is resolved from the block row markup (including nested links).

### report-ai-visibility
Summit “LLM visibility” / “Performance insights” experience: stat cards, platform coverage pills, side-by-side comparison panels with charts (horizontal bars, platform bars, score tables, big figures). Horizontal bars support count vs percent display (authoring flags `|percent` / `|count`, or inferred share-style totals), and can show platform favicons when labels match known brands. Gap, key insight, and CTA rows render below the panels; the CTA copies from the authored block cells. An empty shell section next to the block hosts the nested **report-scores** page-performance cards (no extra grid padding in that shell). `.rav-panels-outer` stacks its `.rav-panels` cards in a flex column (`gap: 8px`); a lone `.rav-panel` inside `.rav-panels` (e.g. Key findings) uses a full-width flex column on desktop instead of a centered half-track. On Cannes pages, the section-authored “How to act” **report-callout** and “Data source: …” line are relocated into each section’s primary widget footer (inside `.rav-panels-outer` for AI Visibility, Search performance, and Performance insights). Relocated `.report-callout` and `.default-content` footers inside `.rav-panels-outer` share `margin: 8px 0 0` (callouts override to `20px` top). `.default-content` lays out a 28×28px Semrush SVG (`.cannes-source-logo`, no wrapper) and source line in a flex row (`align-items: center`, `gap: 12px`); the SVG is a sibling of `.cannes-source`, not nested inside it, and the source line uses `line-height: 28px` so it vertically centers with the icon. Horizontal inset uses `--rpt-widget-inset` in `cobrand.css` for most widget footers; in the Performance insights empty shell (`.rav-empty-shell`), relocated footers stay edge-to-edge (`padding-inline: 0`) alongside nested **report-scores** cards. Relocation runs per-block during decoration and again via `relocateAllSectionFooters()` from `lazy.js` (`relocate-section-footer.js`).

### report-scores
Page performance cards (URL, score meter, metrics) used inside the AI visibility performance shell and elsewhere. Card grid and meters are scoped under `.report-scores`. The grid is `repeat(2, 1fr)` on desktop for multi-page reports; when a report has a single card (e.g. Cannes' one mobile-experience card) the Cannes scope collapses it to one column so it fills the shared column instead of sitting at half-width.

Each tested page shows its complete URL from `.rsc-page-name a.href`, including protocol, query and fragment, as a wrapping new-tab link rather than shortened or ellipsized text. Pages without a URL do not gain a placeholder link. Booth analysis disclosures keep this link visible even while closed; that adapter change also needs an approved Worker asset deployment.

Shared section-footer relocation waits for a direct decorated `.rsc-grid` before accepting `report-scores` as a footer host. Until then its direct `<div>` children are authored page rows. This prevents parallel callout/lazy relocation from being parsed as an extra performance page; the scores decorator's existing post-init scheduler then relocates authentic callout and data-source nodes idempotently.

### report-callout
Icon + text insight bar (`.neutral` and `.cta` variants). Adjacent callouts authored in the same `.block-content` use a consistent `16px` vertical gap. The staff dashboard's `.report-requests` variant is a semantic announcement with an authored status label, heading/body, and action cell: **Open report requests** is the primary internal action and **View public request form** is the secondary action. Its body documents the seller workflow and links to Digital Insights: find the customer request, generate the report, then return to the dashboard to send the customer their magic link. It stacks edge-to-edge on mobile and becomes a restrained two-column editorial banner at 1000px. Default `.rcl-bar` uses a subtle red-tinted background with no left accent border. The hero KPI strip (`.report-stats.dark > .rpt-widget-footer`) uses a transparent bar with `28px 32px` padding so it reads as inline copy below the dark stats row, not a card — other relocated section footers and CTAs keep their card treatment. The hero Brand Visibility teaser (`.section.rcl-pre-briefing`) uses `.rcl-bar--bv-hero` inside a minimal section shell. The closing `.cta` unwraps to `main > .rcl-bar.rcl-bar--bv-hero.rcl-closing-briefing`, inserted directly after the Performance insights section — no `.section` / `.block-content` / `.report-callout` wrappers. Both match Figma frame `4620:329386` — white `#fff` background + `#292929` copy on light theme, `#262626` background + white copy on dark; separate light/dark Adobe+Semrush lockups (`bv-hero-logo-light.svg` / `bv-hero-logo-dark.svg`) swap with the page theme toggle; decorative mark is Adobe red (`#EB1000`) in both themes. The decorator unwraps a sole wrapping `<p>` from the authored cell before placing the text inside `.rcl-text` — nesting a `<p>` inside `<p class="rcl-text">` is invalid HTML and the browser would split it, leaving `.rcl-text` empty (with `flex-grow:1`) and the real text in a stray sibling, breaking the bar layout. On insight pages, the hero-section `.cta` (Brand Visibility teaser) is relocated into its own `.section.rcl-pre-briefing` immediately above the "Your briefing" section; the closing `.cta` at the page bottom is left in place. Both BV banners get the **"Adobe Brand Visibility"** product name auto-hyperlinked to `https://business.adobe.com/products/brand-visibility.html` (wrapping any authored `<strong>`; idempotent — skipped if already linked). The decorator also appends a `Let's talk →` CTA (`a.rcl-cta`) **only when the authored copy has no link of its own AND the report has a recognized owner** — so an owned hero/pre-briefing teaser (which authors no CTA) gains one matching the closing banner, while the closing banner keeps its single authored CTA with no duplicate. The CTA email is owner-driven: `getBvCtaHref()` resolves the mailbox from the report's **`bv-cta-source`** (`adobe` → `eecannes@adobe.com`, `semrush` → `CannesVilla@Semrush.com`, in the `BV_CTA_EMAILS` map). **There is no default mailbox**: a report with no `bv-cta-source` (or an unrecognized value) shows **no email CTA at all** — `getBvCtaHref()` returns `null`, the hero CTA is not appended, and `retargetAuthoredCta()` *removes* the closing banner's authored mailto anchor entirely (e.g. Sydney Summit reports, which must not link to a Cannes mailbox). For an owned report, `retargetAuthoredCta()` instead rewrites the authored anchor to that owner's mailbox, so both banners show the same correct email. `getBvCtaSource()` reads `bv-cta-source` from the authored `metadata` block's **DOM cell** (present in the served HTML from the start) rather than the `<meta>` tag — the `metadata` block is the page's LAST section, so its meta tag isn't written until after the banners decorate; `getMetadata('bv-cta-source')` is only a fallback. Per-page metadata (not a client-side fetch of the central `/data/` sheet) is what reaches prospect viewers, since report pages are CUG-gated to the customer's own domain while `/data/**` is locked to adobe/semrush. To change a report's owner, set its `bv-cta-source` metadata; no code change. Both links render Adobe-red (`--rpt-red-dark`, falling back to `--color-adobe-red-dark`) in both themes.

### copy-markdown
A "Copy for AI" button that serializes the live page `main` to GitHub-flavored Markdown and writes it to the clipboard (with a `document.execCommand` fallback for non-secure contexts). `domToMarkdown(root)` (exported for tests) walks the DOM in document order — headings (`#`…), paragraphs, `ul`/`ol`, `table` (pipe tables with pipe-escaped cells), `.report-callout` (blockquote) — and recurses into containers, including `.advanced-tabs`, so hidden tab panels are still captured, while skipping `.copy-markdown`, `header`, and `footer`. Used on the internal Sales Playbook page (`/docs/sales-playbook`): one instance in the hero, one at the end. Button label comes from the authored cell (default "Copy for AI"); shows transient "Copied!" feedback for ~2s.

### docs
Zero-output theme + structure block for documentation pages. `init()` adds a `docs-page` class to `<body>`, removes the block, then (deferred to the `load` event so every later block has decorated first) runs whole-page transforms via `decoratePage()`:
- **Sticky table of contents** built from the page's section `<h2>`s, wrapped with the content in a `.docs-layout` two-column shell (`.docs-aside` + `.docs-content`). Scroll-spy (IntersectionObserver) highlights the current section; clicking smooth-scrolls. Below 1000px the TOC drops below the hero.
- **Source cards**: a provenance run (an `<h3>` followed by "How we extract it / How to frame it / Caveat" paragraphs) is restructured into a `.docs-source` card with labelled rows (the leading bold label is stripped from the prose and shown as a chip; the caveat row is tinted).
- **Monoline SVG icons**: emoji in `report-cards .rc-icon` are swapped for a consistent stroked-SVG family (keyed by the authored emoji); "Conditional" status pills get `.rc-tag-conditional` (red) while "Always" stays neutral.
- **Hero eyebrow**: a red "Internal sales playbook" eyebrow is inserted above the H1.

Its auto-loaded `docs.css` scopes **every** rule under `.docs-page`, so dropping the block onto a page restyles only that page: flat docs-style hero with hairline divider (not a card), a clear H1/H2/H3 type scale with section divider rules, 68ch prose cap, refined `report-cards` (2-up, equal-height, badges pinned to a shared baseline; `steps` rendered as a **connected vertical stepper** with a rail line), readable `table`s (fixed layout, uppercase headers, per-row hairlines), `report-callout` bars and `.docs-source` cards with a red left accent, and an outline "Copy for AI" button whose emoji is replaced with a masked SVG glyph. Light/dark aware via `light-dark()`; edge-to-edge with a 20px text gutter below 1000px. Authoring: place an empty `docs` block first on the page. The `copy-markdown` serializer skips `.docs-toc`/`nav` so the TOC isn't copied into the Markdown.

### metadata
Authored page-data block: each row becomes a `<meta>` tag (or sets `document.title` / `lang`), then the block removes itself. **Single-section reports** (e.g. insight reports) author every block — `report-hero`, `report-stats`, `report-carousel`, … plus `metadata` — inside **one** `main > div` section sharing one `.block-content`. So `init()` must NOT remove its `.section` unconditionally: it drops the `.metadata` element, then removes the `.block-content`/`.section` only when nothing else remains. Removing the section unconditionally wiped the entire report (the 18th Digitech regression after PR #73). `hidePageDataSections()` (run from `lazy.js`) is the broader cleanup for standalone page-data sections and is a no-op on single-section reports because the metadata element/markers are already gone by the lazy phase.

### report-request-form
Public request form with an empty authoring contract: customer fields are fixed in
code, not authored. The November 3 redesign follows the approved Adobe booth
identity: Adobe wordmark, Adobe Clean/Display, black hero, original booth artwork
and blue rounded actions. It uses its own light, responsive masthead with a sign-in
link, replacing the shared theme-switching header only on pages containing this block.
The existing legal footer remains unchanged. Desktop has a wide headline, artwork
on the right, and two-column form fields; mobile omits the decorative artwork and
collapses the four icon-and-label report topics under **Explore report coverage**
to bring the form closer to the top. The single breakpoint remains 1000px.

Required form fields are **first name, last name, business email, company,
website/domain**, and contact consent. Role, primary market and the source
question are no longer collected. First/last name are combined into the existing
`fullName`/`full_name` contract (up to 60 characters each, including the joining
space up to 121); existing names are not migrated. Links of the form
`/request-report?campaign=<public-id>` pass a single lowercase UUIDv4 to the
Worker for attribution without showing campaign details on the page. Direct
visits and links with invalid or repeated campaign parameters still submit
normally, without attribution.

**Stage links:** a single signed `stage` query value opens **Test mode** instead
of live intake. The form only posts to `/api/report-requests/test`, and only
shows confirmation after receiving an explicit test receipt. Invalid or
repeated values never open the live form. The Worker verifies the Stage token
with `DIH_REPORT_REQUEST_STAGE_TEST_SECRET` (a dedicated shared secret, at
least 32 non-whitespace characters, with the original bytes used for signing).
Test submissions still use Turnstile and rate limits, but never access D1 or
appear in the request list or CSV. Live intake rejects payloads carrying a
test token. No schema change is needed for test mode. Verify both the updated
Portal block and Worker in the intended environment **before** enabling Stage
link issuance in the Hub. Disable issuance and stop sharing existing Stage
links before rolling back the Portal block: an older block treats those URLs
as live intake. Verify both components again before re-enabling issuance.

**Customer-only intake (November 12; deployment pending):** the public form and
Worker reject email addresses at `adobe.com` and `semrush.com`, including
subdomains, regardless of case or surrounding whitespace. The email field
explains: **Adobe and Semrush employees should use the internal platform. This
form is only for tracking report requests directly from customers.** Correcting
the address clears the field error. Direct submissions are rejected before
Turnstile verification or storage, so bypassing browser validation cannot create
an internal lead. Customer requests, existing records, staff sign-in and internal
request-list access are unchanged. Publish the frontend and deploy the Worker
together to enforce both checks; no production deployment has been performed.

Below the form, a compact industry grid links to all ten public demo-brand
reports, using the existing booth industry icons and a shared
`scripts/booth-demos.js` catalog. The Worker's old module re-exports that catalog
so booth callers keep the same contract. Links open in separate tabs to preserve
form entries; they never point at protected customer reports or magic links.

The form preserves the honeypot, Cloudflare Turnstile via `turnstile-sitekey`
metadata, browser-lifecycle idempotency key, canonical
`https://act.aem.now/api/report-requests` endpoint, allowed production AEM delivery
origins and explicit contact consent. Errors retain entered values and allow
retry. Success replaces the entire intake shell, including hero and demos, with
the confirmation; internal request IDs are never shown as support references.
The validation-summary accent is intentional error feedback, not decorative chrome.

**Rollout:** apply the `REPORT_REQUESTS` D1 migrations through
`0005_report_request_campaign_attribution.sql` (after `0004_report_request_source.sql`)
before publishing the compatible Worker, then publish the frontend. Campaign
mapping uses the existing `DIH_SHARE_LINK_SECRET`. The Hub validation worker
must use the same signing key. Signatures are tied to the endpoint, so a
share-link signature cannot authorize a campaign mapping. The Stage test
credential remains separate. `DIH_REPORT_REQUEST_HUB_ORIGIN` in `wrangler.toml`
is the HTTPS Hub origin, with no path, query, or fragment. Without a valid origin,
campaign names can still export, but campaign links remain blank. Apply no
backfill; if reverting the Worker or form, leave the additive schema in place.
No production deployment is part of this change. Local synthetic preview:
`npm run preview:booth`, then `/content/index?preview=request` or `/request-report`;
it never sends a real request or records a lead.

Local verification covers 320–1920px layouts, desktop/mobile column counts,
coverage expansion, validation, retry and confirmation, plus migration and actual
SQLite persistence/search/CSV round-trips with legacy records preserved. Focused
browser and Worker tests and changed-file lint pass; the Worker dry-run build
succeeds. The complete browser suite passes all 489 tests on the final run; an
earlier serial run hit the existing 120-second booth-report timeout. All six
fixture-server tests pass. The full Worker suite has 534 passing tests, one skip
and three existing guide-redirect failures, reproduced against unchanged HEAD.
The runtime HTML test fixture excludes the shared demo catalog from its text-asset
stub so it bundles as JavaScript. Whole-project lint retains its 1,642 existing
findings (1,381 errors, 261 warnings); all changed JavaScript and CSS pass lint.
This no-build-step site has no top-level `build` script; the actual Worker
production bundle builds successfully without deployment.

### report-requests-list
Adobe internal, responsive Sales list for `/adobe/report-requests`. It loads newest-first rows from `GET /api/report-requests`, supports a debounced text search (including request source) and cursor pagination, and keeps the Excel download query synchronized with the active search. Each record displays **Request source**; historical requests show a dash instead of invented attribution. Legacy role/market details remain visible only when present. On mobile, rows use labelled records rather than a horizontally overflowing table. The page and interactive shell both link back to `/adobe/dashboard`. Because this authenticated route previously remained as raw authored markup when normal Author Kit discovery missed the block, `scripts.js` explicitly ensures the required block loads after standard page decoration. Its DA source includes a static loading fallback with dashboard navigation, so a module-loading failure cannot leave a blank page or sign-in loop. The list intentionally has no event filter, workflow status, owner, assignment, editing, or internal request-ID surface.

**Internal dashboard consistency:** the list imports the existing `styles/dashboard.css` and reuses its heading, actions and resource-card classes, Montserrat typography, semantic light/dark surfaces and purple action colors. Search and request records follow the dashboard's bordered controls and compact list styling; the 1360px shell has a guidance sidebar at 1000px and stacks on mobile without hiding actions. **Request one report** goes to `https://digital-insights.corp.adobe.com/request-report`; **Request in bulk** goes to `https://digital-insights.corp.adobe.com/insights-campaigns`. The guidance distinguishes staff generation from the public customer intake form and explains the existing delivery path: once available, find the report in the dashboard, choose **Share**, select a format if prompted, then **Send link** to the customer's email or **Copy link** to share manually. Links work for three months without customer sign-in. This list does not generate or send reports. `test/fixtures/report-requests-dashboard.html` provides a synthetic-only visual preview with no live lead requests.

**Report request Excel and campaign attribution:** `/api/report-requests.xlsx`
exports `Company Name`, `Website`, `Request Source`, `Campaign Name`,
`Campaign Link`, and `Submitted At (UTC)`. Admin exports also include
`Access Emails` (the customer's business email) after `Website` and `Customer Name`
at the end. Customer names and emails remain admin-only in the list and export.
New requests use `Public request form` as their source; historical source values
are preserved. The staff list shows the DIH campaign name as a link when the Hub
registers a matching request through the signed private Worker endpoint, or as
plain text if the link is unavailable. Requests with no mapping omit the campaign
detail and export blank campaign cells. Neither the list nor the export exposes the
public campaign ID. The list continues to show submission date and any legacy
role and market values; the export does not treat the free-text market as a country
override. Exports retain newest-first ordering and the 1,000-row limit.
The exported workbook's first sheet is `Companies`. Upload the `.xlsx` directly
when creating a campaign batch; no conversion is needed. The legacy
`/api/report-requests.csv` endpoint retains the same columns for existing callers.
The schema was checked against
[`company-template.ts`](https://github.com/Adobe-AEM-Foundation/digital-insights-hub/blob/c201e8e53ac34212fc7ac1364f6a897b43fc04a2/frontend/src/lib/campaigns-v3/company-template.ts).

### header
Fetches nav content and renders the Adobe logo, site title ("Adobe Summit Portal"), a help icon button, and a dark mode toggle button (half-moon icon) on the right edge. Preference is persisted in localStorage. The actions section renders auth-aware user info from `/auth/me`: signed in → email + Sign out + My Portal; signed out → a **Sign in** link that carries `?redirect=<current path>` so re-auth returns the user to the page they were on. When the non-HttpOnly `signed_in` marker cookie is present but `/auth/me` is unauthenticated, the header shows a small **"Your session expired"** notice (`.user-session-expired`) instead of failing silently — distinguishing a lapsed session from a never-signed-in visitor. The report date is shown by `report-hero` (insight variant) as **Report generated: Month D, YYYY**, not in the header.

### customer-picker
Staff-facing search/share surface with **two-level navigation** — a primary family control (**Brand Experiences Intelligence Reports** / **Accounts**) over a secondary chip row of report sets (**All reports**, **Adobe Summit 2026**, then one chip per event, **authored in DA — no code change per event**) — plus A–Z letter nav, per-format report links, and per-page sharing via `/auth/sharelink`. Data is fetched live from four DA sheets under `/data/`: `account-list.json` (Accounts), `company-list.json` (Adobe Summit 2026), `insights-list.json` (All reports + event membership), and `event-tabs.json` (which event tabs exist); CUG email domains come from `/closed-user-groups.json`.

**Field icons.** `icons/dashboard-search.svg` and `icons/dashboard-chevron.svg` are CSS background images on the search input and campaign trigger. Keep their `viewBox` at `0 0 24 24` (the grid the paths are drawn on) and without a `clip-path`: the original Figma exports declared a 15×15 / 11×11 viewBox with a matching clip, which cropped the magnifier into an arc that looked like a stuck loading spinner and the chevron into a dot.

**Two-level navigation (`buildNavModel` / `buildNav` / `resolveTabParam`, exported for tests).** The old flat strip of nine tabs made one row carry two unrelated choices — *what am I browsing* (an account directory vs. digital opportunity reports) and *which slice* (all of them vs. one event's pins) — so staff could not tell where to find an arbitrary customer's report. The primary control now picks the family; the chip row picks the slice, led by **All reports** with a hairline (`.cp-mode-chip--all::after`) separating the full catalogue from the event pins. Accounts is a single-mode family, so its chip row is hidden — its contents and behaviour are untouched (another team owns it). The picker opens on **All reports** (was Accounts). A **context line** under the chips states the size of the current slice and, on an event, always offers the way back to All reports; a matching **empty state** replaces the previously blank grid when a search finds nothing, and on an event tab carries the query across to All reports so a fruitless event search is never a dead end. `?tab=<mode-id>` deep-links a tab and is kept in sync via `replaceState`; unknown values fall back to All reports. **Mode ids are unchanged** by the redesign (`accounts`, `insights`, `portal`, and the sheet-authored event ids), so every `cp-recent-<id>` list survives and the `event-tabs.json` contract needs no new column — grouping is derivable, since every row in that sheet is an event by definition. The share form lives in `blocks/customer-picker/share-form.js`.

**Share this page — two paths (`buildShareForm`).** Both mint a three-month link that opens the page directly (no login): (1) **Email it** — staff type a recipient and the worker emails the link (`mode: 'email'`, the default); (2) **Copy link** — a full-width secondary button that calls `/auth/sharelink` with `mode: 'copy'`, which mints the link and returns `{ result: 'link', link }` **without sending any email**, then copies it to the clipboard (`navigator.clipboard`, with a hidden-textarea `execCommand` fallback) and flips to "Copied ✓". Copy mode is the recovery path when a recipient's mail gateway quarantines the APO email (e.g. `elmosoftware.com.au`) — paste the link into Slack/Teams instead. In copy mode the recipient email is optional: the worker binds the token to the staff caller's own session email (safe — `sharelink` is a non-verified method, so telemetry withholds the email regardless; access is granted by the page CUG groups baked into the token). Both paths stay staff-gated (valid session + `STAFF_DOMAINS` caller). Which customer domains a link may grant is resolved from the CUG sheet — see *Allowed domains come from the CUG sheet* under Authentication. Covered by `test/sharelink.test.js`.

**Share form also shows a copyable link.** On a successful "Send link", `/auth/sharelink` now returns `{ result: 'sent', link }` and the form reveals the three-month link in a read-only field with a **Copy** button. This is a fallback for when the recipient's mail gateway quarantines the APO email — staff can copy the link and deliver it over Slack/Teams instead. Returning the link is safe: the endpoint is staff-gated (valid session + `STAFF_DOMAINS` caller), and the same token was just emailed to that recipient. Covered by `test/sharelink.test.js`.

**Event portal tabs (`parseEventModes` / `deriveEventModes` / `buildEventCompanies`, exported for tests):** Event tabs are **content, not code**. Which tabs exist is authored in the DA sheet **`/data/event-tabs.json`**, one row per tab — `Column` (the `insights-list` column it reads, required), `Label` (tab text, defaults to `Column`), `Active` (opt-OUT: only `false`/`no`/`0`/`off`/`n` retires a tab, so a blank cell still shows it), and optional `Id` (the stable mode id behind the `cp-recent-<id>` localStorage key — pin it to keep recents across a rename; defaults to a slug of `Column`). **Row order is tab order.** Rows with no `Column`, a duplicate id, or an id colliding with a built-in mode (`accounts`/`insights`/`portal`) are dropped. **Adding an event = add a sheet row + populate the matching column in `insights-list` — no deploy.** Upstream systems that write this content have a full integration contract in [`docs/integrations/event-tabs-and-event-membership.md`](docs/integrations/event-tabs-and-event-membership.md) — DA read-modify-write semantics, publish steps, and ordering. Retiring a finished event = set `Active` to `false`, which keeps its data intact. If `event-tabs.json` is missing, unpublished, or yields no usable rows, `deriveEventModes` falls back to one tab per non-reserved `insights-list` column that has at least one non-empty cell (reserved: `Report`, `Customers`, `Folder`, `Created`, `Report Notice`), labelled by the column header — so the tabs degrade rather than disappear, but in arbitrary order, which is exactly the control the config sheet provides. Each event is still backed by one column in `insights-list.json` (Cannes 2026 → column `Cannes 2026`). A row whose event-column cell is non-empty is in that event; the cell holds the event-specific company label, and several `;`-separated names in one cell each become a card (used when two companies share one portal page, e.g. `EY; EY Studio+`). Unlike All reports (one card per website globally), event tabs build **one card per flagged row** and do NOT collapse by website — so the same company can appear in several events, and co-located companies each keep a distinct card. Cards link straight to the row's own portal-landing page. The resolved mode list drives the tab chip, search placeholder, and the dialog (event modes are website-report modes via `isReportMode`, whose id set is populated at init from the sheet, sharing the All reports dialog layout). Seeded events: **Cannes 2026** (column `Cannes 2026`) from `…/Cannes 2026/results/All-Results.xlsx` — 203 companies → 200 portal-landing rows, 3 shared-page pairs joined with `;`; **Sydney Summit 2026** (column `Sydney Summit 2026`) from `…/JAPAC Summit 2026/campaign-inputs/Summit_Sydney_Campaign_Full.xlsx` — 233 companies matched by website domain → 210 matched (205 rows, 5 shared-page pairs), 23 with no existing insight report skipped. A per-mode **Recently viewed** band (localStorage key `cp-recent-<mode>`, capped at 8, deduped by folder, newest-first) renders above the A–Z grid; entries are recorded when a company dialog opens and resolved back to the live mode list by folder (stale entries dropped). All storage access is guarded so a disabled/full localStorage degrades to "no recents" rather than breaking the picker.

**Report grouping (`groupInsightsByWebsite` + `parseInsightFolder`, both exported for tests):** DIH folders are `…/insights/<website>/[variant]/` where `<variant>` is empty (bare report), `portal-landing`, or an event id (`cannes-2026`, `summit-2026`). Cards are keyed by the **website slug GLOBALLY** (across every account folder), so each website appears **exactly once** even when filed under several accounts (e.g. `ey.com` under `ey`, `ey-studio`, and `ernst-young` → one card). Selection per website: **`portal-landing` wins** — the card links to the **most recent** portal-landing (by `Created`, format `D.MM.YYYY`) and suppresses every other variant, so a visitor from any subsidiary lands on the same canonical page. With no portal-landing, event variants render as selectable reports (most-recent per format, plus the bare report); otherwise the most recent bare report. Earlier code (a) wrongly treated the website segment as the "format" and split bare vs. portal-landing into two cards, and (b) keyed by per-account folder so the same site under different accounts showed multiple times (`ey.com` ×3). Both fixed (cards 2188 → 2072, zero duplicate display names); covered by `test/blocks/customer-picker.test.js`. Caveat: cross-account merging means the surviving card's Open/Edit links point at one account's copy — duplicate *accounts* in the source sheet are still worth cleaning up in DA, but no longer surface as duplicate report cards.

### footer
Renders copyright text and a horizontal list of legal links (Terms of use, Privacy policy, Cookie preferences, etc.). `loadFooter` awaits block decoration; on **localhost / 127.0.0.1** it skips work if the page has no `<footer>` (avoids fragment fetch noise in local AEM CLI). On other hosts it can create a `<footer>` when missing, then load the footer block.

## Authentication

### Link lifetime: 90 days (December 9)

Self-service magic links and staff/DIH share links (including booth **Email my
report** and campaign CSV links) are valid for **90 days from issue**, replacing
the earlier 2-day and 30-day limits. The Worker measures both from the signed
issue time (`iat`), so links already sent are also valid until 90 days after
they were issued, including 30-day share links that had recently expired. New
share links carry `exp = iat + 90 days`, and verification returns that enforced
end as `exp`. Revocation is unchanged: removing a company or email from a page's
access list blocks access at the next visit, and rotating `JWT_SECRET` invalidates
every link and session. Portal sessions created from a link still last 4 hours.
The APO email templates and the published `/adobe/booth-guide` KV content are
outside this repository and must be updated to state 90 days.

### DIH-generated Portal share links (November 5; not deployed)

`POST /auth/sharelink/dih` lets the DIH backend request a copied 90-day Portal
link for **any authenticated DIH user**, without a Portal visit or an additional
staff-domain/role requirement. The service-only adapter in `src/dih-sharelink.js`
accepts `{path, actor_email}` plus optional `public_campaign_id` and verifies a dedicated
`DIH_SHARE_LINK_SECRET` HMAC over timestamp, method, route and exact UTF-8 body.
The timestamp window is ±300 seconds inclusive; there is no cookie/IMS fallback,
browser CORS, recipient field, or email delivery. Missing/malformed service
configuration returns `503`. All responses are private/no-store.

`src/sharelink.js` shares its existing CUG resolution and token minting between
the service adapter and the unchanged staff API: longest mapping scope,
sheet/header/mapping group priority, no staff grants in copied links, and the
existing 90-day JWT signer. No signing key leaves the Worker. Service audit logs
mask the actor and omit query strings, signatures and signed links; shared CUG
diagnostics omit query strings too. `test/dih-sharelink.test.js` covers the service
contract with real signed tokens and a fixed Python HMAC reference vector;
existing staff email/copy tests remain in `test/sharelink.test.js`.

Tagged copies add `expires_at` from the existing 90-day signer and scope the
share token to the campaign and exact published report. Redemption removes the
bearer; an expiring navigation context keeps campaign activity separate across
report tabs and refreshes. Only CUG-authorized report HTML can initialize the
separate `/campaign-share` analytics stream, which records an opaque report ID
and anonymous view, scroll, and download activity without changing booth or
ordinary share telemetry. The Hub owns async bulk issuance; the Portal adds no
issuance network calls or datastore writes.

A fresh link minted for a CSV export starts its own 90-day validity window.
Publishing refreshed content at the same report path does not change the
campaign attribution or expiry of a previously issued link.

The Worker returns `503` with `campaign_share_analytics_unconfigured` for new
tagged links when campaign analytics is not configured, so the Hub can stop
the export instead of retrying every report. Ordinary links and access through already-issued tagged links
remain available. The release check uses a local synthetic `/accounts/`
report; tagged stage paths (`/accounts-stage/`) stay unsupported without an
isolated stage Portal receiver.

Before deployment, operators must provision the same dedicated random secret
(at least 32 characters) in the Worker environment and DIH backend, then verify
the joined flow. No secret provisioning, deployment, or IMS change is included.
See [Worker credential setup, wire contract and rollback](workers/cloudflare/cug-adobe-oauth-worker/portal-auth-demo.md#dih-server-to-server-share-links-deployment-pending).
Removing the service secret disables new DIH minting with `503`, without changing
staff sharing or revoking existing links; rolling back the Worker also requires
disabling the caller.

**Local verification (November 5):** the 76 service-contract tests and all 105
related staff/magic-link/CUG-sheet tests pass (181 total). The full Worker suite
has 610 passing tests, one existing skip, and the same three guide-redirect
failures observed before this change (534 passed at baseline). Root
`npm run lint` retains exactly the same 1,642 findings (1,381 errors, 261 warnings);
comparison of finding messages found no additions. The new adapter/tests and
edited share-link, magic-link and CUG-sheet modules lint clean. The Summit
`wrangler deploy --env summit --dry-run` bundle succeeds without deployment.
Root `npm run build` remains unsupported because the site has no general build
script; none was added.

### Customer QR recovery (design approved; pending live validation and deployment)

The customer login offers a public **Request a report** link before authentication. Email login reads the response's business result: only `sent` claims a link was emailed; `not_found` retains the email form and shows an accessible unavailable-report explanation plus a request CTA. A legacy `not_found` carrying an outage reason is treated as a retryable error. Mapping fetch failures or malformed payloads return a logged `503 lookup_unavailable`, not a false no-report result; mapping requests are bounded to five seconds. Failed internal no-match notifications are logged without preventing customer recovery.

Adobe ID authentication remains distinct from report availability. Failed OAuth callbacks return to `/login?reason=authentication-failed` with retry and email-login options. Authenticated portal lookup with no group mapping goes to `/request-report?reason=unavailable`; lookup outages or invalid destinations go to `/login?reason=lookup-unavailable`. Homepage `redirect=/` no longer overrides a mapped report; real report deep links still win. A permitted but missing protected account document offers report intake, while unauthorized customers still reach `/403` and unrelated public 404s retain their normal behavior.

`scripts.js` initializes the new `portal-recovery` block on `/403`, with a static fallback during module loading. It offers **Request a report**, **My Portal**, and **Sign out and use another account** without claiming the report does not exist or granting access. The request form adds an explanatory notice only for `reason=unavailable`; ordinary intake fields, Turnstile, consent, sample-report link and manual Sales follow-up remain unchanged. The existing validation-summary accent is intentionally preserved; it is not a newly introduced card treatment.

**Review mockups:** `/prototypes/qr-report-access/index.html` imports the actual changed components and styles. Its screen selector covers initial login, missing email mapping, link sent, lookup/delivery/authentication errors, access denial, contextual and ordinary request forms, confirmation, and the unchanged staff sign-in. Light/dark previews intercept all application fetches locally and never send real emails or leads. The header and outer review controls are mockup chrome, not production changes. Jose approved the design on 2026-10-05. Live phone and authentication validation remain required before merge; frontend delivery and the Cloudflare Worker require separate rollout. Nothing has been merged or deployed.

**Regression coverage:** browser unit tests cover response handling, deep links, network errors, contextual intake, and route initialization; Worker tests cover OAuth recovery, mapping failures, missing account documents, and retained authorization boundaries. `test/fixtures/qr-report-access-browser.js` exercises 12 screens, light/dark themes, and 12 viewports (320, 360, 375, 390, 393, 412, 430, landscape 844, tablet 768, breakpoint 999/1000, desktop 1440), checking overflow, field containment, 44px primary targets, input text sizing, retry and request completion. Customer wrappers explicitly fill the mobile width under both framework conventions; request inputs include padding within their declared width rather than spilling outside the form column. Chromium/Pixel and WebKit/iPhone contexts plus Firefox checks are browser automation, not proof of behavior on every physical phone. Real iPhone Safari/Android Chrome QR, keyboard, Adobe ID, email delivery and production Turnstile checks remain a release gate.

Auth is handled by the Cloudflare worker in `workers/cloudflare/cug-adobe-oauth-worker` (OAuth+PKCE via Adobe IMS, plus self-service magic links and staff-issued share links; CUG enforcement reads `x-aem-cug-*` headers from the origin). Token/session lifetimes (`src/session.js`): **magic link = 30 min** (`MAGIC_LINK_MAX_AGE`, self-service freshness); **share link = 30 days** (`SHARE_LINK_TTL`, dashboard and DA tool sharing). Session length is **per-login-type** (`sessionTtlForEmail`): a **staff** login (email domain in `STAFF_DOMAINS` = `adobe.com,semrush.com`) gets **5 days** (`EVENT_SESSION_TTL`); a **customer** session keeps **4 hours** (`SESSION_TTL`). Both the signed-JWT `exp` and the `auth_token` cookie `Max-Age` derive from that TTL. Applied at every mint point: OAuth callback and `?token=` magic/share-link redemption. Alongside the HttpOnly `auth_token`, the worker sets a non-HttpOnly **`signed_in` marker cookie** (`Max-Age = SESSION_TTL + 1 day`, so it outlives a timed-out session) carrying no identity/authorization — it only lets the header tell "session lapsed" from "never signed in" to show the expiry notice. The marker is set wherever a session is minted and cleared on `/auth/logout`.

### Report-request API and lead storage

`workers/cloudflare/cug-adobe-oauth-worker/src/report-requests.js` owns the lead boundary:

- `POST /api/report-requests` is public, JSON-only, size-bounded, and verifies Cloudflare Turnstile server-side. It applies a honeypot, then a best-effort 5-per-10-minute salted IP-digest KV rate limit only after a valid Turnstile challenge, and salted idempotency-key deduplication. Raw client IPs and Turnstile tokens are never persisted or logged.
- `GET /api/report-requests` and `GET /api/report-requests.csv` require `session.method === 'oauth'` and an exact `@adobe.com` email. Event-staff credentials, Semrush OAuth, magic links, and share links receive `401`/`403`, even though some can access other staff surfaces.
- The four data admins listed above can retrieve/search/export customer name and email. Other Adobe OAuth users receive an explicit safe-column projection and search only company, website and source. Report CSV uses role-specific columns; Booth JSON/CSV are admin-only. All decisions use the server-validated session, never browser identity or query parameters.
- Durable records are stored in the `REPORT_REQUESTS` D1 binding using `migrations/0001_report_requests.sql`: internal request ID, timestamp, submitted fields, consent version/timestamp, and search text. A D1 batch writes the request before its foreign-key-constrained idempotency mapping; if another request already owns that mapping, the provisional duplicate is removed within the same batch. Responses that contain lead information — and errors from these endpoints — send `Cache-Control: private, no-store`. CSV cells are quoted and formula-prefixed values are escaped.

The form does not generate a report or add submission telemetry. D1 is provisioned and migrated, the internal salts and `TURNSTILE_SECRET_KEY` are configured, and the managed Turnstile widget is bound to `act.aem.now`, `main--summit-portal--aemsites.aem.page`, and `main--summit-portal--aemsites.aem.live` with its public site key in DA metadata. Before production launch, establish D1 backup/recovery and obtain approval for the privacy copy, accountable data owner, and retention/deletion policy. Data is retained until that policy is approved; no automated deletion is configured.

**Why staff sessions open every customer page:** the live CUG config gates every customer page to `adobe.com, semrush.com, <customer-domain>`, so a logged-in Adobe/Semrush staff session can search the dashboard (`/adobe/dashboard`) and open any report directly, then email it to a customer with the existing **Share** button (three-month link). No per-customer links need to live on a device.

### Allowed domains come from the CUG sheet, not the origin header (`src/cugsheet.js`)

**Whether** a path is gated still comes from the origin's `x-aem-cug-required`. **Which** domains it allows is resolved from `/closed-user-groups.json` — the same sheet the DA "Protected Pages" tool (`tools/cug/cug.js`) reads — for paths under **`/accounts/`**; everywhere else the `x-aem-cug-groups` header still decides. Both `checkCugAccess` (page access) and `/auth/sharelink` (grant scoping) read it, so a minted link always matches what redemption will enforce.

**`cug-login-path` column** (SITES-47399): an optional sheet column carrying an authorable login path/URL per row (an authored EDS page or an external IdP URL). "Apply Page Access" emits it as `x-aem-cug-login-path` alongside `x-aem-cug-required`/`x-aem-cug-groups`, for a *custom* edge worker to redirect on without a pre-auth lookup — this repo's own worker doesn't consume it (its unauthenticated redirect is always the fixed `/login`), it only strips the header before the response reaches the browser, same as the other two.

**Scope is deliberately narrow.** Only the account namespace, which DIH creates and maintains, is automated — there, a wrong row can at worst expose one customer's own report folder. The other paths the sheet covers are internal surfaces (`/adobe**` the staff dashboard, `/data/**`, `/customers/**`, `/insights**`) and stay on the manually-applied header, so opening one still takes a deliberate human step. This matters because the automation removes a checkpoint: before, a sheet edit did nothing until someone ran the DA tool; now an account row is live within one cache TTL, unreviewed. Every 4,417 insight reports live under `/accounts/`, so the restriction costs nothing today.

**Why:** the header is served from the AEM Config Service, which is *only* written when a human clicks **Apply Page Access** in that DA tool, while DIH appends and publishes a sheet row for every account it generates. Between two clicks, new accounts fall through to the catch-all `/accounts**` row and look staff-only at the edge: the customer 403s on their own report and copy-mode sharing fails with "Page has no customer group to share". Observed 2026-08-03: the last apply had run mid-day 29 Jul, leaving 165 accounts (sheet rows 3992+, including `freshpet`) stale. Reading the sheet closes that window — a row is live within one cache TTL of publication, with no button to press.

**Safety properties.** The sheet can only narrow to the groups it names; it never makes a gated page public (`cug-required` is untouched) and is never consulted for public or session-less requests. Rows with blank `cug-groups` are skipped, exactly as the DA tool skips them, so they can't shadow a broader row. Matching mirrors the Config Service: trailing `*`/`**` is a prefix glob, everything else is exact, most specific wins. Any failure returns `null` and leaves the header in charge; resolution never throws. Note the header is a fallback for the *sheet being unavailable*, not a per-path one: the catch-all `/accounts**` row always matches, so inside the scope the sheet decides whenever it loaded at all.

**Cache and timing.** Cached per isolate for **5 min**, keyed by `ORIGIN_HOSTNAME`, on top of a 300s edge cache; a whole load (all pages) shares one **3s** deadline; failures back off for **60s** whether or not a stale copy survived, so an origin outage can't make every request re-attempt. **Stale-if-error** keeps the last good copy rather than dropping customers back to the staff-only header. The cost of that resilience is revocation lag: removing a domain from a row takes up to ~**10 min** to bite (isolate TTL + edge cache), and longer while the origin is failing — for an urgent revoke, edit the row *and* redeploy the worker. Loading and parsing the 4,157-row sheet measures ~3 ms once per isolate; matching is ~0.1 ms per request. Covered by `test/cugsheet.test.js`, plus sheet-vs-header cases in `test/cug.test.js` and `test/sharelink.test.js`.

The Config Service still needs an occasional apply for `cug-required` on genuinely new path *shapes* (existing static rules like `/accounts**` already cover every account), and accounts missing a sheet row entirely (e.g. `charter-hall`) still resolve to staff-only — that's a DIH-side data gap, not a config one.

### On-site event access (generic staff login)
Ordinary staff login and booth login are separate intents. The booth form
submits `action:"booth-login"` and issues only scoped booth credentials;
entering `/booth` can bootstrap those credentials from an interactive staff
portal session without replacing it. Existing booth cookies do not determine
ordinary portal login behavior. Event hardware must not carry a portal session.

For non-managed event iPads that can't do Adobe SSO/Okta, `POST /auth/staff-login` (`src/stafflogin.js`) takes `{ username, password }`, verifies it against the **`EVENT_STAFF_CREDENTIALS`** worker secret, and mints a full 5-day staff session (`groups: ['adobe.com','semrush.com']` → opens every customer page; the synthetic `<username>@adobe.com` identity also passes the share-link staff gate). The login UI exposes it as a de-emphasized **"Event staff access"** form in the `portal-login` block, below the Adobe-ID and magic-link options. The credential secret is a newline/comma list of `username:sha256hex(password)` pairs — set it with `wrangler secret put EVENT_STAFF_CREDENTIALS --env summit` (never commit it). **Kill switch:** generic-login tokens carry a `gen_epoch` claim equal to the `EVENT_CRED_EPOCH` var; bumping `EVENT_CRED_EPOCH` (in `wrangler.toml`, then redeploy) instantly revokes every generic session (real-staff OAuth/magic-link sessions carry no `gen_epoch` and are unaffected). After the event, rotate the password and/or bump the epoch.

## Telemetry & report-view attribution

Engagement is tracked with **Simple Analytics** (`window.sa_event`, loaded in `head.html`) plus Adobe **RUM** for performance. Insight pages mount `scripts/utils/insights-tracking.js` (events: `insights_pageview`, `insights_scroll_depth` at 25/50/75/100%, `insights_download_click`, `insights_cta_click`, `insights_section_view`) and `insights-feedback.js` (thumbs up/down + tags).

**Who viewed a report.** Each session records the login method it was minted from (`session.method` in the JWT — `oauth` | `staff` | `magiclink` | `sharelink`; set at every mint point in `src/index.js`/`stafflogin.js`). `/auth/me` returns that `method`. Client telemetry resolves it once via `scripts/utils/viewer-identity.js` and merges only `auth_method` into every event — **the viewer's email is never sent to Simple Analytics**, verified login or not. SA is used without a consent banner on the premise that events stay anonymous; attaching an email would identify a named individual and require consent we don't collect. (A short-lived PR briefly attached `viewer_email` for verified logins — reverted per legal/privacy review, see `fix/telemetry-drop-viewer-email`.) Identity resolution never throws and is time-capped (2s) so a slow auth endpoint can't block tracking.

Note: `/auth/me` runs in the Cloudflare worker, so `auth_method` attribution is only live behind the worker (not the bare `aem-cli` localhost preview, where it degrades to anonymous).

## Design Tokens

Global tokens defined in `styles/styles.css` with `light-dark()` for automatic dark mode. Report blocks alias them via `--rpt-*` tokens:

| Report Token | Purpose |
|---|---|
| `--rpt-surface` | Block backgrounds |
| `--rpt-border` | Card borders |
| `--rpt-text` | Primary text color |
| `--rpt-text-body` | Body/description copy (`#292929` / `#ccc`) |
| `--rpt-text-secondary` | Secondary text |
| `--rpt-text-muted` | Muted text |
| `--rpt-red` | Adobe red (`#e60000`) |

## Responsive Design

- **Breakpoint**: 1000px (mobile-first)
- **Desktop (>=1000px)**: Centered blocks, max-width 1200px, 24px side padding, 16px rounded corners
- **Mobile (<1000px)**: Edge-to-edge, no side padding, no rounded corners

### Insight pages — mobile polish
- Section spacing on insight pages collapses to `gap: 8px` with `padding: 0 0 8px` on `main` so the hero is flush against the header (no top gap) while subsequent sections sit 8px apart.
- Hero website badge (`.rh-insight-badge`) keeps the desktop white-pill styling on mobile (no dark-transparent override).
- Dark KPI strip (`.report-stats.dark .rs-dark-strip`) is a single solid-black surface on mobile — no 1px dividers between the 4 cells.
- Dark KPI strip's scroll-hint chevron + 36px bottom padding only apply when there is no `.rpt-widget-footer` callout below the grid (`:not(:has(.rpt-widget-footer))`) so the at-a-glance callout doesn't have empty space below it.
- Widget title bars unify across blocks: `.rai-section-head-strip` matches `.rav-section-head` at `(width < 768px)` — `min-height: 56px`, `padding: 10px 16px`, `font-size: 16px / 600`. "Your briefing" / "Search performance" read as peers of "LLM visibility" / "Performance insights".
- `.report-ai-visibility .rav-stats` uses `repeat(2, 1fr)` at every width (was 3-up base + 3-up `<768px`). LLM visibility's two stats sit at 50/50; tablet rule already used 2 columns.

## Remaining Work

### Polish
- Footer styling could be improved (currently uses default list rendering)
- Header nav sections are hidden (`display: none`) — could show on desktop
- Accessibility: Chart SVGs need better `aria-label` descriptions

### Potential Enhancements
- Report-carousel: Slide transition animations could be smoother
- Performance: Images in content/ are not optimized
