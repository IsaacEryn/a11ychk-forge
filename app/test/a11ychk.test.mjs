// 실행: node scripts/run-test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { englishDescription } from '../src/lib/a11ychk.js';

test('한국어 명도 대비 진단은 수치를 살려 영어로 옮긴다', () => {
  const v = {
    ruleId: 'color-contrast',
    title: 'Text must have sufficient color contrast',
    description: '다음 중 하나를 해결하세요:\n  명도대비가 2.09 (전경색: #b3b3b3, 배경색: #ffffff, 글꼴 크기: 12.0pt (16px), 글꼴 두께: normal)의 불충분한 명도 대비를 가집니다.',
  };
  assert.equal(
    englishDescription(v),
    'Fix any of the following:\n  Element has insufficient color contrast of 2.09 (foreground color: #b3b3b3, background color: #ffffff, font size: 12.0pt (16px), font weight: normal)',
  );
});

test('그 밖의 한국어 진단은 규칙 제목으로 대신한다', () => {
  const v = { ruleId: 'image-alt', title: 'Images must have alternative text', description: '다음 중 하나를 해결하세요:\n  요소에 alt 속성이 없습니다' };
  assert.equal(englishDescription(v), 'Fix any of the following:\n  Images must have alternative text');
});

test('영어 진단과 빈 진단은 그대로 둔다', () => {
  const en = { ruleId: 'label', title: 'x', description: 'Fix any of the following:\n  Form element does not have an explicit <label>' };
  assert.equal(englishDescription(en), en.description);
  assert.equal(englishDescription({ ruleId: 'x', title: 'y' }), undefined);
});
