import assert from 'node:assert/strict';
import test from 'node:test';
import api from '@forge/api';
import { createIssues, signatureLabel } from '../src/lib/jira.js';

test('reuses the Jira issue for the same rule and page on repeat syncs', async (t) => {
  const issues = [];
  let paginateSearch = false;
  t.mock.method(api, 'asUser', () => ({
    async requestJira(path, { body }) {
      const payload = body && JSON.parse(body);
      let result;
      switch (path.value_) {
        case '/rest/api/3/search/jql':
          assert.match(payload.jql, /^project = "A11Y" AND labels in /);
          result = paginateSearch && !payload.nextPageToken
            ? { issues: [], nextPageToken: 'second-page' }
            : { issues: issues.filter((issue) => issue.fields.labels.some((label) => payload.jql.includes(`"${label}"`))) };
          break;
        case '/rest/api/3/issue/createmeta/A11Y/issuetypes?maxResults=50':
          result = { issueTypes: [{ id: '1', name: 'Bug' }] };
          break;
        case '/rest/api/3/issue/bulk':
          result = { issues: payload.issueUpdates.map(({ fields }) => {
            const issue = { key: `A11Y-${issues.length + 1}`, fields };
            issues.push(issue);
            return issue;
          }) };
          break;
        default:
          assert.fail(`Unexpected Jira route: ${path.value_}`);
      }
      return { ok: true, text: async () => JSON.stringify(result) };
    },
  }));

  const violation = {
    signature: 'v1_first', ruleId: 'image-alt', pageUrl: 'https://example.com/',
    title: 'Images need alt text', impact: 'serious', wcag: [], kwcag: [], selector: 'img',
  };
  const scan = { id: 'first', violations: [violation] };
  const sync = (currentScan) => createIssues({ projectKey: 'A11Y', scan: currentScan });

  const first = await sync(scan);
  assert.equal(first.created.length, 1);
  const [{ key, signature }] = first.created;
  assert.ok(issues[0].fields.labels.includes(signatureLabel(signature)));
  issues[0].fields.labels.unshift(signatureLabel('v1_unrelated'));

  for (const currentScan of [
    scan,
    { id: 'second', violations: [{ ...violation, signature: 'v1_second', selector: '.hero' }] },
  ]) {
    assert.deepEqual(await sync(currentScan), {
      created: [],
      skipped: [{ key, signature, elements: [currentScan.violations[0].signature] }],
      total: 1,
    });
    paginateSearch = true;
  }
  assert.equal(issues.length, 1);
});
