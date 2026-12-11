import React, { useEffect, useState } from 'react';
import {
  Box, Button, ErrorMessage, Heading, HelperMessage, Inline, Label, Link,
  SectionMessage, Select, Stack, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const buildDefaultTitle = (scan, source) => {
  const isPage = source === 'confluence-page' || scan?.kind === 'confluence-page';
  const rawDate = scan?.finishedAt ?? scan?.checkedAt ?? scan?.createdAt ?? new Date().toISOString();
  const date = String(rawDate).slice(0, 10);
  if (isPage) {
    const name = String(scan?.title ?? '').trim() || 'Confluence page';
    return `Accessibility report - ${name} - ${date}`;
  }
  let host = String(scan?.url ?? '').trim();
  try {
    host = new URL(host).host || host;
  } catch {
    // URL 파싱에 실패하면 원문을 쓴다.
  }
  return `Accessibility report - ${host || 'web page'} - ${date}`;
};

const safeReportLink = (u) => {
  const s = String(u ?? '').trim();
  if (!s) return null;
  if (s.startsWith('/wiki/')) return s;
  try {
    const p = new URL(s);
    return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : null;
  } catch {
    return null;
  }
};

export const PublishReport = ({ product = 'Confluence', source = 'web-scan', scan, resetKey, idPrefix = 'report' }) => {
  const defaultTitle = buildDefaultTitle(scan, source);
  const [spaces, setSpaces] = useState(null);
  const [spacesError, setSpacesError] = useState('');
  const [space, setSpace] = useState(null);
  const [spaceError, setSpaceError] = useState('');
  const [title, setTitle] = useState(defaultTitle);
  const [titleError, setTitleError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [published, setPublished] = useState(null);

  useEffect(() => {
    let active = true;
    invoke('listSpaces').then((r) => {
      if (!active) return;
      if (r.error) setSpacesError(r.error.message);
      else setSpaces(r.spaces ?? []);
    });
    return () => { active = false; };
  }, []);

  // 새 검사나 페이지 검사가 시작되면 앞 게시 결과와 제목 입력 상태를 초기화한다.
  useEffect(() => {
    setTitle(defaultTitle);
    setTitleError('');
    setSpaceError('');
    setPublishError('');
    setPublished(null);
  }, [resetKey, defaultTitle]);

  const onPublish = async () => {
    setPublished(null);
    setPublishError('');
    if (publishing) return;
    if (!space) {
      setSpaceError('Choose a Confluence space to publish the report in.');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setTitleError('Enter a page title for the report.');
      return;
    }
    setSpaceError('');
    setTitleError('');
    setPublishing(true);
    const payload = source === 'confluence-page'
      ? { pageCheck: scan, spaceId: space.value, title: cleanTitle }
      : { scanId: scan.id, spaceId: space.value, title: cleanTitle };
    const res = await invoke('publishReport', payload);
    setPublishing(false);
    if (res.error) {
      setPublishError(res.error.message);
      return;
    }
    setPublished(res.page);
  };

  if (spacesError) {
    return (
      <Stack space="space.100">
        <Heading as="h3">Publish report to Confluence</Heading>
        <Text>
          {product === 'Jira'
            ? 'Confluence is not available on this site, so this report cannot be published to Confluence.'
            : 'Confluence spaces could not be loaded, so this report cannot be published right now.'}
        </Text>
      </Stack>
    );
  }

  // Jira에서는 Confluence 스페이스 목록 조회가 성공한 뒤에만 게시 UI를 연다.
  if (product === 'Jira' && spaces === null) {
    return (
      <Stack space="space.100">
        <Heading as="h3">Publish report to Confluence</Heading>
        <Text>Checking Confluence availability…</Text>
      </Stack>
    );
  }

  const spaceFieldId = `${idPrefix}-space`;
  const titleFieldId = `${idPrefix}-title`;
  const pageLink = published ? safeReportLink(published.url) : null;

  return (
    <Stack space="space.150">
      <Heading as="h3">Publish report to Confluence</Heading>
      <Box>
        <Label labelFor={spaceFieldId}>Confluence space</Label>
        <Box xcss={{ width: '320px' }}>
          <Select
            inputId={spaceFieldId}
            isLoading={spaces === null}
            options={(spaces ?? []).map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }))}
            value={space}
            onChange={(opt) => {
              setSpace(opt);
              setSpaceError('');
            }}
            placeholder="Choose a space"
          />
        </Box>
        {spaceError && <ErrorMessage>{spaceError}</ErrorMessage>}
      </Box>

      <Box>
        <Label labelFor={titleFieldId}>Page title</Label>
        <Inline space="space.100" alignBlock="start">
          <Box xcss={{ flexGrow: 1 }}>
            <Textfield
              id={titleFieldId}
              name={titleFieldId}
              defaultValue={defaultTitle}
              key={`title-${resetKey}`}
              isInvalid={Boolean(titleError)}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleError('');
              }}
            />
          </Box>
          <Button appearance="primary" onClick={onPublish}>
            {publishing ? 'Publishing…' : 'Publish report'}
          </Button>
        </Inline>
        {titleError ? (
          <ErrorMessage>{titleError}</ErrorMessage>
        ) : (
          <HelperMessage>Creates a Confluence page with the summary and grouped findings.</HelperMessage>
        )}
      </Box>

      {publishError && (
        <SectionMessage appearance="error" title="Could not publish the report">
          <Text>{publishError}</Text>
        </SectionMessage>
      )}

      {published && (
        <SectionMessage appearance="success" title="Report published to Confluence">
          <Text>{`Created "${published.title}".`}</Text>
          {pageLink && (
            <Text>
              <Link href={pageLink} openNewTab>Open the published Confluence report</Link>
            </Text>
          )}
        </SectionMessage>
      )}
    </Stack>
  );
};
