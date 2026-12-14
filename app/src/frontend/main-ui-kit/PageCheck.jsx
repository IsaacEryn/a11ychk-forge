import React, { useEffect, useState } from 'react';
import {
  Box, Button, DynamicTable, ErrorMessage, Heading, HelperMessage, Inline, Label, Lozenge,
  SectionMessage, Spinner, Stack, Strong, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { PublishReport } from './PublishReport';

const IMPACT_APPEARANCE = { critical: 'removed', serious: 'moved', moderate: 'inprogress', minor: 'default' };
const IMPACT_ORDER = { critical: 0, serious: 1, moderate: 2, minor: 3 };

const head = {
  cells: [
    { key: 'impact', content: 'Impact' },
    { key: 'issue', content: 'Problem' },
    { key: 'where', content: 'Where' },
    { key: 'fix', content: 'How to fix' },
  ],
};

// 개선 안내는 마크다운이다. 표에서는 첫 문단만, 백틱·별표 없이 보여 준다.
const plain = (md) => String(md).split(/\n{2,}/)[0].replace(/[`*]/g, '');

const rowsOf = (violations) =>
  [...violations]
    .sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact])
    .map((v) => ({
      key: v.signature,
      cells: [
        { key: 'impact', content: <Lozenge appearance={IMPACT_APPEARANCE[v.impact]}>{v.impact}</Lozenge> },
        {
          key: 'issue',
          content: (
            <Text>
              {v.title}
              {v.wcag.length ? ` (WCAG ${v.wcag.join(', ')}` : ' (best practice'}
              {v.kwcag.length ? ` · KWCAG ${v.kwcag.map((k) => k.number).join(', ')})` : ')'}
            </Text>
          ),
        },
        { key: 'where', content: <Text>{v.selector.replace(/ \(body[^)]*\)$/, '')}</Text> },
        { key: 'fix', content: <Text>{plain(v.help)}</Text> },
      ],
    }));

// auto: 콘텐츠 동작(현재 페이지)에서 열면 바로 검사한다. 아니면 링크를 받는다.
export const PageCheck = ({ auto = false }) => {
  const [page, setPage] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(auto);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const run = async (input) => {
    setError(null);
    setResult(null);
    setBusy(true);
    const res = await invoke('checkPage', input ? { page: input } : {});
    setBusy(false);
    if (res.error) setError(res.error);
    else setResult(res.result);
  };

  useEffect(() => {
    if (auto) run();
  }, []);

  const onCheck = () => {
    if (busy) return;
    if (!page.trim()) {
      setFieldError('Paste a Confluence page link or page ID.');
      return;
    }
    setFieldError('');
    run(page.trim());
  };

  return (
    <Stack space="space.200">
      {!auto && (
        <Box>
          <Label labelFor="page-link">Confluence page link or ID</Label>
          <Inline space="space.100" alignBlock="start">
            <Box xcss={{ flexGrow: 1 }}>
              <Textfield id="page-link" name="page-link" onChange={(e) => setPage(e.target.value)} isInvalid={Boolean(fieldError)} />
            </Box>
            <Button appearance="primary" onClick={onCheck}>{busy ? 'Checking…' : 'Check page'}</Button>
          </Inline>
          {fieldError ? (
            <ErrorMessage>{fieldError}</ErrorMessage>
          ) : (
            <HelperMessage>Checks images, headings, tables and links in the page content. Nothing leaves Atlassian.</HelperMessage>
          )}
        </Box>
      )}
      {busy && <Spinner label="Checking the page" />}
      {error && (
        <SectionMessage appearance="error" title="The page could not be checked">
          <Text>{error.message}</Text>
        </SectionMessage>
      )}
      {result && (
        <Stack space="space.150">
          <Heading as="h2">{result.title}</Heading>
          <Inline space="space.300" shouldWrap>
            <Box><Text><Strong>Elements checked:</Strong> {result.summary.checkedElements}</Text></Box>
            <Box><Text><Strong>Problems:</Strong> {result.summary.totalViolationNodes}</Text></Box>
            <Box><Text><Strong>Critical:</Strong> {result.summary.byImpact.critical}</Text></Box>
            <Box><Text><Strong>Serious:</Strong> {result.summary.byImpact.serious}</Text></Box>
          </Inline>
          <PublishReport
            product="Confluence"
            source="confluence-page"
            scan={result}
            resetKey={`${result.id}-${result.checkedAt}`}
            idPrefix="page-report"
          />
          {result.violations.length === 0 ? (
            <SectionMessage appearance="success" title="No document-level problems found">
              <Text>Colour contrast and keyboard use depend on the theme and are not checked here.</Text>
            </SectionMessage>
          ) : (
            <DynamicTable caption="Accessibility problems in this page" head={head} rows={rowsOf(result.violations)} rowsPerPage={15} />
          )}
        </Stack>
      )}
    </Stack>
  );
};
