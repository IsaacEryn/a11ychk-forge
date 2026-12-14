# a11ychk for Jira & Confluence

## Inspiration

When web accessibility audits live in standalone browser extensions or spreadsheets outside Jira, teams have to copy defects into tickets by hand and manually re-check fixes after deployment. Internal Confluence pages face a similar gap, with missing image alt text, skipped headings, and headerless tables going unnoticed during authoring.

**a11ychk for Jira & Confluence** brings WCAG 2.2 AA and Korean Web Content Accessibility Guidelines 2.2 (KWCAG 2.2) checks into Jira and Confluence. Web scans run through **A11Y Check** (`https://www.a11ychk.com`, an external web accessibility checking service run by the same author as this app), while Confluence page checks run directly inside Forge.

## What it does

- **Public web page scanning in Jira and Confluence**: On the **Accessibility (a11ychk)** global page, enter a public `http://` or `https://` address in **Page URL** and click **Scan URL**. The app triggers an asynchronous scan on A11Y Check (`https://www.a11ychk.com/api/v1/scans`), polls automatically every 12 seconds, and shows the compliance rate, total violations, and **Critical** and **Serious** counts in the results header, followed by a table of violations with each item's impact lozenge, WCAG/KWCAG criteria, and CSS selector.
- **Grouped Jira issue sync and automatic closing**: On Jira's **Accessibility (a11ychk)** page, choose a project under **Project for new issues** and click **Sync to Jira**. The app groups failing elements into one Jira issue per failing rule per page (excluding best-practice advisories), writes a structured ADF description (up to 15 failing selectors and HTML snippets, failure details, and fix guidance), and stores metadata in an `a11ychk` issue entity property and labels (`a11ychk`, `a11ychk-<signature>`, `a11y-<impact>`). When a later rescan no longer finds that rule failing on the page, the app updates the property to `resolved`, posts a UTC verification comment, and transitions the issue to a `Done` status category.
- **Jira issue context panel**: The **Accessibility** issue panel displays impact and status lozenges (`Still failing` or `Fixed in last scan`), rule title and ID, WCAG/KWCAG criteria, failing element count and selector, a link to open the page, and a UTC timestamp (when the failure was last seen, or when a rescan confirmed the fix).
- **In-Forge Confluence page accessibility check (requires Confluence on the same site)**: Open **Check accessibility** from any Confluence page's `...` menu, or paste a numeric page ID or page link into **Confluence page link or ID** under **Check a Confluence page** on Confluence's **Accessibility (a11ychk)** page and click **Check page**. The app parses Atlas Document Format (ADF) inside Forge with zero external requests and checks 7 author-fixable rules: missing image alt text (`image-alt`), empty links (`link-name`), tables without a header row or column (`doc-table-header`), bold-only short paragraphs used as headings (`p-as-heading`), generic link text in English or Korean (`doc-generic-link-text`), skipped heading levels (`heading-order`), and empty headings (`empty-heading`). Image, table, and link findings are anchored to the nearest preceding heading (for example, `Image "diagram.png", under "Setup"`), while heading and bold-paragraph findings show their own text.
- **Jira dashboard gadget**: **Accessibility overview (a11ychk)** shows the latest scan's compliance rate, point change since the previous scan, open and fixed `a11ychk` issue counts, an **Open issues by impact** bar chart across all four impact levels (Critical, Serious, Moderate, Minor), and a **Compliance rate by scan** line chart over up to 30 stored scans. Plain-text summaries accompany each chart.
- **Confluence report publishing (requires Confluence on the same site)**: After a web scan or a Confluence page check, **Publish report to Confluence** lets users choose a **Confluence space**, adjust **Page title**, and click **Publish report** to create an ADF report page with scan metadata, an impact summary table, and grouped findings with fix guidance. Jira-only sites can still run web scans, sync Jira issues, and use the dashboard gadget.
- **Site admin key management**: **a11ychk settings** (in Jira admin and Confluence global settings) lets site admins save or remove the 48-character `a11y_...` A11Y Check integration key in encrypted Forge KVS secret storage.

## How it uses Atlassian MCP

The app declares a `rovo:mcp` module (`a11ychk-mcp`, named **a11ychk accessibility**) in `app/manifest.yml` exposing five Forge `action` tools:

1. `start-accessibility-scan`: starts a WCAG 2.2 AA and KWCAG 2.2 scan of a public URL on A11Y Check and returns a scan ID (or attaches to an already running scan).
2. `get-accessibility-scan`: checks scan status and returns the compliance rate, four-level impact counts, and up to 20 violations with rule ID, WCAG/KWCAG criteria, CSS selector, and signature.
3. `create-jira-issues-from-scan`: syncs a finished scan into a Jira project, creating issues for failing rules and closing open `a11ychk` issues whose violations no longer appear.
4. `check-confluence-page`: runs the in-Forge static ADF check on a Confluence page link or ID, with English (`en`, default) or Korean (`ko`) titles and fix guidance.
5. `publish-confluence-report`: publishes a finished web scan as a Confluence report page in a target space key.

To connect an external MCP client (supporting HTTP transport and OAuth), a site admin enables **Expose tools to MCP-compatible apps** under **TOOLS** at `admin.atlassian.com` → **Apps → Sites → `<site>` → Connected apps → a11ychk-for-jira → View app details** (one switch for the whole app), and the user opens **Apps → Accessibility (a11ychk)** once in Jira to grant consent. The client connects to `https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd` (for example, `<client> mcp add a11ychk --url https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd`) and completes OAuth sign-in, selecting the target site (tool names may carry an environment suffix such as `_development` on development installs).

In our verification against the live demo page (`https://www.a11ychk.com/en/demo/forge`, which has 4 deliberate violations: `image-alt`, `label`, `color-contrast`, `link-name`), running `start-accessibility-scan`, polling `get-accessibility-scan`, and calling `create-jira-issues-from-scan` over MCP created 4 Jira issues. After applying fixes on the demo page, running a new scan and calling `create-jira-issues-from-scan` reported `"Closed 4 issue(s) whose violation is gone"`. `check-confluence-page` also runs over MCP.

## How we built it

- **Platform & UI**: Built on Atlassian Forge (`nodejs24.x`, `arm64`) using UI Kit (`@forge/react`, native rendering) across 7 Jira and Confluence UI modules plus `rovo:mcp` in a single `app/manifest.yml`.
- **Shared backend**: UI resolvers and MCP `action` handlers live in `app/src/index.js` and share library modules in `app/src/lib/` (`a11ychk.js`, `adfCheck.js`, `confluence.js`, `jira.js`, `report.js`, `mock.js`).
- **Permission and privacy boundaries**: Every Jira and Confluence REST request uses `api.asUser()`, respecting each user's project, issue, space, and page permissions. External backend egress in `app/manifest.yml` is limited to `https://www.a11ychk.com`. Web scan requests send the page URL to scan, the integration key in the `Authorization` header (which identifies the A11Y Check account), and a language parameter (`lang=en`, `Accept-Language: en`); A11Y Check stores the URL and scan results. No Atlassian user data (account IDs, names, emails) and no Confluence content leaves Atlassian.
- **Shared Apache-2.0 rule catalog**: Instead of copying rule definitions by hand, `scripts/gen-catalog.mjs` generates `app/src/generated/catalog.json` from the Apache-2.0 A11Y Check core catalog (`packages/core`) for the in-Forge Confluence checker.
- **Storage**: Forge KVS (`@forge/kvs`) stores the integration key as an encrypted secret (`kvs.setSecret`), remembers the latest scan (`scan:latest`), and keeps up to 30 completed scans (`scan:history`) for dashboard trends.
- **Tests**: Unit tests in `app/test/adfCheck.test.mjs`, `app/test/jira.test.mjs`, and `app/test/report.test.mjs` (run via `scripts/run-test.mjs`) verify ADF rule detection, heading-context locations, signature stability, Jira issue deduplication on repeat syncs, URL scheme filtering, report title-conflict retries (up to 5 attempts total), and confirm that generated Confluence reports pass `checkAdf` with zero violations.

## Challenges

- **Avoiding Jira issue floods while keeping rescan matching reliable**: Filing one issue per failing DOM node can generate dozens of tickets on a single page. Grouping findings by `(ruleId, normalizedPageUrl)` with a deterministic `g1_` hash creates one issue per failing rule per page while listing up to 15 failing selectors in the description. Matching open issues by entity property on rescan lets the app close resolved rules without custom fields or JQL property index configuration.
- **Checking Confluence pages without external data transfer**: Internal Confluence pages should stay inside Atlassian. Writing a static ADF walker (`app/src/lib/adfCheck.js`) inside Forge keeps page content inside Atlassian, while tracking the latest heading during traversal turns raw ADF paths into readable locations such as `Image "diagram.png", under "Setup"` and `Table 1, under "Setup"`.
- **Long-running browser scans inside Forge**: Full web accessibility scans take 1–4 minutes, exceeding a single Forge function invocation. Splitting execution into `POST /api/v1/scans` and polling `GET /api/v1/scans/:id` (with 12-second UI polling in `ScanPage.jsx`, explicit scan ID polling in `get-accessibility-scan`, and attaching to an already running scan on concurrent requests) keeps each Forge call short.
- **Following WCAG 2.2 AA practices in UI Kit and generated reports**: Form fields bind explicit `<Label>` and validation `<ErrorMessage>` elements, dashboard charts include plain-text value summaries, and generated Confluence reports use H2/H3 heading structure, `tableHeader` cells, and `http(s)` links only.

## Accomplishments

- Shipped one Forge app spanning Jira and Confluence with 7 native UI Kit modules and 5 `rovo:mcp` tools.
- Connected web scanning, grouped Jira issue creation, MCP-driven scanning and Jira sync, rescan verification, automatic `Done` transitions with comments, dashboard trend charts, and Confluence report generation in one codebase.
- Built in-Forge Confluence page checking covering 7 author-fixable rules mapped to WCAG 2.2 AA and KWCAG 2.2, with an English UI and optional Korean titles and fix guidance via the `check-confluence-page` MCP tool's `language` parameter.
- Built Confluence reports with H2/H3 heading structure and table header cells, verified by unit tests (`app/test/report.test.mjs`) to pass the app's own `checkAdf` document checks with zero violations.
- Restricted external egress to `https://www.a11ychk.com`, sending only the scan URL, integration key header, and language parameter for web scans while keeping Atlassian user data and Confluence content inside Atlassian.

## What we learned

- Sharing library functions between UI resolvers and `rovo:mcp` actions keeps behavior consistent across the UI and MCP tools while letting MCP handlers return compact plain-text summaries for coding agents.
- Jira workflows vary across projects, so finding the transition where `statusCategory.key === 'done'` (and still posting the verification comment and `resolved` property if no `Done` transition is available) avoids depending on fixed status names.
- Running the app's own `checkAdf` checker against generated Confluence reports in unit tests verifies report structure automatically (including avoiding bold-only metadata paragraphs that would trigger `p-as-heading` and ensuring every table starts with `tableHeader` cells).

## What's next

- Add a configuration view for the **Accessibility overview (a11ychk)** dashboard gadget so teams can filter issue counts by Jira project (`app/src/index.js` already reads `gadgetConfiguration.projectKey`).
- Support scheduled or CI-triggered scans via Forge triggers.
- Add Jira issue creation from Confluence page checks and space-level Confluence document audits.
- Add an MCP tool to list open `a11ychk` Jira issues directly and support multi-page site scans.
