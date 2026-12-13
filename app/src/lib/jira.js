// 위반을 Jira 이슈로 옮기는 부분. 모든 요청은 asUser()로 보내서, 누른 사람이 그 프로젝트에
// 이슈를 만들 권한이 있을 때만 만들어지게 한다(Jira가 권한을 검사한다).
import api, { route } from '@forge/api';
import { createHash } from 'node:crypto';

export const PROPERTY_KEY = 'a11ychk';
export const BASE_LABEL = 'a11ychk';
export const signatureLabel = (signature) => `${BASE_LABEL}-${signature}`;

const IMPACT_RANK = { critical: 0, serious: 1, moderate: 2, minor: 3 };
const normalizeUrl = (url) => String(url).replace(/#.*$/, '').replace(/\/$/, '');

// 요소마다 이슈를 만들면 한 페이지에서 수십 개가 생긴다. 페이지마다 규칙 하나에 이슈 하나로 묶는다.
// 묶음 서명(g1_)은 규칙과 페이지로 만들어 재검사 때도 같다. 요소별 서명(v1_)은 목록에 남긴다.
export function groupViolations(violations) {
  const groups = new Map();
  for (const v of violations) {
    const id = `g1_${createHash('sha256').update(`${v.ruleId}|${normalizeUrl(v.pageUrl)}`).digest('hex').slice(0, 32)}`;
    if (!groups.has(id)) groups.set(id, { ...v, signature: id, elements: [] });
    const g = groups.get(id);
    if (IMPACT_RANK[v.impact] < IMPACT_RANK[g.impact]) g.impact = v.impact;
    g.elements.push({ selector: v.selector, html: v.html, signature: v.signature, description: v.description });
  }
  return [...groups.values()];
}

async function jira(method, path, body) {
  const res = await api.asUser().requestJira(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const detail = data?.errorMessages?.join(' ') || Object.values(data?.errors ?? {}).join(' ') || `HTTP ${res.status}`;
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return data;
}

// 이슈를 만들 수 있는 프로젝트만 보여 준다.
export async function listProjects() {
  const data = await jira('GET', route`/rest/api/3/project/search?action=create&maxResults=100&orderBy=name`);
  return data.values.map((p) => ({ id: p.id, key: p.key, name: p.name }));
}

// Bug가 있으면 Bug, 없으면 Task, 그것도 없으면 하위 작업이 아닌 첫 유형.
async function pickIssueType(projectKey) {
  const data = await jira('GET', route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?maxResults=50`);
  const types = (data.issueTypes ?? data.values ?? []).filter((t) => !t.subtask);
  return types.find((t) => t.name === 'Bug') ?? types.find((t) => t.name === 'Task') ?? types[0];
}

// 이미 이슈가 있는 서명을 찾는다. 라벨 검색이라 entity property 색인 모듈이 필요 없다.
async function findExisting(projectKey, signatures) {
  const found = new Map();
  for (let i = 0; i < signatures.length; i += 50) {
    const chunk = signatures.slice(i, i + 50);
    const signaturesByLabel = new Map(chunk.map((signature) => [signatureLabel(signature), signature]));
    const labels = [...signaturesByLabel.keys()].map((label) => `"${label}"`).join(', ');
    let nextPageToken;
    do {
      const data = await jira('POST', route`/rest/api/3/search/jql`, {
        jql: `project = "${projectKey}" AND labels in (${labels})`,
        fields: ['labels'],
        maxResults: 100,
        nextPageToken,
      });
      for (const issue of data.issues ?? []) {
        for (const label of issue.fields.labels) {
          const signature = signaturesByLabel.get(label);
          if (signature !== undefined && !found.has(signature)) found.set(signature, issue.key);
        }
      }
      nextPageToken = data.nextPageToken;
    } while (nextPageToken);
  }
  return found;
}

// ---------- 이슈 본문(ADF) ----------
const text = (t, marks) => ({ type: 'text', text: String(t), ...(marks ? { marks } : {}) });
const para = (...content) => ({ type: 'paragraph', content });
const heading = (t) => ({ type: 'heading', attrs: { level: 3 }, content: [text(t)] });
// http(s)가 아닌 주소는 링크로 만들지 않고 글자로만 넣는다.
const link = (label, href) =>
  /^https?:\/\//i.test(String(href)) ? text(label, [{ type: 'link', attrs: { href } }]) : text(label);
// 개선 안내는 마크다운이다. 백틱으로 감싼 부분만 코드 서식으로 바꾸고 나머지는 글자 그대로 둔다.
const inlineMarkdown = (md) =>
  String(md).split(/(`[^`]+`)/).filter(Boolean).map((part) =>
    part.startsWith('`') && part.endsWith('`') ? text(part.slice(1, -1), [{ type: 'code' }]) : text(part));

function descriptionOf(v, scan) {
  const criteria = [
    v.wcag.length ? `WCAG ${v.wcag.join(', ')}` : 'Best practice (not a WCAG failure)',
    ...v.kwcag.map((k) => `KWCAG ${k.number} ${k.name} (${k.ksNo})`),
  ];
  return {
    type: 'doc',
    version: 1,
    content: [
      para(text('Page: ', [{ type: 'strong' }]), link(v.pageUrl, v.pageUrl)),
      para(text('Impact: ', [{ type: 'strong' }]), text(`${v.impact} · level ${v.level}`)),
      para(text('Criteria: ', [{ type: 'strong' }]), text(criteria.join(' · '))),
      heading(`Failing elements (${v.elements.length})`),
      // HTML 조각은 코드 블록의 글자로만 넣는다. 많으면 앞 15개만 넣고 나머지는 보고서로 보낸다.
      ...v.elements.slice(0, 15).flatMap((el) => [
        para(text(el.selector, [{ type: 'code' }])),
        { type: 'codeBlock', attrs: { language: 'html' }, content: [text(el.html || '(no snippet)')] },
      ]),
      ...(v.elements.length > 15 ? [para(text(`…and ${v.elements.length - 15} more. See the full report.`))] : []),
      heading('What fails'),
      { type: 'codeBlock', attrs: {}, content: [text(v.elements[0]?.description || v.title)] },
      heading('How to fix'),
      ...String(v.help || v.title).split(/\n{2,}/).map((block) => para(...inlineMarkdown(block.replace(/\n/g, ' ')))),
      ...(v.helpUrl ? [para(link('Rule documentation', v.helpUrl))] : []),
      ...(scan.reportUrl ? [para(link('Full A11Y Check report', scan.reportUrl))] : []),
      para(text(`Tracked by a11ychk · signature ${v.signature}`, [{ type: 'em' }])),
    ],
  };
}

const pathOf = (url) => {
  try {
    return new URL(url).pathname || '/';
  } catch {
    return url;
  }
};

// 검사 결과의 위반마다 이슈 하나. 이미 있는 서명은 건너뛴다.
export async function createIssues({ projectKey, scan, includeBestPractice = false }) {
  // JQL에 그대로 들어가므로 프로젝트 키 형식을 먼저 확인한다.
  if (!/^[A-Z][A-Z0-9_]{0,49}$/.test(String(projectKey))) throw new Error('Choose a project first.');
  const violations = groupViolations(scan.violations.filter((v) => includeBestPractice || !v.bestPractice));
  if (!violations.length) return { created: [], skipped: [], total: 0 };

  const existing = await findExisting(projectKey, violations.map((v) => v.signature));
  const toCreate = violations.filter((v) => !existing.has(v.signature));
  const issueType = await pickIssueType(projectKey);
  if (!issueType) throw new Error(`Project ${projectKey} has no issue type that can hold a violation.`);

  const created = [];
  for (let i = 0; i < toCreate.length; i += 50) {
    const chunk = toCreate.slice(i, i + 50);
    const data = await jira('POST', route`/rest/api/3/issue/bulk`, {
      issueUpdates: chunk.map((v) => ({
        fields: {
          project: { key: projectKey },
          issuetype: { id: issueType.id },
          summary: `[a11y] ${v.title} (${pathOf(v.pageUrl)}${v.elements.length > 1 ? `, ${v.elements.length} elements` : ''})`.slice(0, 250),
          labels: [BASE_LABEL, signatureLabel(v.signature), `a11y-${v.impact}`],
          description: descriptionOf(v, scan),
        },
        properties: [{
          key: PROPERTY_KEY,
          value: {
            signature: v.signature,
            ruleId: v.ruleId,
            title: v.title,
            impact: v.impact,
            level: v.level,
            wcag: v.wcag,
            kwcag: v.kwcag.map(({ number, ksNo, name, slug }) => ({ number, ksNo, name, slug })),
            pageUrl: v.pageUrl,
            selector: v.selector,
            elementCount: v.elements.length,
            firstScanId: scan.id,
            lastSeenScanId: scan.id,
            lastSeenAt: scan.finishedAt ?? new Date().toISOString(),
            state: 'open',
          },
        }],
      })),
    });
    // 실패한 항목은 errors[].failedElementNumber로 오고, issues에는 성공한 것만 순서대로 온다.
    const failed = new Set((data.errors ?? []).map((e) => e.failedElementNumber));
    const okIndexes = chunk.map((_, n) => n).filter((n) => !failed.has(n));
    data.issues?.forEach((issue, n) => {
      const g = chunk[okIndexes[n]];
      created.push({ key: issue.key, signature: g.signature, elements: g.elements.map((e) => e.signature) });
    });
    if (data.errors?.length) {
      console.error('bulk create partial failure', JSON.stringify(data.errors.map((e) => e.elementErrors?.errors ?? e)));
    }
  }

  return {
    created,
    skipped: [...existing.entries()].map(([signature, key]) => ({
      signature,
      key,
      elements: violations.find((g) => g.signature === signature)?.elements.map((e) => e.signature) ?? [],
    })),
    total: violations.length,
  };
}

export async function getIssueViolation(issueKey) {
  try {
    const data = await jira('GET', route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`);
    return data?.value ?? null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

// ---------- 재검사로 닫기 ----------
const normalizePage = (url) => String(url).replace(/#.*$/, '').replace(/\/$/, '');

// 완료 상태 범주(done)로 가는 전환을 찾는다. 워크플로마다 이름이 달라서 범주로 고른다.
async function doneTransition(issueKey) {
  const data = await jira('GET', route`/rest/api/3/issue/${issueKey}/transitions`);
  return data.transitions.find((t) => t.to?.statusCategory?.key === 'done');
}

const comment = (msg) => ({ body: { type: 'doc', version: 1, content: [para(text(msg))] } });

// 이번 검사에 포함된 페이지에서 열린 a11ychk 이슈 가운데, 위반이 더는 나오지 않은 것을 닫는다.
// 위반이 아직 있는 이슈는 마지막으로 본 검사만 갱신한다.
export async function closeFixedIssues({ projectKey, scan }) {
  if (!/^[A-Z][A-Z0-9_]{0,49}$/.test(String(projectKey))) throw new Error('Choose a project first.');
  const pages = new Set([normalizePage(scan.url), ...scan.violations.map((v) => normalizePage(v.pageUrl))]);
  const groups = groupViolations(scan.violations);
  const current = new Set(groups.map((g) => g.signature));
  const seenAt = scan.finishedAt ?? new Date().toISOString();

  const data = await jira('POST', route`/rest/api/3/search/jql`, {
    jql: `project = "${projectKey}" AND labels = "${BASE_LABEL}" AND statusCategory != Done`,
    fields: ['status'],
    properties: [PROPERTY_KEY],
    maxResults: 100,
  });

  const closed = [];
  const stillFailing = [];
  for (const issue of data.issues ?? []) {
    const prop = issue.properties?.[PROPERTY_KEY];
    if (!prop || !pages.has(normalizePage(prop.pageUrl))) continue;
    if (current.has(prop.signature)) {
      stillFailing.push(issue.key);
      await jira('PUT', route`/rest/api/3/issue/${issue.key}/properties/${PROPERTY_KEY}`, {
        ...prop,
        lastSeenScanId: scan.id,
        lastSeenAt: seenAt,
        elementCount: groups.find((g) => g.signature === prop.signature)?.elements.length ?? prop.elementCount,
        state: 'open',
      });
      continue;
    }
    await jira('PUT', route`/rest/api/3/issue/${issue.key}/properties/${PROPERTY_KEY}`, {
      ...prop, fixedScanId: scan.id, fixedAt: seenAt, state: 'resolved',
    });
    await jira('POST', route`/rest/api/3/issue/${issue.key}/comment`, comment(
      `a11ychk re-scanned ${prop.pageUrl} on ${seenAt.slice(0, 16).replace('T', ' ')} UTC and no longer found any ${prop.ruleId} violation on this page.`
    ));
    const t = await doneTransition(issue.key);
    if (t) {
      await jira('POST', route`/rest/api/3/issue/${issue.key}/transitions`, { transition: { id: t.id } });
      closed.push(issue.key);
    } else {
      // 전환 권한이나 경로가 없으면 속성과 댓글만 남긴다.
      closed.push(`${issue.key} (marked fixed; no Done transition available)`);
    }
  }
  return { closed, stillFailing };
}

// ---------- 대시보드 집계 ----------
async function count(jql) {
  const data = await jira('POST', route`/rest/api/3/search/approximate-count`, { jql });
  return data.count ?? 0;
}

// 프로젝트를 정하지 않으면 사이트 전체의 a11ychk 이슈를 센다.
export async function dashboardCounts(projectKey) {
  const scope = projectKey && /^[A-Z][A-Z0-9_]{0,49}$/.test(projectKey) ? `project = "${projectKey}" AND ` : '';
  const base = `${scope}labels = "${BASE_LABEL}"`;
  const impacts = ['critical', 'serious', 'moderate', 'minor'];
  const open = await Promise.all(impacts.map((i) => count(`${base} AND labels = "a11y-${i}" AND statusCategory != Done`)));
  const fixed = await count(`${base} AND statusCategory = Done`);
  return {
    open: Object.fromEntries(impacts.map((i, n) => [i, open[n]])),
    openTotal: open.reduce((a, b) => a + b, 0),
    fixed,
  };
}
