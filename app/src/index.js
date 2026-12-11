import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import {
  A11ychkError, createScan, deleteKey, getScan, hasKey, isMockMode, saveKey,
} from './lib/a11ychk';
import { checkConfluencePage, pageIdFrom } from './lib/confluence';
import { closeFixedIssues, createIssues, dashboardCounts, getIssueViolation, listProjects } from './lib/jira';
import { defaultReportTitle, listSpaces, publishReport, reportAdf } from './lib/report';

const LATEST_SCAN = 'scan:latest';
const HISTORY = 'scan:history';
const HISTORY_MAX = 30;

// 끝난 검사의 요약을 남겨 대시보드 추이에 쓴다. 같은 검사는 한 번만 넣는다.
async function remember(scan) {
  if (scan.status !== 'done' || !scan.summary) return;
  const history = (await kvs.get(HISTORY)) ?? [];
  if (history.some((h) => h.id === scan.id)) return;
  history.push({
    id: scan.id,
    url: scan.url,
    finishedAt: scan.finishedAt,
    complianceRate: scan.summary.complianceRate,
    violations: scan.summary.totalViolationNodes,
    byImpact: scan.summary.byImpact,
  });
  await kvs.set(HISTORY, history.slice(-HISTORY_MAX));
}
const ADMIN_MODULES = new Set(['jira-admin-page', 'confluence-settings']);

const errorPayload = (e) =>
  e instanceof A11ychkError
    ? { error: { code: e.code, message: e.message, scanId: e.scanId ?? null } }
    : { error: { code: 'unexpected', message: 'Something went wrong. Try again in a moment.' } };

async function startScan(url) {
  try {
    const scan = await createScan({ url });
    await kvs.set(LATEST_SCAN, { id: scan.id, url, createdAt: new Date().toISOString() });
    return { scan };
  } catch (e) {
    // 이미 진행 중인 검사가 있으면 그 검사를 이어서 보여 준다.
    if (e instanceof A11ychkError && e.code === 'concurrent' && e.scanId) {
      await kvs.set(LATEST_SCAN, { id: e.scanId, url, createdAt: new Date().toISOString() });
      return { scan: { id: e.scanId, status: 'running' }, notice: 'concurrent' };
    }
    console.error('startScan failed', e.code ?? e.message);
    return errorPayload(e);
  }
}

async function fetchScan(id) {
  try {
    const scan = await getScan(id);
    await remember(scan);
    return { scan };
  } catch (e) {
    console.error('getScan failed', e.code ?? e.message);
    return errorPayload(e);
  }
}

// ---------- UI resolver ----------
const resolver = new Resolver();

resolver.define('getSetup', async () => ({
  hasKey: await hasKey(),
  demo: isMockMode(),
  latest: (await kvs.get(LATEST_SCAN)) ?? null,
}));

resolver.define('startScan', async ({ payload }) => startScan(payload?.url));

resolver.define('getScan', async ({ payload }) => fetchScan(payload?.id));

resolver.define('listProjects', async () => {
  try {
    return { projects: await listProjects() };
  } catch (e) {
    console.error('listProjects failed', e.status, e.message);
    return { error: { code: 'jira', message: `Could not load projects: ${e.message}` } };
  }
});

// 검사 결과는 화면이 보낸 값을 믿지 않고 a11ychk에서 다시 읽는다.
async function issuesFromScan(scanId, projectKey) {
  const id = scanId || (await kvs.get(LATEST_SCAN))?.id;
  if (!id) return { error: { code: 'noScan', message: 'Run a scan first.' } };
  const fetched = await fetchScan(id);
  if (fetched.error) return fetched;
  if (fetched.scan.status !== 'done') return { error: { code: 'notDone', message: 'The scan has not finished yet.' } };
  try {
    const created = await createIssues({ projectKey, scan: fetched.scan });
    const { closed, stillFailing } = await closeFixedIssues({ projectKey, scan: fetched.scan });
    return { result: { ...created, closed, stillFailing } };
  } catch (e) {
    console.error('createIssues failed', e.status, e.message);
    return { error: { code: 'jira', message: `Jira did not accept the issues: ${e.message}` } };
  }
}

resolver.define('createIssues', async ({ payload }) => issuesFromScan(payload?.scanId, payload?.projectKey));

resolver.define('getIssueViolation', async ({ context }) => {
  const key = context?.extension?.issue?.key;
  if (!key) return { violation: null };
  try {
    return { violation: await getIssueViolation(key) };
  } catch (e) {
    return { error: { code: 'jira', message: e.message } };
  }
});

resolver.define('getDashboard', async ({ context }) => {
  const history = (await kvs.get(HISTORY)) ?? [];
  const projectKey = context?.extension?.gadgetConfiguration?.projectKey;
  try {
    return { counts: await dashboardCounts(projectKey), history, demo: isMockMode() };
  } catch (e) {
    console.error('dashboard failed', e.status, e.message);
    return { history, demo: isMockMode(), error: { code: 'jira', message: `Could not count issues: ${e.message}` } };
  }
});

// 지금 보고 있는 Confluence 페이지(콘텐츠 동작에서 연 경우)나 주어진 페이지를 검사한다.
resolver.define('checkPage', async ({ payload, context }) => {
  const pageId = pageIdFrom(payload?.page ?? context?.extension?.content?.id);
  if (!pageId) return { error: { code: 'noPage', message: 'Give a Confluence page link or page ID.' } };
  try {
    return { result: await checkConfluencePage(pageId) };
  } catch (e) {
    console.error('checkPage failed', e.status, e.message);
    return { error: { code: 'confluence', message: e.message } };
  }
});

resolver.define('listSpaces', async () => {
  try {
    return { spaces: await listSpaces() };
  } catch (e) {
    console.error('listSpaces failed', e.status, e.message);
    return { error: { code: 'confluence', message: `Could not load Confluence spaces: ${e.message}` } };
  }
});

// 웹 검사는 a11ychk에서 다시 읽고, Confluence 페이지 검사는 화면이 가진 결과를 받아 보고서로 게시한다.
async function publishScanReport({ scanId, pageCheck, spaceId, title }) {
  const cleanSpaceId = String(spaceId ?? '').trim();
  if (!cleanSpaceId) return { error: { code: 'noSpace', message: 'Choose a Confluence space first.' } };

  let scan;
  let source;
  if (pageCheck && typeof pageCheck === 'object' && Array.isArray(pageCheck.violations)) {
    scan = pageCheck;
    source = 'confluence-page';
  } else {
    const id = scanId || (await kvs.get(LATEST_SCAN))?.id;
    if (!id) return { error: { code: 'noScan', message: 'Run a scan first.' } };
    const fetched = await fetchScan(id);
    if (fetched.error) return fetched;
    if (fetched.scan.status !== 'done') return { error: { code: 'notDone', message: 'The scan has not finished yet.' } };
    scan = fetched.scan;
    source = 'web-scan';
  }

  try {
    const pageTitle = String(title ?? '').trim() || defaultReportTitle(scan, source);
    const adf = reportAdf(scan, { source });
    const page = await publishReport({ spaceId: cleanSpaceId, title: pageTitle, adf });
    return { page };
  } catch (e) {
    console.error('publishReport failed', e.status, e.message);
    return { error: { code: 'confluence', message: `Could not publish the report: ${e.message}` } };
  }
}

resolver.define('publishReport', async ({ payload }) =>
  publishScanReport({
    scanId: payload?.scanId,
    pageCheck: payload?.pageCheck ?? payload?.result,
    spaceId: payload?.spaceId,
    title: payload?.title,
  }));

// 키 저장·삭제는 Jira 관리자 화면(jira:adminPage)에서 부른 요청만 받는다.
resolver.define('saveKey', async ({ payload, context }) => {
  if (!ADMIN_MODULES.has(context?.moduleKey)) return errorPayload(new A11ychkError(403, 'forbidden', 'Only site admins can change the key.'));
  try {
    await saveKey(payload?.key);
    return { ok: true };
  } catch (e) {
    return errorPayload(e);
  }
});

resolver.define('deleteKey', async ({ context }) => {
  if (!ADMIN_MODULES.has(context?.moduleKey)) return errorPayload(new A11ychkError(403, 'forbidden', 'Only site admins can change the key.'));
  await deleteKey();
  return { ok: true };
});

export const handler = resolver.getDefinitions();

// ---------- Rovo / MCP tools (action 모듈) ----------
// 반환 문자열은 에이전트가 읽는다. 짧고 사실만 담는다.

export async function mcpStartScan(payload) {
  const result = await startScan(payload?.url);
  if (result.error) return `Could not start the scan: ${result.error.message} (code: ${result.error.code})`;
  const prefix = result.notice === 'concurrent' ? 'Another scan was already running; tracking it instead. ' : '';
  return `${prefix}Scan started. Scan id: ${result.scan.id}. Results are usually ready in 1-4 minutes; call get-accessibility-scan with this id.`;
}

export async function mcpGetScan(payload) {
  let id = payload?.scanId;
  if (!id) id = (await kvs.get(LATEST_SCAN))?.id;
  if (!id) return 'No scan id was given and no scan has been run yet. Start one with start-accessibility-scan.';
  const result = await fetchScan(id);
  if (result.error) return `Could not get the scan: ${result.error.message} (code: ${result.error.code})`;
  const s = result.scan;
  if (s.status === 'queued' || s.status === 'running') return `Scan ${s.id} of ${s.url} is still ${s.status}. Check again in about 15 seconds.`;
  if (s.status === 'failed') return `Scan ${s.id} of ${s.url} failed: ${s.error ?? 'unknown error'}.`;

  const { summary, violations } = s;
  const lines = violations.slice(0, 20).map((v) =>
    `- [${v.impact}] ${v.title} (rule ${v.ruleId}; WCAG ${v.wcag.join(', ') || 'best practice'}${v.kwcag.length ? `; KWCAG ${v.kwcag.map((k) => `${k.number} ${k.name}`).join(', ')}` : ''}) at ${v.pageUrl} selector \`${v.selector}\` signature ${v.signature}`
  );
  return [
    `${s.demo ? '[Demo data] ' : ''}Scan ${s.id} of ${s.url} is done. Compliance rate ${summary.complianceRate}%.`,
    `${summary.totalViolationNodes} violating elements across ${summary.totalViolations} rules: critical ${summary.byImpact.critical}, serious ${summary.byImpact.serious}, moderate ${summary.byImpact.moderate}, minor ${summary.byImpact.minor}.`,
    ...lines,
    violations.length > 20 ? `...and ${violations.length - 20} more.` : '',
    s.reportUrl ? `Full report: ${s.reportUrl}` : '',
  ].filter(Boolean).join('\n');
}

export async function mcpCreateIssues(payload) {
  const projectKey = String(payload?.projectKey ?? '').trim().toUpperCase();
  const out = await issuesFromScan(payload?.scanId, projectKey);
  if (out.error) return `Could not create issues: ${out.error.message}`;
  const { created, skipped, total } = out.result;
  return [
    `${total} rule/page groups considered (best-practice advisories excluded).`,
    `Created ${created.length} issue(s)${created.length ? `: ${created.map((c) => c.key).join(', ')}` : ''}.`,
    skipped.length ? `Skipped ${skipped.length} already tracked: ${skipped.map((c) => c.key).join(', ')}.` : '',
    out.result.closed.length ? `Closed ${out.result.closed.length} issue(s) whose violation is gone: ${out.result.closed.join(', ')}.` : '',
  ].filter(Boolean).join('\n');
}

export async function mcpCheckConfluencePage(payload) {
  const pageId = pageIdFrom(payload?.page);
  if (!pageId) return 'Give a Confluence page link (…/pages/123456/…) or a numeric page ID.';
  try {
    const r = await checkConfluencePage(pageId, payload?.language === 'ko' ? 'ko' : 'en');
    const lines = r.violations.slice(0, 25).map((v) =>
      `- [${v.impact}] ${v.title} — ${v.selector}${v.wcag.length ? ` (WCAG ${v.wcag.join(', ')})` : ' (best practice)'}${v.kwcag.length ? ` (KWCAG ${v.kwcag.map((k) => k.number).join(', ')})` : ''}. Fix: ${v.help.split('\n')[0]}`);
    return [
      `Checked Confluence page "${r.title}" (${r.url}): ${r.summary.checkedElements} elements, ${r.summary.totalViolationNodes} problems.`,
      ...lines,
      r.violations.length > 25 ? `...and ${r.violations.length - 25} more.` : '',
      r.violations.length ? '' : 'No document-level accessibility problems found. Contrast and keyboard behaviour are not checked here.',
    ].filter(Boolean).join('\n');
  } catch (e) {
    return `Could not check the page: ${e.message}`;
  }
}

export async function mcpPublishReport(payload) {
  const spaceKey = String(payload?.spaceKey ?? '').trim();
  if (!spaceKey) return 'Give a Confluence space key (for example ENG) to publish the report in.';
  let spaces;
  try {
    spaces = await listSpaces();
  } catch (e) {
    return `Could not load Confluence spaces: ${e.message}`;
  }
  const space = spaces.find((s) => String(s.key).toLowerCase() === spaceKey.toLowerCase());
  if (!space) {
    const available = spaces.slice(0, 10).map((s) => s.key).join(', ');
    return `Could not find a Confluence space with key "${spaceKey}".${available ? ` Available spaces: ${available}.` : ''}`;
  }
  const out = await publishScanReport({
    scanId: payload?.scanId,
    spaceId: space.id,
    title: payload?.title,
  });
  if (out.error) return `Could not publish the report: ${out.error.message}`;
  const { id, url, title } = out.page;
  return `Published accessibility report "${title}" to space ${space.key} (page id ${id})${url ? `: ${url}` : '.'}`;
}
