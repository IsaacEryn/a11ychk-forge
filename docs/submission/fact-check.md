# Submission Fact Check (Internal)

Internal verification map linking every claimed feature, module, MCP tool, UI label, and setting in `README.md`, `docs/submission/devpost.md`, and `docs/submission/video-script.md` to source files. Not part of the public Devpost text.

## Modules & Permissions (`app/manifest.yml`)

- `jira:globalPage` (`jira-global-page`, lines 2-8): title `Accessibility (a11ychk)` -> `jira-global-page.jsx` -> `<ScanPage product="Jira" />`
- `jira:adminPage` (`jira-admin-page`, lines 9-15): title `a11ychk settings` -> `admin-page.jsx`
- `jira:dashboardGadget` (`a11y-dashboard-gadget`, lines 16-24): title `Accessibility overview (a11ychk)` -> `dashboard-gadget.jsx`
- `jira:issuePanel` (`jira-issue-panel`, lines 25-32): title `Accessibility` -> `jira-issue-panel.jsx`
- `confluence:globalPage` (`confluence-global-page`, lines 33-40): title `Accessibility (a11ychk)`, route `a11ychk` -> `confluence-global-page.jsx` -> `<ScanPage product="Confluence" />`
- `confluence:contentAction` (`confluence-page-check`, lines 41-48): title `Check accessibility` -> `page-check-action.jsx` -> `<PageCheck auto />`
- `confluence:globalSettings` (`confluence-settings`, lines 49-55): title `a11ychk settings` -> `admin-page.jsx`
- `rovo:mcp` (`a11ychk-mcp`, lines 56-64): name `a11ychk accessibility` with 5 `action` tools (lines 65-154):
  - `start-accessibility-scan` (`index.mcpStartScan`, input `url` required)
  - `get-accessibility-scan` (`index.mcpGetScan`, input `scanId` optional)
  - `create-jira-issues-from-scan` (`index.mcpCreateIssues`, inputs `projectKey` required, `scanId` optional)
  - `check-confluence-page` (`index.mcpCheckConfluencePage`, inputs `page` required, `language` optional `en`/`ko`)
  - `publish-confluence-report` (`index.mcpPublishReport`, inputs `spaceKey` required, `scanId` optional, `title` optional)
- Scopes (lines 178-185): `storage:app`, `read:jira-work`, `write:jira-work`, `read:page:confluence`, `write:page:confluence`, `read:space:confluence`
- External egress backend (lines 186-189): `https://www.a11ychk.com` only
- Runtime (lines 200-203): `nodejs24.x`, `memoryMB: 256`, `architecture: arm64`
- Note: No `jira:projectSettingsPage` module exists in `app/manifest.yml`. Target URLs are entered on `Accessibility (a11ychk)`.

## Web Scan & A11Y Check Integration (`app/src/lib/a11ychk.js`, `app/src/index.js`, `ScanPage.jsx`, `admin-page.jsx`)

- `a11ychk.js:46-54,79,87`: sends `POST /api/v1/scans` and `GET /api/v1/scans/:id` to `https://www.a11ychk.com` with `?lang=en`, `Authorization: Bearer <key>`, `Accept-Language: en`, and JSON body `{ url, pages }`. No Atlassian user data or Confluence content is sent.
- `a11ychk.js:9,25-39`: validates 48-character `a11y_...` format (`/^a11y_[A-Za-z0-9_-]{43}$/`); stores/deletes key via `kvs.setSecret` / `kvs.deleteSecret`.
- `index.js:29,186-200`: `saveKey` and `deleteKey` restricted to `ADMIN_MODULES` (`jira-admin-page`, `confluence-settings`).
- `index.js:10-28,36-61`: KVS `scan:latest` stores most recent scan; `scan:history` stores up to 30 completed scans; concurrent scan error attaches to running `scanId`.
- `admin-page.jsx:58-80`: UI labels/buttons `Integration key` / `Replace integration key`, `Save key`, `Remove key`, link `Open A11Y Check integration keys` (`https://www.a11ychk.com/en/mypage/integrations`).
- `ScanPage.jsx:10,188-242`: `Page URL`, `Scan URL`, 12-second polling (`POLL_MS = 12_000`), results header shows `Compliance rate`, `Violations`, `Critical`, `Serious` (only Critical and Serious counts in header; per-row impact lozenges in table).

## Jira Issue Sync, Auto-Close & Issue Panel (`app/src/lib/jira.js`, `ScanPage.jsx`, `jira-issue-panel.jsx`)

- `jira.js:27-42`: all Jira REST calls use `api.asUser()`.
- `jira.js:15-25,51-55,127-192`: groups violations by `(ruleId, normalizedPageUrl)` into `g1_` signature; excludes `bestPractice`; picks `Bug` -> `Task` -> first non-subtask type; sets labels `a11ychk`, `a11ychk-<signature>`, `a11y-<impact>`; sets issue entity property `a11ychk`; ADF description lists up to 15 failing elements (selector + HTML snippet), `What fails`, `How to fix`, `Rule documentation` link (Deque URL, keep off screen in video), and `Full A11Y Check report` link.
- `ScanPage.jsx:243-275`: Jira project picker `Project for new issues`, button `Sync to Jira`, banner `Jira is up to date`.
- `jira.js:207-263`: auto-close on rescan updates `a11ychk` property to `state: 'resolved'`, posts UTC verification comment, and transitions via `statusCategory.key === 'done'`.
- `jira-issue-panel.jsx:42-65`: displays impact lozenge, `Still failing` / `Fixed in last scan`, `Rule`, `Criteria`, `Elements`, `Open the page`, and `Last checked ... UTC`.
- **Fixed in commit `3885c3a`**: The earlier `app/src/lib/jira.js:69` (`findExisting`) prefix mismatch (`a11ychk-v` vs `g1_`) was fixed so `findExisting` now matches exact signature labels, with unit test coverage in `app/test/jira.test.mjs`.

## Confluence Static ADF Check (`app/src/lib/confluence.js`, `app/src/lib/adfCheck.js`, `catalog.json`, `PageCheck.jsx`, `page-check-action.jsx`)

- `confluence.js:7-30`: `pageIdFrom` accepts numeric page ID or URL containing `/pages/<id>` or `pageId=<id>`; fetches `/wiki/api/v2/pages/{pageId}?body-format=atlas_doc_format` via `api.asUser()`. Zero external requests.
- `adfCheck.js:14-45,94-167`: 7 rules (`image-alt`, `link-name`, `doc-table-header`, `p-as-heading`, `doc-generic-link-text`, `heading-order`, `empty-heading`).
- `adfCheck.js:101,121-123,133,144,155`: images, tables, and links use heading-context selectors (for example, `Image "diagram.png", under "Setup"`, `Table 1, under "Setup"`); headings and bold paragraphs show their own text.
- `index.js:130,254`: UI check always calls `checkConfluencePage(pageId)` (English); Korean titles and fix guidance are available via the `language: "ko"` input on `check-confluence-page` MCP tool only.
- `scripts/gen-catalog.entry.ts`, `app/src/generated/catalog.json`: generated from A11Y Check `packages/core` (Apache-2.0).
- `PageCheck.jsx:82-125`: labels/buttons `Confluence page link or ID`, `Check page`, stats `Elements checked`, `Problems`, `Critical`, `Serious`, table `Accessibility problems in this page` (`Impact`, `Problem`, `Where`, `How to fix`).

## Dashboard Gadget (`dashboard-gadget.jsx`, `jira.js`, `index.js`)

- `dashboard-gadget.jsx:9-14,68-110`: stats `Compliance (last scan)`, `Change since previous scan`, `Open issues`, `Fixed issues`; `Open issues by impact` plain-text counts (Critical, Serious, Moderate, Minor) + `DonutChart`; `Compliance rate by scan` plain-text list + `LineChart` (when 2+ scans exist); footer `Last scan: ...` and `Open the latest A11Y Check report`.
- `index.js:116`: backend reads `gadgetConfiguration.projectKey`, though no gadget edit UI is defined in `app/manifest.yml`.

## Confluence Report Publishing (`app/src/lib/report.js`, `PublishReport.jsx`, `app/test/report.test.mjs`)

- `PublishReport.jsx:96-107`: on Jira-only sites where `listSpaces` fails, displays `"Confluence is not available on this site, so this report cannot be published to Confluence."`
- `PublishReport.jsx:125-186`: heading `Publish report to Confluence`, fields `Confluence space` (`<Label>` + `<ErrorMessage>`, no `<HelperMessage>`) and `Page title`, button `Publish report`, link `Open the published Confluence report`.
- `report.js:8,148-227,283-311`: builds ADF report with H2/H3 headings, metadata paragraph, `Summary` table (`Impact`, `Issues`), `Findings` table (`Rule`, `Impact`, `Pages/elements affected`, `How to fix`) using `tableHeader` cells; filters links to `http(s)` and `reportUrl` to `https://www.a11ychk.com`; publishes via `POST /wiki/api/v2/pages` (`api.asUser()`) with 5 attempts total on title conflict (original title, then `(2)` through `(5)`).
- `app/test/report.test.mjs:174-217`: unit test verifies `reportAdf` output passes `checkAdf` with zero violations.

## Lead Verification (2026-12-14)

Verified by the lead on 2026-12-14:

- **External MCP enablement**: `admin.atlassian.com` → **Apps → Sites → `<site>` → Connected apps → a11ychk-for-jira** (the Jira entry) → **View app details** → at the bottom, under **TOOLS**, enable **Expose tools to MCP-compatible apps** (single switch for the whole app, not per tool).
- **Pre-connection consent**: User opens **Apps → Accessibility (a11ychk)** once in Jira before connecting remotely so consent is recorded.
- **MCP client connection**: HTTP transport + OAuth against `https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd` (example: `<client> mcp add a11ychk --url https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd` then log in; choose the site and accept). An empty site list means the signed-in account is not on a site where the app is installed with tools enabled.
- **Tool name suffix**: Tool names may carry an environment suffix in the client (for example, `_development` on development installs).
- **Verified MCP flow**: `start-accessibility-scan` → `get-accessibility-scan` (polled until finished) → `create-jira-issues-from-scan` created 4 Jira issues; after the demo page was fixed, a new scan + `create-jira-issues-from-scan` reported `"Closed 4 issue(s) whose violation is gone"`. `check-confluence-page` also works via MCP.
- **Rescan demo page**: `https://www.a11ychk.com/en/demo/forge` creates a personal demo URL (`https://www.a11ychk.com/en/demo/forge/<slot>`, scan exact URL including `/en/` and no trailing slash) and opens its control page. Contains 4 deliberate violations (`image-alt`, `label`, `color-contrast`, `link-name`). **Apply fixes** fixes the page so rescan + Sync to Jira closes all 4 issues; **Reset** returns it to the broken state; the fixed state expires after 24 hours.

## Open `TODO(verify)` Items Kept in Public Drafts

1. Whether a separate judge A11Y Check integration key will be supplied in Devpost testing credentials (`README.md`).
