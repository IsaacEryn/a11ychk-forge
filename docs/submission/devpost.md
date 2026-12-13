# a11ychk for Jira & Confluence

## Inspiration

Web and documentation accessibility defects usually surface late—after a release, inside standalone audit spreadsheets or browser extensions that sit outside the team's issue tracker. Because findings are disconnected from Jira projects and developer workflows, they rarely get assigned, fixed, or re-verified.

We built **a11ychk for Jira & Confluence** for software teams who work in Jira and Confluence every day: scan public web pages and Confluence pages against WCAG 2.2 AA and KWCAG 2.2, turn web findings into grouped Jira issues with selectors and fix steps, let MCP-connected coding agents inspect and re-verify fixes, close resolved issues automatically on rescan, and share compliance status via a Jira dashboard gadget and Confluence reports.

## What it does

- **Public web page scanning in Jira and Confluence**: From the **Accessibility (a11ychk)** global page, enter a public `http://` or `https://` address in **Page URL** and click **Scan URL**. The app triggers an asynchronous scan on A11Y Check (`https://www.a11ychk.com/api/v1/scans`), polls automatically every 12 seconds, and shows compliance rate, impact counts (`Critical`, `Serious`, `Moderate`, `Minor`), WCAG/KWCAG criteria, and failing CSS selectors.
- **Grouped Jira issue sync and automatic closing**: On Jira's **Accessibility (a11ychk)** page, choose a project under **Project for new issues** and click **Sync to Jira**. The app groups failing elements into one Jira issue per failing rule per page (excluding best-practice advisories), writes a structured ADF description (up to 15 failing selectors and HTML snippets, failure details, and fix guidance), and stores metadata in an `a11ychk` issue entity property and labels (`a11ychk`, `a11ychk-<signature>`, `a11y-<impact>`). When a later rescan no longer finds that violation on the page, the app updates the property to `resolved`, posts a UTC verification comment, and transitions the issue to a `Done` status category. (`TODO(verify)`: confirm duplicate-issue skipping when syncing the same scan twice, as `findExisting` in `app/src/lib/jira.js` currently checks the `a11ychk-v` label prefix instead of `a11ychk-g`.)
- **Jira issue context panel**: The **Accessibility** issue panel displays impact and status lozenges (`Still failing` or `Fixed in last scan`), rule title and ID, WCAG/KWCAG criteria, failing element count and selector, a link to open the page, and the last checked UTC timestamp.
- **In-Forge Confluence page accessibility check**: Open **Check accessibility** from any Confluence page's `...` menu—or paste a page URL/ID into **Check a Confluence page** on Confluence's **Accessibility (a11ychk)** page and click **Check page**. The app parses the page's Atlas Document Format (ADF) directly inside Forge with zero external requests and checks 7 author-fixable rules: missing image alt text (`image-alt`), empty links (`link-name`), tables without a header row or column (`doc-table-header`), bold-only short paragraphs used as headings (`p-as-heading`), generic link text in English or Korean (`doc-generic-link-text`), skipped heading levels (`heading-order`), and empty headings (`empty-heading`). Findings are located relative to the nearest heading so authors can find and fix them quickly.
- **Jira dashboard gadget**: **Accessibility overview (a11ychk)** shows the latest scan's compliance rate, point change since the previous scan, open and fixed `a11ychk` issue counts, an **Open issues by impact** donut chart, and a **Compliance rate by scan** line chart over up to 30 stored scans. Every chart is paired with plain-text numbers so screen-reader users can read all data directly.
- **Confluence report publishing**: After a web scan or a Confluence page check, **Publish report to Confluence** lets users choose a **Confluence space**, adjust **Page title**, and click **Publish report** to create a structured ADF report page with metadata, an impact summary table, and grouped findings with fix guidance.
- **Site admin key management**: **a11ychk settings** (in Jira admin and Confluence global settings) lets site admins save or remove the 48-character `a11y_...` integration key in encrypted Forge KVS secret storage.

## How it uses Atlassian MCP

The app declares a `rovo:mcp` module (`a11ychk-mcp`, named **a11ychk accessibility**) in `app/manifest.yml` exposing five Forge `action` tools:

1. `start-accessibility-scan` — starts a WCAG 2.2 AA and KWCAG 2.2 scan of a public URL and returns a scan ID (or attaches to an already running scan).
2. `get-accessibility-scan` — checks scan status and returns the compliance rate, impact breakdown, and up to 20 violations with rule ID, WCAG/KWCAG criteria, CSS selector, and signature.
3. `create-jira-issues-from-scan` — syncs a finished scan into a Jira project, creating issues for failing rules and closing open `a11ychk` issues whose violations no longer appear.
4. `check-confluence-page` — runs the in-Forge static ADF check on a Confluence page link or ID, with English (`en`) or Korean (`ko`) fix guidance.
5. `publish-confluence-report` — publishes a finished web scan as a Confluence report page in a target space key.

With these tools exposed via Atlassian MCP, a coding agent in an editor or terminal can read scan findings (`get-accessibility-scan`), edit the page source for the failing CSS selector, trigger a rescan (`start-accessibility-scan` and `get-accessibility-scan`), sync Jira so fixed issues close automatically (`create-jira-issues-from-scan`), check documentation (`check-confluence-page`), and publish a report (`publish-confluence-report`) in one workflow. (`TODO(verify)`: confirm end-to-end MCP client invocation against the deployed `rovo:mcp` endpoint on a clean judge site.)

## How we built it

- **Platform & UI**: Built on Atlassian Forge (`nodejs24.x`, `arm64`) using UI Kit (`@forge/react`, native rendering) across 7 Jira and Confluence modules plus `rovo:mcp` in a single `app/manifest.yml`.
- **Shared backend**: UI resolvers and MCP `action` handlers live in `app/src/index.js` and share core modules in `app/src/lib/` (`a11ychk.js`, `adfCheck.js`, `confluence.js`, `jira.js`, `report.js`, `mock.js`).
- **Permission & privacy boundaries**: Every Jira and Confluence REST request uses `api.asUser()` so the app respects the signed-in user's permissions. Backend egress in `app/manifest.yml` is restricted to `https://www.a11ychk.com`, and only the target scan URL is sent—no Atlassian account IDs, names, or emails leave the site.
- **Shared Apache-2.0 rule catalog**: Instead of duplicating rule definitions by hand, `scripts/gen-catalog.mjs` extracts WCAG/KWCAG metadata and bilingual fix guidance from the Apache-2.0 `a11ychk` core catalog into `app/src/generated/catalog.json` for the in-Forge Confluence checker.
- **Storage**: Forge KVS (`@forge/kvs`) stores the integration key as an encrypted secret (`kvs.setSecret`), remembers the latest scan (`scan:latest`), and keeps a 30-scan history (`scan:history`) for dashboard trends.
- **Verification**: Unit tests in `app/test/adfCheck.test.mjs` and `app/test/report.test.mjs` (run via `scripts/run-test.mjs`) test ADF rule detection, heading-context locations, signature stability, URL scheme filtering, report title-conflict retries, and verify that generated Confluence reports pass the app's own `checkAdf` check with zero violations.

## Challenges

- **Preventing Jira issue floods while keeping rescan matching reliable**: Filing one issue per failing DOM node can create dozens of noisy tickets on a single page. Grouping findings by `(ruleId, normalizedPageUrl)` with a deterministic `g1_` hash creates one issue per failing rule per page while listing up to 15 failing selectors in the description. Matching open issues by entity property on rescan lets the app close fixed rules without requiring custom fields or JQL property index configuration.
- **Checking private Confluence pages without external data egress**: Internal Confluence documentation should not be sent to third-party servers. Writing a static ADF walker (`app/src/lib/adfCheck.js`) inside Forge kept document checks completely local to Atlassian, while tracking the latest heading during traversal turned raw ADF paths into readable locations such as `Table 1, under "Setup"`.
- **Long-running browser scans inside Forge**: Full web accessibility scans take 1–4 minutes, exceeding synchronous function limits. Splitting execution into `POST /api/v1/scans` and polling `GET /api/v1/scans/:id`—with 12-second UI polling in `ScanPage.jsx`, explicit scan ID polling in `get-accessibility-scan`, and graceful handling of already-running scans—kept every Forge invocation fast.
- **Building accessible UI and reports**: Every UI Kit input binds explicit `<Label>`, `<HelperMessage>`, and `<ErrorMessage>` elements; dashboard charts include text equivalents for screen readers; and generated Confluence reports follow H2/H3 heading order with `tableHeader` cells and safe `http(s)` links only.

## Accomplishments

- Shipped a single Forge app spanning Jira and Confluence with 7 native UI Kit modules and 5 `rovo:mcp` tools.
- Closed the loop from web accessibility scan to grouped Jira issue creation, MCP-driven code fixes, rescan verification, automatic Done transitions with evidence comments, dashboard trend tracking, and Confluence report generation.
- Built zero-egress Confluence page checking covering 7 author-fixable rules with dual WCAG 2.2 AA and KWCAG 2.2 mappings and English/Korean fix guidance.
- Verified via unit tests (`app/test/report.test.mjs`) that Confluence reports generated by the app pass its own `checkAdf` accessibility checker with zero violations.
- Enforced strict data minimization: only the public scan URL leaves Atlassian for web scans, and integration keys stay in encrypted Forge KVS secrets.

## What we learned

- Backing both UI resolvers and `rovo:mcp` actions with the same library functions keeps human and agent workflows aligned while letting MCP handlers return compact plain-text responses tailored for coding agents.
- Jira workflows vary across projects, so resolving the `Done` transition by `statusCategory.key === 'done'` (and still recording the verification comment and `resolved` property if no Done transition is available) prevents brittle status-name assumptions.
- Treating Confluence ADF generation with the same accessibility rules we check on user pages caught real issues early (such as avoiding bold-only metadata paragraphs that would trigger `p-as-heading` and ensuring every table starts with `tableHeader` cells).

## What's next

- Add a configuration view for the **Accessibility overview (a11ychk)** dashboard gadget so teams can filter issue counts by Jira project (`app/src/index.js` already reads `gadgetConfiguration.projectKey`).
- Support scheduled or CI-triggered scans via Forge triggers to catch regressions before release.
- Add Jira issue creation from Confluence page checks and space-level Confluence document audits.
- Add an MCP tool to list open `a11ychk` Jira issues directly alongside scan results, and support multi-page site scans.

<!-- fact check -->
<!--
Claimed features, modules, MCP tools, UI labels, and settings verified against source code:

Modules & permissions (app/manifest.yml):
- jira:globalPage "Accessibility (a11ychk)" (jira-global-page -> jira-global-page.jsx -> ScanPage product="Jira")
- jira:adminPage "a11ychk settings" (jira-admin-page -> admin-page.jsx)
- jira:dashboardGadget "Accessibility overview (a11ychk)" (a11y-dashboard-gadget -> dashboard-gadget.jsx)
- jira:issuePanel "Accessibility" (jira-issue-panel -> jira-issue-panel.jsx)
- confluence:globalPage "Accessibility (a11ychk)" (confluence-global-page, route a11ychk -> confluence-global-page.jsx -> ScanPage product="Confluence")
- confluence:contentAction "Check accessibility" (confluence-page-check -> page-check-action.jsx -> PageCheck auto)
- confluence:globalSettings "a11ychk settings" (confluence-settings -> admin-page.jsx)
- rovo:mcp "a11ychk accessibility" (a11ychk-mcp) with 5 action tools:
  - start-accessibility-scan (index.mcpStartScan)
  - get-accessibility-scan (index.mcpGetScan)
  - create-jira-issues-from-scan (index.mcpCreateIssues)
  - check-confluence-page (index.mcpCheckConfluencePage)
  - publish-confluence-report (index.mcpPublishReport)
- Scopes: storage:app, read:jira-work, write:jira-work, read:page:confluence, write:page:confluence, read:space:confluence
- External egress backend: https://www.a11ychk.com only
- Runtime: nodejs24.x, memoryMB 256, architecture arm64

Web scan & API integration (app/src/lib/a11ychk.js, app/src/index.js, app/src/frontend/main-ui-kit/ScanPage.jsx):
- POST /api/v1/scans and GET /api/v1/scans/:id sending only public http(s) URL (no Atlassian user data)
- Integration key validation (^a11y_[A-Za-z0-9_-]{43}$, 48 chars) and encrypted storage via kvs.setSecret / kvs.deleteSecret
- Admin-only saveKey/deleteKey check via ADMIN_MODULES (jira-admin-page, confluence-settings)
- Latest scan saved in KVS (scan:latest); 30-scan history ring buffer in KVS (scan:history)
- Concurrent scan handling attaches to running scanId
- UI labels/buttons: "Page URL", "Scan URL", "Scanning...", "Results for ...", "Compliance rate:", "Violations:", "Critical:", "Serious:", "Open the full A11Y Check report", 12-second polling (POLL_MS = 12_000)

Admin settings UI (app/src/frontend/main-ui-kit/admin-page.jsx):
- Labels/buttons: "Integration key" / "Replace integration key", "Save key", "Remove key", "Open A11Y Check integration keys" (https://www.a11ychk.com/en/mypage/integrations)
- Note: No jira:projectSettingsPage exists in app/manifest.yml; target URLs are entered on Accessibility (a11ychk)

Jira issue sync, closing, and issue panel (app/src/lib/jira.js, app/src/frontend/main-ui-kit/ScanPage.jsx, app/src/frontend/main-ui-kit/jira-issue-panel.jsx):
- api.asUser() for all Jira REST calls
- Project list via /rest/api/3/project/search?action=create; UI label "Project for new issues", button "Sync to Jira"
- Issue grouping by (ruleId, normalizedPageUrl) -> g1_ signature; excludes bestPractice advisories
- Issue type priority: Bug -> Task -> first non-subtask type
- Labels: a11ychk, a11ychk-<signature>, a11y-<impact>; entity property key: a11ychk
- ADF description: Page, Impact, Criteria (WCAG + KWCAG), up to 15 Failing elements (selector + HTML codeBlock), What fails, How to fix, Rule documentation link, Full A11Y Check report link
- Auto-close on rescan: updates property state to "resolved", posts UTC verification comment, transitions to statusCategory.key === "done"
- Issue panel UI: impact lozenge, "Still failing" / "Fixed in last scan", Rule, Criteria, Elements, "Open the page", "Last checked ... UTC"
- TODO(verify): app/src/lib/jira.js line 69 findExisting checks l.startsWith('a11ychk-v') while grouped signatures use g1_

Confluence static ADF check (app/src/lib/confluence.js, app/src/lib/adfCheck.js, app/src/generated/catalog.json, scripts/gen-catalog.entry.ts, app/src/frontend/main-ui-kit/PageCheck.jsx, app/src/frontend/main-ui-kit/page-check-action.jsx):
- Reads /wiki/api/v2/pages/{pageId}?body-format=atlas_doc_format via api.asUser(); zero external requests
- 7 rules: image-alt, link-name, doc-table-header, p-as-heading, doc-generic-link-text, heading-order, empty-heading
- English (en) and Korean (ko) titles/guidance; catalog.json generated from a11ychk packages/core (Apache-2.0)
- Heading-context location strings (e.g. 'Image 1, under "Setup"', 'Table 1, before the first heading')
- UI labels/buttons: "Check a Confluence page", "Confluence page link or ID", "Check page", "Elements checked:", "Problems:", "Critical:", "Serious:", table "Accessibility problems in this page" (Impact, Problem, Where, How to fix)

Dashboard gadget (app/src/frontend/main-ui-kit/dashboard-gadget.jsx, app/src/lib/jira.js, app/src/index.js):
- Stats: "Compliance (last scan)", "Change since previous scan", "Open issues", "Fixed issues"
- "Open issues by impact" (plain-text counts + DonutChart)
- "Compliance rate by scan" (plain-text history + LineChart when 2+ scans exist)
- Footer: "Last scan: ... violating elements", "Open the latest A11Y Check report"
- Backend reads context.extension.gadgetConfiguration.projectKey, though no edit UI is declared in manifest.yml

Confluence report publishing (app/src/lib/report.js, app/src/frontend/main-ui-kit/PublishReport.jsx, app/test/report.test.mjs):
- Builds ADF report with H2/H3 headings, metadata paragraph, Summary table (Impact, Issues), Findings table (Rule, Impact, Pages/elements affected, How to fix), "Generated by a11ychk for Jira" footer
- Strict http(s) link filtering and strict https://www.a11ychk.com check for reportUrl
- Publishes via POST /wiki/api/v2/pages (api.asUser()) with up to 5 title-clash retries (" (2)" .. " (5)")
- UI labels/buttons: "Publish report to Confluence", "Confluence space", "Page title", "Publish report", "Report published to Confluence", "Open the published Confluence report"
- Unit test in app/test/report.test.mjs verifies reportAdf output passes checkAdf with zero violations
-->
