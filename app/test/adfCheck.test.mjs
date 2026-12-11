// 실행: node scripts/run-test.mjs (esbuild로 묶어 node:test로 돌린다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAdf } from '../src/lib/adfCheck.js';

const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const doc = {
  type: 'doc', version: 1, content: [
    { type: 'heading', attrs: { level: 1 }, content: [t('Release notes')] },
    { type: 'heading', attrs: { level: 3 }, content: [t('Fixes')] },
    { type: 'heading', attrs: { level: 2 }, content: [] },
    { type: 'paragraph', content: [t('Known issues', [{ type: 'strong' }])] },
    { type: 'paragraph', content: [t('See '), t('click here', [{ type: 'link', attrs: { href: 'https://x.test' } }]), t(' for more.')] },
    { type: 'paragraph', content: [t('2026 roadmap', [{ type: 'link', attrs: { href: 'https://x.test/r' } }])] },
    { type: 'mediaSingle', content: [{ type: 'media', attrs: { id: 'f1', type: 'file' } }] },
    { type: 'mediaSingle', content: [{ type: 'media', attrs: { id: 'f2', type: 'file', alt: 'Bar chart of sales' } }] },
    { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [] }] }] },
    { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [] }] }] },
  ],
};

test('finds document-level accessibility problems', () => {
  const { violations, summary } = checkAdf(doc, { pageId: '1', pageUrl: 'https://s.test/wiki/1' });
  const ids = violations.map((v) => v.ruleId).sort();
  assert.deepEqual(ids, ['doc-generic-link-text', 'doc-table-header', 'empty-heading', 'heading-order', 'image-alt', 'p-as-heading'].sort());
  assert.equal(violations.find((v) => v.ruleId === 'image-alt').kwcag[0].number, 1);
  assert.equal(violations.find((v) => v.ruleId === 'doc-table-header').kwcag[0].slug, 'table-structure');
  assert.ok(summary.checkedElements >= 10);
  assert.ok(violations.every((v) => v.signature.startsWith('d1_')));
});

test('signatures are stable across runs', () => {
  const a = checkAdf(doc, { pageId: '1', pageUrl: 'u' }).violations.map((v) => v.signature);
  const b = checkAdf(doc, { pageId: '1', pageUrl: 'u' }).violations.map((v) => v.signature);
  assert.deepEqual(a, b);
});

test('korean output uses korean titles', () => {
  const { violations } = checkAdf(doc, { pageId: '1', pageUrl: 'u', lang: 'ko' });
  assert.match(violations.find((v) => v.ruleId === 'image-alt').title, /대체 텍스트/);
});
