# a11ychk for Jira & Confluence

An Atlassian Forge app for software teams working in Jira and Confluence. It scans public web pages via **A11Y Check** (`https://www.a11ychk.com`, an external web accessibility checking service run by the same author as this app) and checks Confluence pages inside Forge against WCAG 2.2 AA and Korean Web Content Accessibility Guidelines 2.2 (KWCAG 2.2). Web findings can be synced to Jira issues, inspected and rescanned through Atlassian MCP (`rovo:mcp`), closed on rescan, and summarized on Jira dashboards and Confluence pages.

Demo video (3:22, English and Korean captions): https://youtu.be/ikiNfV2_WQM

Confluence page checks and Confluence report publishing require Confluence on the same Atlassian site. Jira-only sites can run web scans, sync and close Jira issues, and use the Jira dashboard gadget.

## Features

- **Web page scanning (Jira and Confluence)**: Open **Accessibility (a11ychk)** in Jira or Confluence, enter a public `http://` or `https://` address in **Page URL**, and click **Scan URL**. Scans run asynchronously on A11Y Check (`https://www.a11ychk.com/api/v1/scans`), and the page polls automatically until results return (typically 1–4 minutes).
- **Jira issue sync and auto-close on rescan**: From a finished web scan in Jira, pick a project under **Project for new issues** and click **Sync to Jira**.
  - Groups failing elements into one Jira issue per failing rule per page (skipping best-practice advisories).
  - Selects issue type `Bug` if available, then `Task`, then the first non-subtask type.
  - Adds labels (`a11ychk`, `a11ychk-<signature>`, `a11y-<impact>`), an `a11ychk` issue entity property, and an ADF description with page URL, impact, WCAG/KWCAG criteria, up to 15 failing CSS selectors and HTML snippets, failure details, and fix guidance.
  - On rescan of the same page, open `a11ychk` issues whose rule no longer fails are marked `resolved`, commented with the UTC rescan timestamp, and transitioned to a `Done` status category when an available transition exists.
- **Jira issue panel**: The **Accessibility** panel on Jira issues shows the impact lozenge, current status (`Still failing` or `Fixed in last scan`), rule name and ID, WCAG/KWCAG criteria, failing element count and selector, a link to open the page, and a UTC timestamp (when the failure was last seen, or when a rescan confirmed the fix).
- **Confluence document accessibility check (in-Forge, requires Confluence)**:
  - Open **Check accessibility** from any Confluence page's `...` menu, or open **Accessibility (a11ychk)** in Confluence, paste a numeric page ID or a Confluence page URL containing `/pages/<id>` or `pageId=<id>` into **Confluence page link or ID**, and click **Check page**.
  - Parses Confluence Atlas Document Format (ADF) inside Forge without sending page content outside Atlassian.
  - Checks 7 author-fixable rules mapped to WCAG 2.2 AA and KWCAG 2.2:
    1. Missing image alt text (`image-alt`, critical)
    2. Links without discernible text (`link-name`, serious)
    3. Tables without a header row or column (`doc-table-header`, serious)
    4. Short bold-only paragraphs used as headings (`p-as-heading`, serious)
    5. Generic link text such as "click here", "more", or Korean equivalents (`doc-generic-link-text`, moderate)
    6. Skipped heading levels (`heading-order`, moderate)
    7. Empty headings (`empty-heading`, minor)
  - Image, table, and link findings are located relative to the nearest preceding heading (for example, `Image "diagram.png", under "Setup"`). Heading and bold-paragraph findings show their own text.
- **Jira dashboard gadget**: Add **Accessibility overview (a11ychk)** to a Jira dashboard to view last-scan compliance rate, point change since the previous scan, open and fixed `a11ychk` issue counts, an **Open issues by impact** bar chart (Critical, Serious, Moderate, Minor), and a **Compliance rate by scan** line chart across up to 30 stored scans. Plain-text summaries accompany each chart alongside explicit form labels across the app UI, following WCAG 2.2 AA practices.
- **Confluence report publishing (requires Confluence)**: Under **Publish report to Confluence** (available after both web scans and Confluence page checks), pick a **Confluence space**, edit **Page title** if desired, and click **Publish report**. The generated ADF report uses H2/H3 heading structure and table header cells, passes the app's own document checks, and tries up to 5 titles total on title conflict (the original title, then `(2)` through `(5)`).
- **Atlassian MCP tools (`rovo:mcp`)**: Exposes 5 tools under `a11ychk accessibility` so MCP-capable coding agents can start scans, inspect results, sync and close Jira issues, check Confluence pages, and publish Confluence reports.

## Installation & Setup

### 1. Install the app

1. Open the installation link. For Codegeist judges, the link is in the testing instructions on the Devpost submission.
2. Choose the Jira Cloud and/or Confluence Cloud site to install the app into and approve the requested scopes (`storage:app`, `read:jira-work`, `write:jira-work`, `read:page:confluence`, `write:page:confluence`, `read:space:confluence`).

### 2. Connect an A11Y Check integration key (required for web page scans)

Confluence document checks work immediately with no key. To scan public web pages:

1. Create an integration key on A11Y Check at `https://www.a11ychk.com/en/mypage/integrations` (**A11Y Check → My page → Integration keys**). The key starts with `a11y_` and is 48 characters long.
2. As a site admin, open **Jira settings (gear icon) → Apps → a11ychk settings** in the left menu (or **a11ychk settings** in Confluence global settings).
3. Paste the key into **Integration key** and click **Save key**. The key is stored as an encrypted Forge app secret (`kvs.setSecret`) and can be removed at any time with **Remove key**.

### 3. Scan a target URL and sync to Jira

1. In Jira, open **Apps → Accessibility (a11ychk)**.
2. Enter a public `http://` or `https://` URL in **Page URL** and click **Scan URL**. The most recently scanned URL is stored in Forge app storage (`scan:latest`) and reloads when you reopen the page.
3. After the scan finishes, select a project under **Project for new issues** (lists projects where you have issue-create permission) and click **Sync to Jira**.

### 4. Add the dashboard gadget

1. In Jira, go to **Dashboards** and create a new dashboard or edit an existing one.
2. Click **Add gadget**, search for **Accessibility overview (a11ychk)**, and click **Add**.

### 5. Connect an external MCP client (optional)

1. As a site admin, go to `admin.atlassian.com` → **Apps → Sites → `<site>` → Connected apps → a11ychk-for-jira** (the Jira entry) → **View app details**. At the bottom, under **TOOLS**, enable **Expose tools to MCP-compatible apps** (this single switch applies to the whole app, not per tool).
2. Open the app once in Jira (**Apps → Accessibility (a11ychk)**) so your Atlassian account has consented to the app.
3. Add the server URL `https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd` to an MCP client that supports HTTP transport and OAuth. For example, in a terminal coding agent:

   ```sh
   <client> mcp add a11ychk --url https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd
   ```

   Then log in. On the Atlassian consent screen, choose the site and accept. If the site list is empty, you are signed in with an account that is not on a site where the app is installed with tools enabled.
4. Note that tool names may carry an environment suffix in the client (for example, `_development` on development installs).

## How Judges Can Try It

1. **Install** the app onto a Jira Cloud site (with Confluence on the same site to test Confluence features) using the installation link in the Devpost testing instructions.
2. **Test Confluence page checks (no external key needed)**:
   - Create or open a Confluence page with an image missing alt text, a skipped heading level (for example, H1 to H3), a table without a header row, or a link labelled "click here".
   - Open the page `...` menu and choose **Check accessibility**.
   - Review the findings table (**Impact**, **Problem**, **Where**, **How to fix**), then choose a **Confluence space** and click **Publish report**.
3. **Test web scanning, Jira tracking, dashboard, and reporting**:
   - Add an A11Y Check integration key on **a11ychk settings**. A judge key is provided in the Devpost testing instructions, or you can create your own at `https://www.a11ychk.com/en/mypage/integrations`.
   - Open `https://www.a11ychk.com/en/demo/forge` to generate a personal demo URL (`https://www.a11ychk.com/en/demo/forge/<slot>`) and open its control page. The demo page contains 4 deliberate violations (`image-alt`, `label`, `color-contrast`, `link-name`).
   - Open **Apps → Accessibility (a11ychk)** in Jira, enter that exact demo URL (including `/en/` and no trailing slash) in **Page URL**, and click **Scan URL**.
   - Once finished (1–4 minutes), choose a Jira project under **Project for new issues** (on a brand-new site, create any Jira project first so the list is not empty) and click **Sync to Jira** to create 4 Jira issues.
   - Open a created Jira issue to view the ADF description and the **Accessibility** issue panel.
   - Add the **Accessibility overview (a11ychk)** gadget to a Jira dashboard (**Dashboards → create/edit → Add gadget**) to view open issue counts and compliance trend.
   - If Confluence is on the same site, pick a **Confluence space** under **Publish report to Confluence**, click **Publish report**, and open **Open the published Confluence report**.
4. **Test auto-close on rescan**:
   - On the demo control page (`https://www.a11ychk.com/en/demo/forge/<slot>/control`, the page that opened when you created the demo URL), press **Apply fixes**.
   - Scan the exact same demo URL (`https://www.a11ychk.com/en/demo/forge/<slot>`) again and click **Sync to Jira** for the same project. All 4 Jira issues receive verification comments, their **Accessibility** panels switch to `Fixed in last scan`, and they transition to `Done`.
   - Press **Reset** on the control page to return the demo page to the broken state. The fixed state expires automatically after 24 hours.
5. **Test MCP tools**:
   - Complete **Connect an external MCP client** above (enable **Expose tools to MCP-compatible apps**, open **Apps → Accessibility (a11ychk)** once in Jira, then add `https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd` and complete OAuth sign-in).
   - Run `start-accessibility-scan` on the demo URL, poll `get-accessibility-scan` until finished, and call `create-jira-issues-from-scan` to create 4 issues. After pressing **Apply fixes** on the demo control page, run a new scan and `create-jira-issues-from-scan` to see `Closed 4 issue(s) whose violation is gone`. You can also test `check-confluence-page` and `publish-confluence-report` via MCP.

## MCP Tools Available

Declared in `app/manifest.yml` under `rovo:mcp` (`key: a11ychk-mcp`, `name: a11ychk accessibility`):

| Tool key | Action name | Inputs | What it does |
| --- | --- | --- | --- |
| `start-accessibility-scan` | Start accessibility scan | `url` (required) | Starts a WCAG 2.2 AA and KWCAG 2.2 scan of one public web page on A11Y Check and returns a `scanId`. If another scan is already running, tracks the active scan. |
| `get-accessibility-scan` | Get accessibility scan results | `scanId` (optional) | Returns scan status (`queued`, `running`, `done`, `failed`) and, when finished, compliance rate, impact counts, and up to 20 violations with rule ID, WCAG/KWCAG criteria, CSS selector, and signature. Defaults to the latest scan on the site. |
| `create-jira-issues-from-scan` | Sync scan to Jira issues | `projectKey` (required), `scanId` (optional) | Creates one Jira issue per failing rule per page (excluding best-practice advisories) and closes open `a11ychk` issues whose violation no longer appears on the scanned page. Defaults to the latest scan. |
| `check-confluence-page` | Check Confluence page accessibility | `page` (required), `language` (optional: `en` default or `ko`) | Statically checks a Confluence page URL (`/pages/<id>` or `pageId=<id>`) or numeric page ID inside Forge for 7 author-fixable rules, returning up to 25 findings with WCAG/KWCAG criteria and fix guidance (English or Korean). |
| `publish-confluence-report` | Publish accessibility report to Confluence | `spaceKey` (required), `scanId` (optional), `title` (optional) | Publishes a finished web scan as a Confluence ADF report page in the specified space. Defaults to the latest scan and an automatic title with host and date. |

## Privacy & Permissions

- **What goes to A11Y Check**: External backend egress in `app/manifest.yml` is limited to `https://www.a11ychk.com`. Web scan requests send the public page URL to scan, the site's integration key in the `Authorization` header (which identifies the A11Y Check account), and a language parameter (`lang=en`, `Accept-Language: en`). A11Y Check stores the scanned URL and scan results. No Atlassian user data (account IDs, names, emails) and no Confluence content leaves Atlassian.
- **In-Forge Confluence checks**: Confluence page checks read ADF via `api.asUser()` and run completely inside Forge; page content never leaves Atlassian.
- **User-scoped access**: All Jira and Confluence REST API calls use `api.asUser()`, enforcing each user's existing project, issue, space, and page permissions.
- **Secret storage**: The A11Y Check integration key is stored via Forge KVS encrypted secrets (`kvs.setSecret`) and can only be saved or removed from the site admin settings modules (`jira-admin-page`, `confluence-settings`).

## Licence

This app is licensed under the **Apache License 2.0** (`Apache-2.0`); see [LICENSE](LICENSE). Rule titles, WCAG 2.2 AA and KWCAG 2.2 criteria mappings, and fix guidance used by the in-Forge Confluence document checker (`app/src/generated/catalog.json`) are generated from the Apache-2.0 A11Y Check core package (`packages/core`).
