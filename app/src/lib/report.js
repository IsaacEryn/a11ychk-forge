// 검사 결과를 Confluence 보고서 페이지(ADF)로 만들고 게시한다.
// 모든 요청은 asUser()로 보내 사용자가 접근할 수 있는 스페이스에만 게시한다.
import api, { route } from '@forge/api';
import { groupViolations } from './jira';

const IMPACTS = ['critical', 'serious', 'moderate', 'minor'];
const IMPACT_ORDER = { critical: 0, serious: 1, moderate: 2, minor: 3 };
const MAX_TITLE_TRIES = 5;

const capitalize = (s) => (s ? `${s[0].toUpperCase()}${s.slice(1)}` : '');

// ---------- ADF 빌더 ----------
const text = (t, marks) => ({ type: 'text', text: String(t), ...(marks ? { marks } : {}) });
const para = (...content) => {
  const nodes = content.filter((n) => n && (n.type !== 'text' || n.text.length > 0));
  return { type: 'paragraph', content: nodes.length ? nodes : [text(' ')] };
};
const heading = (level, t) => ({ type: 'heading', attrs: { level }, content: [text(t)] });

// http(s) 주소만 링크로 만들고 그 밖의 스킴은 글자로만 남긴다(jira.js와 같은 규칙).
const link = (label, href) => {
  const cleanLabel = String(label ?? '').trim();
  const cleanHref = typeof href === 'string' ? href.trim() : '';
  if (cleanLabel && /^https?:\/\//i.test(cleanHref)) {
    return text(cleanLabel, [{ type: 'link', attrs: { href: cleanHref } }]);
  }
  return text(cleanLabel || cleanHref);
};

// a11ychk.com 보고서 링크만 허용한다(서브도메인·접두사 위장 방지).
function isA11ychkReportUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && parsed.hostname === 'www.a11ychk.com';
  } catch {
    return false;
  }
}

// 백틱은 코드 서식으로 바꾸고 굵은 글씨 마크다운(**)은 기호만 벗겨 평문으로 둔다.
const inlineMarkdown = (md) => {
  const clean = String(md ?? '').replace(/\*\*([^*]+)\*\*/g, '$1');
  const nodes = clean
    .split(/(`[^`]+`)/)
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return text(part.slice(1, -1), [{ type: 'code' }]);
      }
      return text(part);
    })
    .filter((n) => n.text.length > 0);
  return nodes;
};

const tableHeader = (...blocks) => ({ type: 'tableHeader', attrs: {}, content: blocks });
const tableCell = (...blocks) => ({ type: 'tableCell', attrs: {}, content: blocks });
const tableRow = (...cells) => ({ type: 'tableRow', content: cells });
const table = (...rows) => ({
  type: 'table',
  attrs: { isNumberColumnEnabled: false, layout: 'default' },
  content: rows,
});

function formatDate(scan) {
  const raw = scan?.finishedAt ?? scan?.checkedAt ?? scan?.createdAt;
  if (!raw) return new Date().toISOString().slice(0, 10);
  const s = String(raw);
  return s.length >= 16 && s.includes('T') ? `${s.slice(0, 16).replace('T', ' ')} UTC` : s.slice(0, 10);
}

function impactCounts(scan) {
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  if (scan?.summary?.byImpact) {
    for (const k of IMPACTS) byImpact[k] = Number(scan.summary.byImpact[k] ?? 0);
    return byImpact;
  }
  for (const v of scan?.violations ?? []) {
    if (v.impact in byImpact) byImpact[v.impact] += 1;
  }
  return byImpact;
}

export function defaultReportTitle(scan, source) {
  const isPage = source === 'confluence-page' || scan?.kind === 'confluence-page';
  const rawDate = scan?.finishedAt ?? scan?.checkedAt ?? scan?.createdAt ?? new Date().toISOString();
  const date = String(rawDate).slice(0, 10);
  if (isPage) {
    const label = String(scan?.title ?? '').trim() || 'Confluence page';
    return `Accessibility report - ${label} - ${date}`;
  }
  let host = String(scan?.url ?? '').trim();
  try {
    host = new URL(host).host || host;
  } catch {
    // URL 파싱에 실패하면 원문을 그대로 쓴다.
  }
  return `Accessibility report - ${host || 'web page'} - ${date}`;
}

function criteriaText(v) {
  const wcag = v.wcag?.length ? `WCAG ${v.wcag.join(', ')}` : 'Best practice';
  const kwcag = v.kwcag?.length ? ` · KWCAG ${v.kwcag.map((k) => k.number).join(', ')}` : '';
  return `${wcag}${kwcag}`;
}

function affectedBlocks(group) {
  const blocks = [];
  const pageUrl = String(group.pageUrl ?? '').trim();
  if (pageUrl) {
    blocks.push(para(link(pageUrl, pageUrl)));
  }
  const count = group.elements.length;
  const shown = group.elements
    .slice(0, 3)
    .map((el) => String(el.selector ?? '').trim())
    .filter(Boolean);
  const parts = [text(`${count} ${count === 1 ? 'element' : 'elements'}`)];
  if (shown.length) {
    parts.push(text(': '));
    shown.forEach((sel, i) => {
      if (i > 0) parts.push(text(', '));
      parts.push(text(sel, [{ type: 'code' }]));
    });
    if (count > shown.length) parts.push(text(` (+${count - shown.length} more)`));
  }
  blocks.push(para(...parts));
  return blocks;
}

function fixBlocks(group) {
  const raw = String(group.help || group.title || 'Review and fix this violation.').trim()
    || 'Review and fix this violation.';
  const blocks = raw
    .split(/\n{2,}/)
    .map((b) => b.replace(/\n/g, ' ').trim())
    .filter(Boolean)
    .map((b) => para(...inlineMarkdown(b)));
  return blocks.length ? blocks : [para(text(raw))];
}

/**
 * 웹 검사 결과나 Confluence 페이지 검사 결과를 Confluence 페이지 본문(ADF)으로 바꾼다.
 * @param {object} scan
 * @param {{ source?: 'web-scan' | 'confluence-page' }} [options]
 */
export function reportAdf(scan, { source } = {}) {
  const isPage = source === 'confluence-page' || scan?.kind === 'confluence-page';
  const target = isPage
    ? (String(scan?.title ?? '').trim() || String(scan?.url ?? '').trim() || 'Confluence page')
    : (String(scan?.url ?? '').trim() || String(scan?.title ?? '').trim() || 'Web page');

  const rate = scan?.summary?.complianceRate ?? 100;
  const byImpact = impactCounts(scan);
  const groups = groupViolations(scan?.violations ?? []).sort(
    (a, b) => (IMPACT_ORDER[a.impact] ?? 9) - (IMPACT_ORDER[b.impact] ?? 9),
  );

  // 메타데이터 문단: 굵은 라벨과 평문 값을 섞어 p-as-heading 규칙에 걸리지 않게 한다.
  const metaContent = [];
  const scanUrl = String(scan?.url ?? '').trim();
  if (scanUrl) {
    metaContent.push(text('Target: ', [{ type: 'strong' }]), link(scanUrl, scanUrl), text(' · '));
  }
  metaContent.push(
    text('Scan date: ', [{ type: 'strong' }]),
    text(`${formatDate(scan)} · `),
    text('Standard: ', [{ type: 'strong' }]),
    text('WCAG 2.2 AA / KWCAG 2.2 · '),
    text('Compliance rate: ', [{ type: 'strong' }]),
    text(`${rate}%`),
  );

  const summaryTable = table(
    tableRow(tableHeader(para(text('Impact'))), tableHeader(para(text('Issues')))),
    ...IMPACTS.map((impact) => tableRow(
      tableCell(para(text(capitalize(impact)))),
      tableCell(para(text(String(byImpact[impact])))),
    )),
  );

  const findingsContent = groups.length
    ? [
        table(
          tableRow(
            tableHeader(para(text('Rule'))),
            tableHeader(para(text('Impact'))),
            tableHeader(para(text('Pages/elements affected'))),
            tableHeader(para(text('How to fix'))),
          ),
          ...groups.map((g) => {
            const ruleLabel = String(g.title || g.ruleId || 'Accessibility rule').trim() || 'Accessibility rule';
            return tableRow(
              tableCell(
                para(g.helpUrl ? link(ruleLabel, g.helpUrl) : text(ruleLabel)),
                para(text(criteriaText(g))),
              ),
              tableCell(para(text(capitalize(g.impact || 'moderate')))),
              tableCell(...affectedBlocks(g)),
              tableCell(...fixBlocks(g)),
            );
          }),
        ),
      ]
    : [para(text('No accessibility violations were found.'))];

  const closingContent = [text('Generated by a11ychk for Jira')];
  if (isA11ychkReportUrl(scan?.reportUrl)) {
    closingContent.push(text(' · '), link('Full A11Y Check report', scan.reportUrl));
  }

  // Confluence 페이지 제목이 H1이므로 본문 제목은 H2→H3 순서를 따른다.
  return {
    type: 'doc',
    version: 1,
    content: [
      heading(2, `Accessibility report: ${target}`),
      para(...metaContent),
      heading(3, 'Summary'),
      summaryTable,
      heading(3, 'Findings'),
      ...findingsContent,
      para(...closingContent),
    ],
  };
}

// ---------- Confluence REST v2 ----------
export function pageUrlFrom(page) {
  const base = String(page?._links?.base ?? '').replace(/\/$/, '');
  const webui = String(page?._links?.webui ?? '').trim();
  if (!webui) return '';
  if (base) return `${base}${webui.startsWith('/') ? '' : '/'}${webui}`;
  if (/^https?:\/\//i.test(webui)) return webui;
  if (webui.startsWith('/wiki/')) return webui;
  return `/wiki${webui.startsWith('/') ? '' : '/'}${webui}`;
}

export function isTitleClash(err) {
  return (err?.status === 400 || err?.status === 409)
    && /title/i.test(`${err?.message ?? ''} ${err?.body ?? ''}`);
}

async function confluence(method, path, body) {
  const res = await api.asUser().requestConfluence(path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    // JSON이 아닌 응답은 상태 코드로 오류를 만든다.
  }
  if (!res.ok) {
    const detail =
      data?.errors?.map((e) => e.title || e.detail || e.code).filter(Boolean).join(' ')
      || data?.message
      || `Confluence returned HTTP ${res.status}.`;
    const err = new Error(detail);
    err.status = res.status;
    err.body = raw;
    throw err;
  }
  return data;
}

export async function listSpaces() {
  const data = await confluence('GET', route`/wiki/api/v2/spaces?limit=50`);
  return (data?.results ?? []).map((s) => ({
    id: String(s.id),
    key: s.key,
    name: s.name,
  }));
}

export async function publishReport({ spaceId, title, adf }, request = confluence) {
  const cleanSpaceId = String(spaceId ?? '').trim();
  if (!cleanSpaceId) throw new Error('Choose a Confluence space first.');
  const baseTitle = String(title ?? '').trim() || 'Accessibility report';

  // 같은 제목의 페이지가 이미 있으면 " (2)", " (3)" ... 으로 최대 5번 시도한다.
  for (let attempt = 1; attempt <= MAX_TITLE_TRIES; attempt += 1) {
    const candidate = attempt === 1 ? baseTitle : `${baseTitle} (${attempt})`;
    try {
      const page = await request('POST', route`/wiki/api/v2/pages`, {
        spaceId: cleanSpaceId,
        status: 'current',
        title: candidate,
        body: {
          representation: 'atlas_doc_format',
          value: JSON.stringify(adf),
        },
      });
      return {
        id: String(page.id),
        url: pageUrlFrom(page),
        title: page.title ?? candidate,
      };
    } catch (err) {
      if (attempt < MAX_TITLE_TRIES && isTitleClash(err)) continue;
      throw err;
    }
  }
}
