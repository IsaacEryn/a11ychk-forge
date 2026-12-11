// 데모 모드용 가짜 검사. 실제 API 응답 모양(docs/integration-api.md의 GET 응답)을 그대로 따른다.
// 운영 연동이 되기 전 화면·Rovo 도구 개발과, 키가 없는 시연에만 쓴다.

import { createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';

const RUN_MS = 20_000;

// 실제 API처럼 규칙·페이지·선택자로 서명을 만든다(같은 URL을 다시 검사하면 같은 서명).
const signatureOf = (ruleId, pageUrl, selector) =>
  `v1_${createHash('sha256').update(`${ruleId}|${pageUrl.replace(/#.*$/, '').replace(/\/$/, '')}|${selector}`).digest('hex').slice(0, 32)}`;

const encode = (s) => Buffer.from(s, 'utf8').toString('base64url');
const decode = (s) => Buffer.from(s, 'base64url').toString('utf8');

// 같은 URL의 몇 번째 검사인지 센다. 두 번째 검사부터는 이미지 대체 텍스트를 "고친" 결과를 돌려주어
// 재검사로 이슈가 닫히는 흐름을 시연할 수 있게 한다.
export async function mockCreateScan(url) {
  const counterKey = `mock:round:${createHash('sha256').update(url).digest('hex').slice(0, 16)}`;
  const round = ((await kvs.get(counterKey)) ?? 0) + 1;
  await kvs.set(counterKey, round);
  return { id: `mock-${Date.now()}-${round}-${encode(url)}`, status: 'queued' };
}

const sample = (pageUrl) => [
  {
    ruleId: 'image-alt', impact: 'critical', level: 'A', wcag: ['1.1.1'],
    kwcag: [{ slug: 'alternative-text', number: 1, ksNo: '5.1.1', name: 'Appropriate alternative text' }],
    title: 'Images must have alternative text',
    description: 'Fix any of the following:\n  Element does not have an alt attribute',
    help: 'Every `<img>` needs an `alt` attribute conveying its meaning; use empty alt for decorative images.',
    selector: 'main > img.hero', html: '<img class="hero" src="/hero.png">',
  },
  {
    ruleId: 'color-contrast', impact: 'serious', level: 'AA', wcag: ['1.4.3'],
    kwcag: [{ slug: 'text-contrast', number: 8, ksNo: '5.4.3', name: 'Text contrast' }],
    title: 'Elements must meet minimum color contrast ratio thresholds',
    description: 'Fix any of the following:\n  Element has insufficient color contrast of 2.9 (foreground color: #9a9a9a, background color: #ffffff, font size: 12.0pt)',
    help: 'Text needs a contrast ratio of at least 4.5:1 (3:1 for large text). Darken the text or lighten the background.',
    selector: 'footer .legal', html: '<p class="legal">© Example Inc.</p>',
  },
  {
    ruleId: 'label', impact: 'critical', level: 'A', wcag: ['1.3.1', '4.1.2'],
    kwcag: [{ slug: 'labels-for-inputs', number: 29, ksNo: '7.3.2', name: 'Labels for inputs' }],
    title: 'Form elements must have labels',
    description: 'Fix any of the following:\n  Form element does not have an implicit (wrapped) <label>\n  Form element does not have an explicit <label>',
    help: 'Connect a visible `<label for>` to each input, or use `aria-labelledby`.',
    selector: '#search', html: '<input id="search" type="text" placeholder="Search">',
  },
  {
    ruleId: 'link-name', impact: 'serious', level: 'A', wcag: ['2.4.4', '4.1.2'],
    kwcag: [{ slug: 'meaningful-link-text', number: 19, ksNo: '6.4.3', name: 'Meaningful link text' }],
    title: 'Links must have discernible text',
    description: 'Fix any of the following:\n  Element is in tab order and does not have accessible text',
    help: 'Give icon-only links an accessible name, e.g. `aria-label="Open menu"`.',
    selector: 'header a.menu', html: '<a class="menu" href="#"><svg aria-hidden="true"></svg></a>',
  },
  {
    ruleId: 'heading-order', impact: 'moderate', level: 'BP', bestPractice: true, wcag: [],
    kwcag: [],
    title: 'Heading levels should only increase by one',
    description: 'Fix any of the following:\n  Heading order invalid',
    help: 'Do not skip heading levels: an `<h4>` should follow an `<h3>`, not an `<h2>`.',
    selector: 'section.news > h4', html: '<h4>Latest news</h4>',
  },
].map((v) => ({
  signature: signatureOf(v.ruleId, pageUrl, v.selector),
  pageUrl,
  bestPractice: false,
  helpUrl: `https://dequeuniversity.com/rules/axe/4.10/${v.ruleId}?application=axeAPI`,
  ...v,
}));

export function mockGetScan(id) {
  const parts = String(id).split('-');
  // 옛 형식(mock-ts-url)도 읽는다.
  const [ts, round, encoded] = parts.length >= 4 ? [parts[1], Number(parts[2]), parts.slice(3).join('-')] : [parts[1], 1, parts[2]];
  const createdAt = Number(ts);
  const url = encoded ? decode(encoded) : 'https://example.com/';
  const base = { id, url, createdAt: new Date(createdAt).toISOString() };
  const elapsed = Date.now() - createdAt;
  if (!createdAt || Number.isNaN(createdAt)) return { ...base, status: 'failed', error: 'Unknown demo scan' };
  if (elapsed < RUN_MS / 4) return { ...base, status: 'queued' };
  if (elapsed < RUN_MS) return { ...base, status: 'running' };

  const violations = sample(url).filter((v) => round < 2 || v.ruleId !== 'image-alt');
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  violations.forEach((v) => { byImpact[v.impact] += 1; });
  return {
    ...base,
    status: 'done',
    startedAt: new Date(createdAt + 2000).toISOString(),
    finishedAt: new Date(createdAt + RUN_MS).toISOString(),
    reportUrl: null,
    summary: {
      complianceRate: round < 2 ? 78 : 86,
      scores: round < 2 ? { automated: 78, manual: 0, combined: 78 } : { automated: 86, manual: 0, combined: 86 },
      pageCount: 1,
      scannedPageCount: 1,
      totalViolations: violations.length,
      totalViolationNodes: violations.length,
      byImpact,
    },
    violations,
    violationsTruncated: false,
    demo: true,
  };
}
