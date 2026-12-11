// 실행: node scripts/run-test.mjs (esbuild로 묶어 node:test로 돌린다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

test('image and link locations use heading context and keep their legacy signatures', () => {
  const image = (attrs = {}) => ({ type: 'media', attrs: { type: 'file', ...attrs } });
  const page = {
    type: 'doc', version: 1, content: [
      { type: 'mediaSingle', content: [image()] },
      { type: 'heading', attrs: { level: 2 }, content: [t('Setup')] },
      { type: 'mediaSingle', content: [image()] },
      { type: 'mediaSingle', content: [image({ __fileName: ' diagram.png ' })] },
      { type: 'mediaSingle', content: [image(), { type: 'caption', content: [t('Wiring diagram')] }] },
      { type: 'paragraph', content: [t('click here', [{ type: 'link', attrs: { href: 'https://x.test' } }])] },
    ],
  };
  const meta = { pageId: '1', pageUrl: 'u' };
  const { violations } = checkAdf(page, meta);
  assert.deepEqual(violations.map((v) => v.selector), [
    'Image 1, before the first heading',
    'Image 2, under "Setup"',
    'Image "diagram.png", under "Setup"',
    'Image "Wiring diagram", under "Setup"',
    'Link "click here", under "Setup"',
  ]);

  const legacyKeys = [
    'Image 1 (body/0/0)',
    'Image 2 (body/2/0)',
    'Image 3 (body/3/0)',
    'Image 4 (body/4/0)',
    'Link "click here" (body/5/0)',
  ];
  const signatures = violations.map((v) => v.signature);
  assert.deepEqual(signatures, checkAdf(page, meta).violations.map((v) => v.signature));
  assert.deepEqual(signatures, violations.map(({ ruleId }, i) => {
    const hash = createHash('sha256').update(`${ruleId}|1|${legacyKeys[i]}`).digest('hex');
    return `d1_${hash.slice(0, 32)}`;
  }));
});

test('table locations use heading context and keep their legacy signatures', () => {
  const table = {
    type: 'table', content: [{
      type: 'tableRow', content: [{
        type: 'tableCell', content: [{ type: 'paragraph', content: [t('Example')] }],
      }],
    }],
  };
  const page = {
    type: 'doc', version: 1, content: [
      table,
      { type: 'heading', attrs: { level: 2 }, content: [t('Setup')] },
      table,
    ],
  };
  const { violations } = checkAdf(page, { pageId: '1', pageUrl: 'u' });
  assert.deepEqual(violations.map((v) => v.selector), [
    'Table 1, before the first heading',
    'Table 2, under "Setup"',
  ]);
  const legacyKeys = ['Table 1 (body/0)', 'Table 2 (body/2)'];
  assert.deepEqual(violations.map((v) => v.signature), legacyKeys.map((key) => {
    const hash = createHash('sha256').update(`doc-table-header|1|${key}`).digest('hex');
    return `d1_${hash.slice(0, 32)}`;
  }));
});

test('korean output uses korean titles', () => {
  const { violations } = checkAdf(doc, { pageId: '1', pageUrl: 'u', lang: 'ko' });
  assert.match(violations.find((v) => v.ruleId === 'image-alt').title, /대체 텍스트/);
});
