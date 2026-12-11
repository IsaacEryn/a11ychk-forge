import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ErrorMessage, HelperMessage, Inline, Label, Link, SectionMessage,
  Spinner, Stack, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [setup, setSetup] = useState(null);
  const [key, setKey] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [status, setStatus] = useState('');
  // UI Kit 입력창은 value를 묶으면 빠른 입력에서 글자가 사라진다. 비제어로 두고, 비울 때는 key를 바꿔 새로 그린다.
  const [fieldVersion, setFieldVersion] = useState(0);

  const load = () => invoke('getSetup').then(setSetup);
  useEffect(() => { load(); }, []);

  const onSave = async () => {
    setStatus('');
    if (!/^a11y_[A-Za-z0-9_-]{43}$/.test(key.trim())) {
      setFieldError('The key starts with "a11y_" and is 48 characters long. Copy it again from A11Y Check.');
      return;
    }
    setFieldError('');
    const res = await invoke('saveKey', { key: key.trim() });
    if (res.error) {
      setFieldError(res.error.message);
      return;
    }
    setKey('');
    setFieldVersion((n) => n + 1);
    setStatus('Key saved. People on this site can now run scans.');
    load();
  };

  const onRemove = async () => {
    const res = await invoke('deleteKey');
    setStatus(res.error ? res.error.message : 'Key removed. Scans are off until a new key is added.');
    load();
  };

  if (!setup) return <Spinner label="Loading" />;

  return (
    <Stack space="space.300">
      <Text>
        Scans run on A11Y Check with the integration key below. Only the page address is sent; no Atlassian user
        data leaves this site.
      </Text>
      {status && (
        <SectionMessage appearance="success">
          <Text>{status}</Text>
        </SectionMessage>
      )}
      <Text>{setup.hasKey ? 'An integration key is saved.' : 'No integration key is saved yet.'}</Text>
      <Box>
        <Label labelFor="integration-key">{setup.hasKey ? 'Replace integration key' : 'Integration key'}</Label>
        <Textfield
          id="integration-key"
          name="integration-key"
          type="password"
          autoComplete="off"
          key={`key-${fieldVersion}`}
          isInvalid={Boolean(fieldError)}
          onChange={(e) => setKey(e.target.value)}
        />
        {fieldError ? (
          <ErrorMessage>{fieldError}</ErrorMessage>
        ) : (
          <HelperMessage>
            Create one at A11Y Check → My page → Integration keys. It is stored as an encrypted app secret.
          </HelperMessage>
        )}
      </Box>
      <Inline space="space.100">
        <Button appearance="primary" onClick={onSave}>Save key</Button>
        {setup.hasKey && <Button appearance="subtle" onClick={onRemove}>Remove key</Button>}
      </Inline>
      <Link href="https://www.a11ychk.com/en/mypage/integrations" openNewTab>Open A11Y Check integration keys</Link>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
