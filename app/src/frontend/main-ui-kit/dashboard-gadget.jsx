import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, DonutChart, EmptyState, Heading, Inline, LineChart, Link, SectionMessage, Spinner, Stack, Strong, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// 영향도 순서, 이름, 차트 색을 지정하고 같은 숫자를 글로도 보여 준다
// (차트만으로는 화면 낭독기 사용자가 값을 읽기 어렵다).
const IMPACTS = [
  { key: 'critical', label: 'Critical', color: '#C9372C' },
  { key: 'serious', label: 'Serious', color: '#D97008' },
  { key: 'moderate', label: 'Moderate', color: '#B38600' },
  { key: 'minor', label: 'Minor', color: '#626F86' },
];
const IMPACT_PALETTE = IMPACTS.map(({ label, color }) => ({ key: label, value: color }));

const shortDate = (iso) => (iso ? iso.slice(5, 10).replace('-', '/') : '');
// 같은 날 검사가 여러 번이면 x축이 겹치므로 차트에는 시각(UTC)까지 붙인다.
const shortDateTime = (iso) => (iso ? `${shortDate(iso)} ${iso.slice(11, 16)}` : '');

const Stat = ({ label, value }) => (
  <Box xcss={{ minWidth: '96px' }}>
    <Text><Strong>{value}</Strong></Text>
    <Text>{label}</Text>
  </Box>
);

const App = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    invoke('getDashboard').then(setData);
  }, []);

  if (!data) return <Spinner label="Loading accessibility dashboard" />;

  const { counts, history, error } = data;
  const last = history[history.length - 1];
  const prev = history[history.length - 2];
  // 소수 계산 오차(-22.7999…)가 보이지 않게 소수 첫째 자리로 맞춘다.
  const delta = last && prev ? Math.round((last.complianceRate - prev.complianceRate) * 10) / 10 : null;

  if (!last && !counts?.openTotal && !counts?.fixed) {
    return (
      <EmptyState
        header="No accessibility data yet"
        description="Run a scan on the Accessibility (a11ychk) page and sync it to Jira. Results appear here."
      />
    );
  }

  const donut = IMPACTS.map((i) => ({ impact: i.label, count: counts?.open[i.key] ?? 0 })).filter((d) => d.count > 0);
  const trend = history.map((h) => ({ date: shortDateTime(h.finishedAt), rate: h.complianceRate, series: 'Compliance %' }));

  return (
    <Stack space="space.200">
      {data.demo && (
        <SectionMessage appearance="information">
          <Text>Demo mode: numbers come from sample scans.</Text>
        </SectionMessage>
      )}
      {error && (
        <SectionMessage appearance="warning">
          <Text>{error.message}</Text>
        </SectionMessage>
      )}

      <Inline space="space.300" shouldWrap>
        <Stat label="Compliance (last scan)" value={last ? `${last.complianceRate}%` : '—'} />
        <Stat
          label="Change since previous scan"
          value={delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta} pts`}
        />
        <Stat label="Open issues" value={counts?.openTotal ?? '—'} />
        <Stat label="Fixed issues" value={counts?.fixed ?? '—'} />
      </Inline>

      {counts && (
        <Stack space="space.100">
          <Heading as="h3">Open issues by impact</Heading>
          <Text>
            {IMPACTS.map((i) => `${i.label} ${counts.open[i.key]}`).join(' · ')}
          </Text>
          {donut.length > 0 && (
            <DonutChart
              data={donut}
              colorAccessor="impact"
              colorPalette={IMPACT_PALETTE}
              labelAccessor="impact"
              valueAccessor="count"
              height={220}
              showMarkLabels
              hideMenu
            />
          )}
        </Stack>
      )}

      {trend.length > 1 && (
        <Stack space="space.100">
          <Heading as="h3">Compliance rate by scan</Heading>
          <Text>{trend.map((t) => `${t.date} ${t.rate}%`).join(' · ')}</Text>
          <LineChart data={trend} xAccessor="date" yAccessor="rate" colorAccessor="series" height={200} hideMenu />
        </Stack>
      )}

      {last && <Text>Last scan: {last.url} · {last.violations} violating elements</Text>}
      {last?.id && !String(last.id).startsWith('mock-') && (
        <Link href={`https://www.a11ychk.com/en/scans/${last.id}/report`} openNewTab>Open the latest A11Y Check report</Link>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
