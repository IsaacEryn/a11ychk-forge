// Confluence 문서(ADF)를 브라우저 없이 검사한다. 문서 작성자가 고칠 수 있는 것만 본다:
// 이미지 대체 텍스트, 빈 제목, 제목 단계 건너뛰기, 굵은 글씨로 만든 가짜 제목, 머리글 없는 표,
// 텍스트 없는 링크, "여기"·"click here" 같은 링크 문구.
// 규칙 제목·안내·WCAG·KWCAG 매핑은 a11ychk core 카탈로그에서 생성한 catalog.json을 쓴다.
import { createHash } from 'node:crypto';
import catalog from '../generated/catalog.json';

const GENERIC_LINK_TEXT = new Set([
  'click here', 'here', 'more', 'read more', 'link', 'this', 'this link', 'learn more', 'details',
  '여기', '클릭', '여기를 클릭', '여기를 클릭하세요', '바로가기', '더보기', '자세히', '자세히 보기', '링크',
]);

// core 카탈로그에 axe 규칙이 없는 문서 전용 규칙. KWCAG 항목은 core에서 가져온 것을 쓴다.
const DOC_RULES = {
  'doc-table-header': {
    wcag: ['1.3.1'],
    level: 'A',
    kwcag: [catalog.kwcag['table-structure']],
    title: { en: 'Tables should have a header row or column', ko: '표에 제목 행이나 제목 열이 없습니다' },
    guide: {
      en: 'Turn on **Header row** (or header column) in the table toolbar so screen readers can announce which header each cell belongs to.',
      ko: '표 도구 모음에서 **머리글 행**(또는 머리글 열)을 켜서 화면 낭독기가 각 칸의 제목을 읽을 수 있게 하세요.',
    },
  },
  'doc-generic-link-text': {
    wcag: ['2.4.4'],
    level: 'A',
    kwcag: [catalog.kwcag['meaningful-link-text']],
    title: { en: 'Link text should describe where the link goes', ko: '링크 텍스트가 목적지를 알려 주지 않습니다' },
    guide: {
      en: 'Replace text like "click here" with words that say where the link goes, e.g. "2026 release notes".',
      ko: '"여기", "클릭" 대신 링크가 가는 곳을 알려 주는 말(예: "2026 릴리스 노트")로 바꾸세요.',
    },
  },
};

const IMPACT = {
  'image-alt': 'critical',
  'link-name': 'serious',
  'doc-table-header': 'serious',
  'p-as-heading': 'serious',
  'doc-generic-link-text': 'moderate',
  'heading-order': 'moderate',
  'empty-heading': 'minor',
};

const ruleOf = (id) => catalog.rules[id] ?? DOC_RULES[id];

// ADF 노드 안의 글자를 모은다.
function textOf(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'emoji') return node.attrs?.text ?? '';
  if (node.type === 'mention') return node.attrs?.text ?? '';
  return (node.content ?? []).map(textOf).join('');
}

const clip = (s, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * @param {object} adf  문서 본문(ADF JSON)
 * @param {{ pageId: string, pageUrl: string, lang?: 'en'|'ko' }} meta
 */
export function checkAdf(adf, { pageId, pageUrl, lang = 'en' }) {
  const violations = [];
  let checked = 0;
  let lastHeading = 0;
  let lastHeadingText = '';
  const counters = {};

  const headingContext = () => lastHeadingText ? `under "${clip(lastHeadingText, 40)}"` : 'before the first heading';

  const add = (ruleId, key, snippet, description, selector = key) => {
    const rule = ruleOf(ruleId);
    counters[ruleId] = (counters[ruleId] ?? 0) + 1;
    violations.push({
      signature: `d1_${createHash('sha256').update(`${ruleId}|${pageId}|${key}`).digest('hex').slice(0, 32)}`,
      pageUrl,
      ruleId,
      impact: IMPACT[ruleId] ?? 'moderate',
      level: rule.wcag.length ? rule.level : 'BP',
      bestPractice: rule.wcag.length === 0,
      wcag: rule.wcag,
      kwcag: rule.kwcag.map((k) => ({ slug: k.slug, number: k.number, ksNo: k.ksNo, name: k.name[lang] ?? k.name.en })),
      title: rule.title[lang] ?? rule.title.en,
      description,
      help: rule.guide[lang] ?? rule.guide.en,
      helpUrl: catalog.rules[ruleId] ? `https://dequeuniversity.com/rules/axe/4.10/${ruleId}` : null,
      selector,
      html: snippet,
    });
  };

  const walk = (node, path, parent) => {
    if (!node || typeof node !== 'object') return;
    switch (node.type) {
      case 'heading': {
        checked += 1;
        const level = node.attrs?.level ?? 1;
        const text = textOf(node).trim();
        const where = `Heading ${level} "${clip(text || '(empty)', 40)}" (${path})`;
        if (!text) add('empty-heading', where, `<h${level}></h${level}>`, 'The heading has no text.');
        else if (lastHeading && level > lastHeading + 1) {
          add('heading-order', where, `<h${level}>${clip(text)}</h${level}>`, `Heading level jumps from ${lastHeading} to ${level}.`);
        }
        if (text) {
          lastHeading = level;
          lastHeadingText = text;
        }
        break;
      }
      case 'media':
      case 'mediaInline': {
        checked += 1;
        if (node.attrs?.type !== 'link' && !String(node.attrs?.alt ?? '').trim()) {
          counters.image = (counters.image ?? 0) + 1;
          const fileName = node.attrs?.__fileName;
          const caption = parent?.type === 'mediaSingle'
            ? textOf(parent.content?.find((child) => child.type === 'caption')).trim()
            : '';
          const name = (typeof fileName === 'string' ? fileName.trim() : '') || caption;
          const image = name ? `Image "${name}"` : `Image ${counters.image}`;
          add('image-alt', `Image ${counters.image} (${path})`, `<img alt="" data-file="${clip(String(node.attrs?.id ?? ''), 36)}">`, 'The image has no alt text.', `${image}, ${headingContext()}`);
        }
        break;
      }
      case 'paragraph': {
        // 짧은 문단 전체가 굵은 글씨뿐이면 제목처럼 쓴 것으로 본다.
        const parts = (node.content ?? []).filter((c) => c.type === 'text' && c.text.trim());
        const text = textOf(node).trim();
        if (parts.length && text.length <= 60 && parts.every((c) => c.marks?.some((m) => m.type === 'strong'))) {
          checked += 1;
          add('p-as-heading', `Bold paragraph "${clip(text, 40)}" (${path})`, `<p><strong>${clip(text)}</strong></p>`, 'A bold paragraph looks like a heading but is not marked as one.');
        }
        break;
      }
      case 'table': {
        checked += 1;
        const rows = node.content ?? [];
        const hasHeader = rows.some((r) => (r.content ?? []).some((c) => c.type === 'tableHeader'));
        counters.table = (counters.table ?? 0) + 1;
        if (!hasHeader) {
          const table = `Table ${counters.table}`;
          add('doc-table-header', `${table} (${path})`, `<table> ${rows.length} rows, no header cells`, 'The table has no header row or header column.', `${table}, ${headingContext()}`);
        }
        break;
      }
      case 'text': {
        const link = node.marks?.find((m) => m.type === 'link');
        if (link) {
          checked += 1;
          const text = (node.text ?? '').trim();
          const label = `Link "${clip(text || '(no text)', 40)}"`;
          const where = `${label} (${path})`;
          const selector = `${label}, ${headingContext()}`;
          if (!text) add('link-name', where, `<a href="${clip(String(link.attrs?.href ?? ''), 60)}"></a>`, 'The link has no text.', selector);
          else if (GENERIC_LINK_TEXT.has(text.toLowerCase().replace(/[.!…>»]+$/, ''))) {
            add('doc-generic-link-text', where, `<a href="${clip(String(link.attrs?.href ?? ''), 60)}">${clip(text)}</a>`, `"${text}" does not say where the link goes.`, selector);
          }
        }
        break;
      }
      default:
        break;
    }
    (node.content ?? []).forEach((child, i) => walk(child, `${path}/${i}`, node));
  };

  walk(adf, 'body');

  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  violations.forEach((v) => { byImpact[v.impact] += 1; });
  const failing = violations.filter((v) => !v.bestPractice).length;
  return {
    summary: {
      checkedElements: checked,
      totalViolationNodes: violations.length,
      totalViolations: new Set(violations.map((v) => v.ruleId)).size,
      byImpact,
      // 검사한 요소 가운데 WCAG 위반이 없는 비율. 웹 검사의 준수율과는 계산이 다르다.
      complianceRate: checked ? Math.round((100 * (checked - failing)) / checked) : 100,
    },
    violations,
  };
}
