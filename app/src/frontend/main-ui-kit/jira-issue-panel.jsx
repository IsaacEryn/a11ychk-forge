import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Strong, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// 이슈 속성은 이슈를 편집할 수 있는 사람이면 REST로 바꿀 수 있다. http(s) 주소만 링크로 만든다.
const safeUrl = (u) => {
  try {
    const p = new URL(u);
    return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : null;
  } catch {
    return null;
  }
};

const IMPACT_APPEARANCE = { critical: 'removed', serious: 'moved', moderate: 'inprogress', minor: 'default' };

// 이슈에 붙은 a11ychk 속성(위반 정보)을 보여 준다. a11ychk가 만든 이슈가 아니면 짧게 안내만 한다.
const App = () => {
  const [state, setState] = useState(null);

  useEffect(() => {
    invoke('getIssueViolation').then(setState);
  }, []);

  if (!state) return <Spinner label="Loading accessibility details" />;
  if (state.error) {
    return (
      <SectionMessage appearance="error">
        <Text>{state.error.message}</Text>
      </SectionMessage>
    );
  }
  const v = state.violation;
  if (!v) return <Text>This issue is not linked to an accessibility violation.</Text>;
  const resolved = v.state === 'resolved';
  // 고쳐진 이슈는 고친 걸 확인한 검사 시각을, 아니면 마지막으로 실패를 본 시각을 보여 준다.
  const stamp = (raw) => {
    const d = typeof raw === 'string' ? new Date(raw) : null;
    return d && Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 16).replace('T', ' ') : null;
  };
  const lastChecked = resolved ? stamp(v.fixedAt) : stamp(v.lastSeenAt);

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={IMPACT_APPEARANCE[v.impact]}>{v.impact}</Lozenge>
        <Lozenge appearance={resolved ? 'success' : 'default'}>
          {resolved ? 'Fixed in last scan' : 'Still failing'}
        </Lozenge>
      </Inline>
      <Text><Strong>Rule:</Strong> {v.title} ({v.ruleId})</Text>
      <Text>
        <Strong>Criteria:</Strong> {v.wcag.length ? `WCAG ${v.wcag.join(', ')}` : 'Best practice'}
        {v.kwcag.length ? ` · ${v.kwcag.map((k) => `KWCAG ${k.number} ${k.name}`).join(', ')}` : ''}
      </Text>
      <Text>
        <Strong>Elements:</Strong> {v.elementCount > 1 ? `${v.elementCount} failing (first: ${v.selector})` : v.selector}
      </Text>
      {safeUrl(v.pageUrl) ? (
        <Link href={safeUrl(v.pageUrl)} openNewTab>Open the page</Link>
      ) : (
        <Text>Page: {String(v.pageUrl ?? '')}</Text>
      )}
      {lastChecked && <Text>{resolved ? 'Fix confirmed' : 'Last seen failing'} {lastChecked} UTC</Text>}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
