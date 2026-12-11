import React from 'react';
import ForgeReconciler from '@forge/react';
import { PageCheck } from './PageCheck';

// Confluence 페이지의 "…" 메뉴에서 연다. 지금 보고 있는 페이지를 바로 검사한다.
ForgeReconciler.render(
  <React.StrictMode>
    <PageCheck auto />
  </React.StrictMode>
);
