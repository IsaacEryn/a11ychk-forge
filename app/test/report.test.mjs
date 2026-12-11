// 실행: node scripts/run-test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAdf } from '../src/lib/adfCheck.js';
import { defaultReportTitle, publishReport, reportAdf } from '../src/lib/report.js';

function walkNodes(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of node.content ?? []) walkNodes(child, visit);
}

function collectLinks(adf) {
  const links = [];
  walkNodes(adf, (n) => {
    if (n.type === 'text' && n.marks) {
      for (const m of n.marks) {
        if (m.type === 'link') links.push({ text: n.text, href: m.attrs?.href });
      }
    }
  });
  return links;
}

function nodeText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(nodeText).join('');
}

const sampleWebScan = {
  id: '11111111-2222-3333-4444-555555555555',
  url: 'https://example.com/pricing',
  status: 'done',
  finishedAt: '2026-12-11T05:30:00.000Z',
  reportUrl: 'https://www.a11ychk.com/en/scans/11111111-2222-3333-4444-555555555555/report',
  summary: {
    complianceRate: 78,
    totalViolations: 2,
    totalViolationNodes: 3,
    byImpact: { critical: 2, serious: 1, moderate: 0, minor: 0 },
  },
  violations: [
    {
      signature: 'v1_a',
      pageUrl: 'https://example.com/pricing',
      ruleId: 'image-alt',
      impact: 'serious',
      level: 'A',
      bestPractice: false,
      wcag: ['1.1.1'],
      kwcag: [{ slug: 'alternative-text', number: 1, ksNo: '5.1.1', name: 'Appropriate alternative text' }],
      title: 'Images must have alternative text',
      description: 'Element does not have an alt attribute',
      help: 'Add an `alt` attribute to every meaningful `<img>`.',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/image-alt',
      selector: 'main > img.hero',
      html: '<img class="hero" src="/hero.png">',
    },
    {
      signature: 'v1_b',
      pageUrl: 'https://example.com/pricing/',
      ruleId: 'image-alt',
      impact: 'critical',
      level: 'A',
      bestPractice: false,
      wcag: ['1.1.1'],
      kwcag: [{ slug: 'alternative-text', number: 1, ksNo: '5.1.1', name: 'Appropriate alternative text' }],
      title: 'Images must have alternative text',
      description: 'Element does not have an alt attribute',
      help: 'Add an `alt` attribute to every meaningful `<img>`.',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/image-alt',
      selector: 'section > img.plan',
      html: '<img class="plan" src="/plan.png">',
    },
    {
      signature: 'v1_c',
      pageUrl: 'https://example.com/pricing',
      ruleId: 'color-contrast',
      impact: 'serious',
      level: 'AA',
      bestPractice: false,
      wcag: ['1.4.3'],
      kwcag: [{ slug: 'text-contrast', number: 8, ksNo: '5.4.3', name: 'Text contrast' }],
      title: 'Elements must meet minimum color contrast ratio thresholds',
      description: 'Insufficient contrast',
      help: 'Use a contrast ratio of at least 4.5:1.',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/color-contrast',
      selector: 'footer .legal',
      html: '<p class="legal">Legal</p>',
    },
  ],
};

test('tables use tableHeader cells and findings group violations like jira.js', () => {
  const adf = reportAdf(sampleWebScan, { source: 'web-scan' });
  const tables = adf.content.filter((n) => n.type === 'table');
  assert.equal(tables.length, 2);

  for (const t of tables) {
    const headerRow = t.content[0];
    assert.equal(headerRow.type, 'tableRow');
    assert.ok(headerRow.content.length > 0);
    assert.ok(headerRow.content.every((cell) => cell.type === 'tableHeader'));
  }

  const summaryHeaders = tables[0].content[0].content.map(nodeText);
  assert.deepEqual(summaryHeaders, ['Impact', 'Issues']);

  const findingsHeaders = tables[1].content[0].content.map(nodeText);
  assert.deepEqual(findingsHeaders, ['Rule', 'Impact', 'Pages/elements affected', 'How to fix']);

  // 같은 페이지의 image-alt 2건이 하나로 묶여 총 2개 규칙 행(+ 헤더 1행)이 된다.
  assert.equal(tables[1].content.length, 3);
  const firstFinding = tables[1].content[1];
  assert.equal(nodeText(firstFinding.content[1]), 'Critical');
  assert.match(nodeText(firstFinding.content[2]), /2 elements/);

  // 빈 text 노드가 없어야 Confluence ADF 검증을 통과한다.
  walkNodes(adf, (n) => {
    if (n.type === 'text') assert.ok(n.text.length > 0, 'empty ADF text node');
  });
});

test('non-http links are dropped while http(s) links are kept', () => {
  const scan = {
    ...sampleWebScan,
    url: 'javascript:alert(1)',
    violations: [
      {
        ...sampleWebScan.violations[0],
        pageUrl: 'data:text/html,<script>alert(1)</script>',
        helpUrl: 'ftp://example.com/rule',
      },
      {
        ...sampleWebScan.violations[2],
        pageUrl: 'http://example.com/ok',
        helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/color-contrast',
      },
    ],
  };

  const adf = reportAdf(scan, { source: 'web-scan' });
  const hrefs = collectLinks(adf).map((l) => l.href);

  assert.ok(hrefs.every((h) => /^https?:\/\//i.test(h)));
  assert.ok(!hrefs.some((h) => h.startsWith('javascript:') || h.startsWith('data:') || h.startsWith('ftp:')));
  assert.ok(hrefs.includes('http://example.com/ok'));
  assert.ok(hrefs.includes('https://dequeuniversity.com/rules/axe/4.10/color-contrast'));
});

test('non-a11ychk report URLs are not linked in closing paragraph', () => {
  const badUrls = [
    'https://evil.example.com/report/123',
    'https://www.a11ychk.com.evil.com/report/123',
    'http://www.a11ychk.com/report/123',
    'javascript:alert(1)',
    null,
  ];
  for (const reportUrl of badUrls) {
    const adf = reportAdf({ ...sampleWebScan, reportUrl }, { source: 'web-scan' });
    const closing = adf.content[adf.content.length - 1];
    assert.match(nodeText(closing), /Generated by a11ychk for Jira/);
    assert.equal(collectLinks(closing).length, 0, `unexpected link for ${reportUrl}`);
  }

  const goodAdf = reportAdf(sampleWebScan, { source: 'web-scan' });
  const goodClosing = goodAdf.content[goodAdf.content.length - 1];
  const closingLinks = collectLinks(goodClosing);
  assert.equal(closingLinks.length, 1);
  assert.equal(closingLinks[0].href, sampleWebScan.reportUrl);
});

test('checkAdf reports no doc-table-header or heading-order violations on generated reports', () => {
  const webAdf = reportAdf(sampleWebScan, { source: 'web-scan' });
  const webCheck = checkAdf(webAdf, { pageId: 'report-1', pageUrl: 'https://site.test/wiki/pages/1' });
  assert.equal(webCheck.violations.filter((v) => v.ruleId === 'doc-table-header').length, 0);
  assert.equal(webCheck.violations.filter((v) => v.ruleId === 'heading-order').length, 0);
  assert.deepEqual(webCheck.violations, []);

  // Confluence 페이지 검사 결과(굵은 마크다운 포함)도 보고서 자체 위반이 없어야 한다.
  const pageResult = {
    id: 'page-42',
    status: 'done',
    kind: 'confluence-page',
    pageId: '42',
    title: 'Q4 release plan',
    url: 'https://site.test/wiki/spaces/ENG/pages/42',
    checkedAt: '2026-12-11T06:00:00.000Z',
    summary: { checkedElements: 8, totalViolationNodes: 1, totalViolations: 1, byImpact: { critical: 0, serious: 1, moderate: 0, minor: 0 }, complianceRate: 88 },
    violations: [
      {
        signature: 'd1_1',
        pageUrl: 'https://site.test/wiki/spaces/ENG/pages/42',
        ruleId: 'doc-table-header',
        impact: 'serious',
        level: 'A',
        bestPractice: false,
        wcag: ['1.3.1'],
        kwcag: [{ slug: 'table-structure', number: 15, ksNo: '5.3.2', name: 'Table structure' }],
        title: 'Tables should have a header row or column',
        description: 'The table has no header row or header column.',
        help: 'Turn on **Header row** (or header column) in the table toolbar.',
        helpUrl: null,
        selector: 'Table 1 (body/3)',
        html: '<table> 2 rows, no header cells',
      },
    ],
  };
  const pageAdf = reportAdf(pageResult, { source: 'confluence-page' });
  const pageCheck = checkAdf(pageAdf, { pageId: 'report-2', pageUrl: 'https://site.test/wiki/pages/2' });
  assert.deepEqual(pageCheck.violations, []);

  const cleanAdf = reportAdf({ ...sampleWebScan, violations: [], summary: { complianceRate: 100, byImpact: { critical: 0, serious: 0, moderate: 0, minor: 0 } } });
  const cleanCheck = checkAdf(cleanAdf, { pageId: 'report-3', pageUrl: 'https://site.test/wiki/pages/3' });
  assert.deepEqual(cleanCheck.violations, []);
});

test('defaultReportTitle formats web scans and Confluence pages', () => {
  assert.equal(defaultReportTitle(sampleWebScan, 'web-scan'), 'Accessibility report - example.com - 2026-12-11');
  assert.equal(
    defaultReportTitle({ title: 'Release notes', checkedAt: '2026-12-11T06:00:00.000Z', kind: 'confluence-page' }, 'confluence-page'),
    'Accessibility report - Release notes - 2026-12-11',
  );
});

test('publishReport retries title clashes up to 5 tries and builds URL from _links', async () => {
  const triedTitles = [];
  const fakeRequest = async (_method, _path, body) => {
    triedTitles.push(body.title);
    if (triedTitles.length < 3) {
      const err = new Error('A page with this title already exists.');
      err.status = 400;
      throw err;
    }
    return {
      id: '98765',
      title: body.title,
      _links: { base: 'https://demo.atlassian.net/wiki', webui: '/spaces/ENG/pages/98765/Report' },
    };
  };

  const out = await publishReport(
    { spaceId: '101', title: 'Accessibility report - example.com - 2026-12-11', adf: { type: 'doc', version: 1, content: [] } },
    fakeRequest,
  );
  assert.deepEqual(triedTitles, [
    'Accessibility report - example.com - 2026-12-11',
    'Accessibility report - example.com - 2026-12-11 (2)',
    'Accessibility report - example.com - 2026-12-11 (3)',
  ]);
  assert.equal(out.id, '98765');
  assert.equal(out.url, 'https://demo.atlassian.net/wiki/spaces/ENG/pages/98765/Report');

  // _links.base가 없는 v2 응답에서도 /wiki 상대 경로로 링크를 만든다.
  const noBase = await publishReport(
    { spaceId: '101', title: 'No base', adf: { type: 'doc', version: 1, content: [] } },
    async () => ({ id: '555', title: 'No base', _links: { webui: '/spaces/ENG/pages/555/No-base' } }),
  );
  assert.equal(noBase.url, '/wiki/spaces/ENG/pages/555/No-base');

  // 5번 모두 충돌하면 마지막 오류를 그대로 던진다.
  let attempts = 0;
  await assert.rejects(
    () => publishReport(
      { spaceId: '101', title: 'Duplicate', adf: { type: 'doc', version: 1, content: [] } },
      async () => {
        attempts += 1;
        const err = new Error('Duplicate title conflict');
        err.status = 409;
        throw err;
      },
    ),
    /Duplicate title conflict/,
  );
  assert.equal(attempts, 5);
});
