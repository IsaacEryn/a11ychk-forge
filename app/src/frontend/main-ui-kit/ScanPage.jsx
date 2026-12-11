import React, { useEffect, useRef, useState } from 'react';
import {
  Box, Button, DynamicTable, ErrorMessage, Heading, HelperMessage, Inline, Label, Link,
  Lozenge, SectionMessage, Spinner, Stack, Strong, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const POLL_MS = 12_000;
const IMPACT_APPEARANCE = { critical: 'removed', serious: 'moved', moderate: 'inprogress', minor: 'default' };
const IMPACT_ORDER = { critical: 0, serious: 1, moderate: 2, minor: 3 };

const head = {
  cells: [
    { key: 'impact', content: 'Impact', isSortable: true },
    { key: 'issue', content: 'Issue' },
    { key: 'criteria', content: 'WCAG / KWCAG' },
    { key: 'where', content: 'Element' },
  ],
};

const rowsOf = (violations) =>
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
    return () => clearTimeout(timer.current);
  }, []);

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
          ? 'Scan a web page against WCAG 2.2 AA and KWCAG 2.2, then share the results in Confluence.'
          : 'Scan a web page against WCAG 2.2 AA and KWCAG 2.2, then track each violation in Jira.'}
      </Text>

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
          <Inline space="space.300">
            <Text><Strong>Compliance rate:</Strong> {scan.summary.complianceRate}%</Text>
            <Text><Strong>Violations:</Strong> {scan.summary.totalViolationNodes}</Text>
            <Text><Strong>Critical:</Strong> {scan.summary.byImpact.critical}</Text>
            <Text><Strong>Serious:</Strong> {scan.summary.byImpact.serious}</Text>
          </Inline>
          {scan.reportUrl && <Link href={scan.reportUrl} openNewTab>Open the full A11Y Check report</Link>}
          <DynamicTable caption="Violations" head={head} rows={rowsOf(scan.violations)} rowsPerPage={20} />
        </Stack>
      )}
    </Stack>
  );
};
