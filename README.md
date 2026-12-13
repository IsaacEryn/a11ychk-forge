# a11ychk for Jira & Confluence

An Atlassian Forge app that scans public web pages and Confluence documents for WCAG 2.2 AA and KWCAG 2.2 accessibility issues, tracks web findings in Jira, exposes accessibility tools to coding agents via Atlassian MCP (`rovo:mcp`), closes resolved Jira issues on rescan, and reports progress on Jira dashboards and Confluence pages.

## Features

- **Web page scanning (Jira & Confluence)**: Open **Accessibility (a11ychk)** in Jira or Confluence, enter a public `http://` or `https://` address in **Page URL**, and click **Scan URL**. Scans run asynchronously on A11Y Check (`https://www.a11ychk.com/api/v1/scans`) and the page polls automatically until results return (typically 1–4 minutes).
- **Jira issue sync & auto-close on rescan**: From a finished web scan in Jira, pick a project under **Project for new issues** and click **Sync to Jira**.
  - Groups failing elements into one Jira issue per failing rule per page (skipping best-practice advisories).
  - Selects issue type `Bug` if available, then `Task`, then the first non-subtask type.
  - Adds labels (`a11ychk`, `a11ychk-<signature>`, `a11y-<impact>`), an `a11ychk` issue entity property, and an ADF description with page URL, impact, WCAG/KWCAG criteria, up to 15 failing CSS selectors and HTML snippets, failure details, and fix guidance.
  - On rescan of the same page, open `a11ychk` issues whose violation no longer appears are marked `resolved`, commented with the UTC rescan timestamp, and transitioned to a `Done` status category when an available transition exists.
  - `TODO(verify)`: Verify duplicate-issue skipping when syncing the same scan twice (`app/src/lib/jira.js` currently checks `l.startsWith('a11ychk-v')` while grouped issue labels use `a11ychk-g1_...`).
- **Jira issue panel**: The **Accessibility** panel on Jira issues displays the impact lozenge, current status (`Still failing` or `Fixed in last scan`), rule name and ID, WCAG/KWCAG criteria, failing element count and selector, a link to open the page, and the last checked UTC timestamp.
- **Confluence document accessibility check (in-Forge, zero egress)**:
  - Run **Check accessibility** from any Confluence page's `...` menu, or open **Accessibility (a11ychk)** in Confluence, paste a page link or numeric ID into **Confluence page link or ID**, and click **Check page**.
  - Parses Confluence Atlas Document Format (ADF) inside Forge without sending page content outside Atlassian.
  - Checks 7 author-fixable rules mapped to WCAG 2.2 AA and KWCAG 2.2:
    1. Missing image alt text (`image-alt`, critical)
    2. Links without discernible text (`link-name`, serious)
    3. Tables without a header row or column (`doc-table-header`, serious)
    4. Short bold-only paragraphs used as headings (`p-as-heading`, serious)
    5. Generic link text such as "click here", "more", or Korean equivalents (`doc-generic-link-text`, moderate)
    6. Skipped heading levels (`heading-order`, moderate)
    7. Empty headings (`empty-heading`, minor)
  - Anchors findings to the nearest preceding heading (for example, `Image 1, under "Setup"`) and shows plain-language fix steps.
- **Jira dashboard gadget**: Add **Accessibility overview (a11ychk)** to a Jira dashboard to view last-scan compliance rate, point change since the previous scan, open and fixed `a11ychk` issue counts, an **Open issues by impact** donut chart, and a **Compliance rate by scan** line chart across up to 30 stored scans. Plain-text summaries accompany every chart for screen-reader users.
- **Confluence report publishing**: Under **Publish report to Confluence** (available after both web scans and Confluence page checks), pick a **Confluence space**, edit **Page title** if desired, and click **Publish report**. Generates an accessible ADF report page (H2/H3 structure, table headers, impact summary, grouped findings, and fix guidance) and retries up to 5 suffixed titles on title conflict.
- **Atlassian MCP tools (`rovo:mcp`)**: Exposes 5 tools under `a11ychk accessibility` so MCP-connected coding agents can run scans, inspect findings, sync and close Jira issues, check Confluence pages, and publish Confluence reports.

## Installation & Setup

### 1. Install the app

1. Open the installation link: `<INSTALL_LINK>`
2. Choose the Jira Cloud and/or Confluence Cloud site to install the app into and approve the requested scopes (`storage:app`, `read:jira-work`, `write:jira-work`, `read:page:confluence`, `write:page:confluence`, `read:space:confluence`).

### 2. Connect an A11Y Check integration key (required for web page scans)

Confluence document checks work immediately with no key. To scan public web pages:

1. Create an integration key on A11Y Check at `https://www.a11ychk.com/en/mypage/integrations` (**A11Y Check → My page → Integration keys**). The key starts with `a11y_` and is 48 characters long.
2. In Jira, go to **Apps → Manage apps → a11ychk settings** (or **a11ychk settings** in Confluence global settings) as a site admin.
3. Paste the key into **Integration key** and click **Save key**. The key is stored as an encrypted Forge app secret (`kvs.setSecret`) and can be removed at any time with **Remove key**.

### 3. Scan a target URL and choose a Jira project

Target URLs are entered directly on the app's global page rather than in a separate Jira project settings screen:

1. In Jira, open **Apps → Accessibility (a11ychk)**.
2. Enter a public `http://` or `https://` URL in **Page URL** and click **Scan URL**. The most recently scanned URL is saved in Forge app storage (`scan:latest`) and reloads automatically when you reopen the page.
3. After the scan finishes, select the Jira project under **Project for new issues** (lists projects where you have issue-create permission) and click **Sync to Jira**.

## How Judges Can Try It

1. **Install** the app onto a Jira + Confluence Cloud site using `<INSTALL_LINK>`.
2. **Test Confluence page checks (no external key needed)**:
   - Create or open a Confluence page with an image missing alt text, a skipped heading level (e.g., H1 to H3), a table without a header row, or a link labelled "click here".
   - Open the page `...` menu and choose **Check accessibility**.
   - Inspect the findings table (**Impact**, **Problem**, **Where**, **How to fix**), then choose a **Confluence space** and click **Publish report** to create a Confluence report page.
3. **Test web scanning, Jira tracking, dashboard, and reporting**:
   - Add an A11Y Check integration key on **a11ychk settings** (create one at `https://www.a11ychk.com/en/mypage/integrations` — `TODO(verify)`: note if a judge test key is supplied separately in submission testing credentials).
   - Open **Apps → Accessibility (a11ychk)** in Jira, enter any public web page URL in **Page URL**, and click **Scan URL**.
   - Once finished (1–4 minutes), select a Jira project under **Project for new issues** and click **Sync to Jira**.
   - Open one of the created Jira issues to inspect the ADF description and the **Accessibility** issue panel.
   - Add the **Accessibility overview (a11ychk)** gadget to a Jira dashboard to view open issue counts and compliance trend.
   - Under **Publish report to Confluence**, pick a space and click **Publish report**, then follow **Open the published Confluence report**.
4. **Test auto-close on rescan**:
   - Fix one of the reported accessibility issues on a public page you control, run **Scan URL** again, and click **Sync to Jira** for the same project. The resolved Jira issue receives a verification comment, its **Accessibility** panel switches to `Fixed in last scan`, and it transitions to `Done`.
5. **Test MCP tools**:
   - Connect an MCP client to your Atlassian site's MCP server (`TODO(verify)`: confirm exact MCP client registration steps for judge sites using `rovo:mcp` module `a11ychk-mcp`).
   - Run `check-confluence-page`, `start-accessibility-scan`, `get-accessibility-scan`, `create-jira-issues-from-scan`, and `publish-confluence-report` listed below.

## MCP Tools Available

Declared in `app/manifest.yml` under `rovo:mcp` (`key: a11ychk-mcp`, `name: a11ychk accessibility`):

| Tool key | Action name | Inputs | What it does |
| --- | --- | --- | --- |
| `start-accessibility-scan` | Start accessibility scan | `url` (required) | Starts a WCAG 2.2 AA and KWCAG 2.2 scan of one public web page on A11Y Check and returns a `scanId`. If another scan is already running, tracks the active scan. |
| `get-accessibility-scan` | Get accessibility scan results | `scanId` (optional) | Returns scan status (`queued`, `running`, `done`, `failed`) and, when finished, compliance rate, impact counts, and up to 20 violations with rule ID, WCAG/KWCAG criteria, CSS selector, and signature. Defaults to the latest scan on the site. |
| `create-jira-issues-from-scan` | Sync scan to Jira issues | `projectKey` (required), `scanId` (optional) | Creates one Jira issue per failing rule per page (excluding best-practice advisories) and closes open `a11ychk` issues whose violation no longer appears on the scanned page. Defaults to the latest scan. |
| `check-confluence-page` | Check Confluence page accessibility | `page` (required), `language` (optional: `en` default or `ko`) | Statically checks a Confluence page URL or numeric page ID inside Forge for 7 author-fixable rules, returning up to 25 findings with WCAG/KWCAG criteria and fix guidance. |
| `publish-confluence-report` | Publish accessibility report to Confluence | `spaceKey` (required), `scanId` (optional), `title` (optional) | Publishes a finished web scan as a Confluence ADF report page in the specified space. Defaults to the latest scan and an automatic title with host and date. |

## Privacy & Permissions

- **Minimal egress**: External network calls are restricted in `app/manifest.yml` to `https://www.a11ychk.com`. Only the public web page URL submitted for scanning is sent to A11Y Check (`app/src/lib/a11ychk.js`). No Atlassian personal data (account IDs, user names, emails) is transmitted or stored externally.
- **In-Forge Confluence checks**: Confluence page checks read ADF via `api.asUser()` and run completely inside Forge; page content never leaves Atlassian.
- **User-scoped access**: All Jira and Confluence REST API calls use `api.asUser()`, enforcing each user's existing project, issue, space, and page permissions.
- **Secret storage**: The A11Y Check integration key is stored via Forge KVS encrypted secrets (`kvs.setSecret`) and can only be saved or removed from the site admin settings modules (`jira-admin-page`, `confluence-settings`).

## Engine Licence

Rule titles, WCAG 2.2 AA and KWCAG 2.2 criteria mappings, and fix guidance used by the in-Forge Confluence document checker (`app/src/generated/catalog.json`) are generated from the **a11ychk** core rule catalog (`packages/core`), which is licensed under the **Apache License 2.0** (`Apache-2.0`).
