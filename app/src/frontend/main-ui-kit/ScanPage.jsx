import React, { useEffect, useRef, useState } from 'react';
import {
  Box, Button, DynamicTable, ErrorMessage, Heading, HelperMessage, Inline, Label, Link,
  Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { PageCheck } from './PageCheck';
import { PublishReport } from './PublishReport';

const POLL_MS = 12_000;
const IMPACT_APPEARANCE = { critical: 'removed', serious: 'moved', moderate: 'inprogress', minor: 'default' };
const IMPACT_ORDER = { critical: 0, serious: 1, moderate: 2, minor: 3 };

const head = {
  cells: [
    { key: 'impact', content: 'Impact', isSortable: true },
    { key: 'issue', content: 'Issue' },
    { key: 'criteria', content: 'WCAG / KWCAG' },
    { key: 'where', content: 'Element' },
    { key: 'jira', content: 'Jira issue' },
  ],
};

const rowsOf = (violations, tracked) =>
  [...violations]
    .sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact])
    .map((v) => ({
      key: v.signature,
      cells: [
        { key: 'impact', content: <Lozenge appearance={IMPACT_APPEARANCE[v.impact]}>{v.impact}</Lozenge> },
        { key: 'issue', content: <Text>{v.title}</Text> },
        {
          key: 'criteria',
          content: (
            <Text>
              {v.wcag.length ? `WCAG ${v.wcag.join(', ')}` : 'Best practice'}
              {v.kwcag.length ? ` · KWCAG ${v.kwcag.map((k) => k.number).join(', ')}` : ''}
            </Text>
          ),
        },
        // html 스니펫은 텍스트로만 보여 준다.
        { key: 'where', content: <Text>{v.selector}</Text> },
        {
          key: 'jira',
          content: tracked[v.signature]
            ? <Link href={`/browse/${tracked[v.signature]}`}>{tracked[v.signature]}</Link>
            : <Text>{v.bestPractice ? 'Not filed (advisory)' : '—'}</Text>,
        },
      ],
    }));

export const ScanPage = ({ product }) => {
  const [setup, setSetup] = useState(null);
  const [url, setUrl] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [scan, setScan] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const [projects, setProjects] = useState(null);
  const [project, setProject] = useState(null);
  const [projectError, setProjectError] = useState('');
  const [filing, setFiling] = useState(false);
  const [filed, setFiled] = useState(null);
  const [tracked, setTracked] = useState({});
  const [scanAttempt, setScanAttempt] = useState(0);

  const poll = async (id) => {
    const res = await invoke('getScan', { id });
    if (res.error) {
      setError(res.error);
      return;
    }
    setScan(res.scan);
    if (res.scan.status === 'queued' || res.scan.status === 'running') {
      timer.current = setTimeout(() => poll(id), POLL_MS);
    }
  };

  useEffect(() => {
    invoke('getSetup').then((s) => {
      setSetup(s);
      if (s.latest?.id) {
        setUrl(s.latest.url ?? '');
        poll(s.latest.id);
      }
    });
    if (product === 'Jira') {
      invoke('listProjects').then((r) => {
        if (r.error) setProjectError(r.error.message);
        else setProjects(r.projects);
      });
    }
    return () => clearTimeout(timer.current);
  }, []);

  const onFile = async () => {
    setFiled(null);
    if (filing) return;
    if (!project) {
      setProjectError('Choose the project to create the issues in.');
      return;
    }
    setProjectError('');
    setFiling(true);
    const res = await invoke('createIssues', { scanId: scan.id, projectKey: project.value });
    setFiling(false);
    if (res.error) {
      setProjectError(res.error.message);
      return;
    }
    const map = { ...tracked };
    // 이슈는 페이지·규칙 묶음 단위라, 묶음에 든 요소마다 같은 이슈 키를 붙인다.
    [...res.result.created, ...res.result.skipped].forEach((c) => {
      (c.elements ?? []).forEach((sig) => { map[sig] = c.key; });
    });
    setTracked(map);
    setFiled(res.result);
  };

  const onScan = async () => {
    setError(null);
    if (busy || (scan && (scan.status === 'queued' || scan.status === 'running'))) {
      setFieldError('A scan is already running. Wait for its results before starting another.');
      return;
    }
    if (!(setup.hasKey || setup.demo)) {
      setFieldError('A site admin needs to connect A11Y Check before you can scan.');
      return;
    }
    if (!/^https?:\/\/\S+$/i.test(url.trim())) {
      setFieldError('Enter a full address that starts with http:// or https://.');
      return;
    }
    setFieldError('');
    // 새 검사를 시작하면 앞 검사의 동기화·게시 결과는 지운다.
    setFiled(null);
    setTracked({});
    setScanAttempt((n) => n + 1);
    setBusy(true);
    clearTimeout(timer.current);
    const res = await invoke('startScan', { url: url.trim() });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setScan(res.scan);
    timer.current = setTimeout(() => poll(res.scan.id), 5_000);
  };

  if (!setup) return <Spinner label="Loading" />;

  const ready = setup.hasKey || setup.demo;
  const running = scan && (scan.status === 'queued' || scan.status === 'running');

  return (
    <Stack space="space.300">
      {/* Jira 전체 페이지는 모듈 제목을 머리글로 그려 주지만 Confluence는 그리지 않는다. */}
      {product === 'Confluence' && <Heading as="h1">Accessibility (a11ychk)</Heading>}
      <Text>
        {product === 'Confluence'
          ? 'Check Confluence pages and public web pages against WCAG 2.2 AA and KWCAG 2.2.'
          : 'Scan a web page against WCAG 2.2 AA and KWCAG 2.2, then track each violation in Jira.'}
      </Text>
      {product === 'Confluence' && (
        <Stack space="space.150">
          <Heading as="h2">Check a Confluence page</Heading>
          <PageCheck />
          <Heading as="h2">Scan a public web page</Heading>
        </Stack>
      )}

      {setup.demo && (
        <SectionMessage appearance="information" title="Demo mode">
          <Text>Results are sample data. No request is sent to A11Y Check.</Text>
        </SectionMessage>
      )}
      {!ready && (
        <SectionMessage appearance="warning" title="Connect A11Y Check first">
          <Text>
            A site admin needs to add an A11Y Check integration key on the a11ychk settings page (Apps → Manage apps).
          </Text>
        </SectionMessage>
      )}

      <Box>
        <Label labelFor="scan-url">Page URL</Label>
        <Inline space="space.100" alignBlock="start">
          <Box xcss={{ flexGrow: 1 }}>
            <Textfield
              id="scan-url"
              name="scan-url"
              defaultValue={url}
              key={`url-${setup.latest?.id ?? 'none'}`}
              placeholder="https://example.com/"
              isInvalid={Boolean(fieldError)}
              onChange={(e) => setUrl(e.target.value)}
            />
          </Box>
          <Button appearance="primary" onClick={onScan}>
            {running ? 'Scanning…' : 'Scan URL'}
          </Button>
        </Inline>
        {fieldError ? (
          <ErrorMessage>{fieldError}</ErrorMessage>
        ) : (
          <HelperMessage>One page per scan. Only public addresses can be scanned.</HelperMessage>
        )}
      </Box>

      {error && (
        <SectionMessage appearance="error" title="The scan could not continue">
          <Text>{error.message}</Text>
        </SectionMessage>
      )}

      {running && (
        <SectionMessage appearance="information" title="Scan in progress">
          <Text>
            {scan.status === 'queued' ? 'Waiting in the queue.' : 'Checking the page.'} Results usually take 1–4 minutes.
            This page updates on its own.
          </Text>
        </SectionMessage>
      )}

      {scan?.status === 'failed' && (
        <SectionMessage appearance="error" title="The scan failed">
          <Text>{scan.error ?? 'A11Y Check could not open the page.'}</Text>
        </SectionMessage>
      )}

      {scan?.status === 'done' && (
        <Stack space="space.200">
          <Heading as="h2">Results for {scan.url}</Heading>
          {/* Text는 p로 그려져 이웃한 p끼리 위 여백이 붙어 첫 항목만 떠 보이므로 Box로 하나씩 감싼다. */}
          <Inline space="space.300" shouldWrap>
            <Box><Text><Strong>Compliance rate:</Strong> {scan.summary.complianceRate}%</Text></Box>
            <Box><Text><Strong>Violations:</Strong> {scan.summary.totalViolationNodes}</Text></Box>
            <Box><Text><Strong>Critical:</Strong> {scan.summary.byImpact.critical}</Text></Box>
            <Box><Text><Strong>Serious:</Strong> {scan.summary.byImpact.serious}</Text></Box>
          </Inline>
          {/^https:\/\/www\.a11ychk\.com\//.test(scan.reportUrl ?? '') && <Link href={scan.reportUrl} openNewTab>Open the full A11Y Check report</Link>}
          {product === 'Jira' && (
            <Box>
              <Label labelFor="jira-project">Project for new issues</Label>
              <Inline space="space.100" alignBlock="start">
                <Box xcss={{ width: '320px' }}>
                  <Select
                    inputId="jira-project"
                    isLoading={!projects && !projectError}
                    options={(projects ?? []).map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))}
                    value={project}
                    onChange={setProject}
                    placeholder="Choose a project"
                  />
                </Box>
                <Button appearance="primary" onClick={onFile}>
                  {filing ? 'Syncing…' : 'Sync to Jira'}
                </Button>
              </Inline>
              {projectError ? (
                <ErrorMessage>{projectError}</ErrorMessage>
              ) : (
                <HelperMessage>One issue per rule on each page, listing every failing element. Issues whose rule no longer fails on the page are closed.</HelperMessage>
              )}
            </Box>
          )}
          {filed && (
            <SectionMessage appearance="success" title="Jira is up to date">
              <Text>
                {`${filed.created.length} created · ${filed.skipped.length} already tracked · ${filed.closed.length} closed as fixed`}
              </Text>
              {filed.closed.length > 0 && <Text>{`Closed: ${filed.closed.join(', ')}`}</Text>}
            </SectionMessage>
          )}
          <PublishReport
            product={product}
            source="web-scan"
            scan={scan}
            resetKey={`${scan.id}-${scanAttempt}`}
            idPrefix="scan-report"
          />
          <DynamicTable
            caption="Violations"
            head={product === 'Jira' ? head : { cells: head.cells.filter((c) => c.key !== 'jira') }}
            rows={rowsOf(scan.violations, tracked).map((r) =>
              product === 'Jira' ? r : { ...r, cells: r.cells.filter((c) => c.key !== 'jira') })}
            rowsPerPage={20}
          />
        </Stack>
      )}
    </Stack>
  );
};
