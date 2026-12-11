import React from 'react';
import ForgeReconciler, { Text } from '@forge/react';

// 위반과 연결된 이슈면 위반 정보·재검사 상태를 보여 줄 자리(12/13~ 작업).
const App = () => <Text>This issue is not linked to an accessibility violation yet.</Text>;

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
