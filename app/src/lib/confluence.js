// Confluence 페이지 본문(ADF)을 읽어 문서 검사를 돌린다. asUser()로 읽어서
// 그 사람이 볼 수 있는 페이지만 검사된다.
import api, { route } from '@forge/api';
import { checkAdf } from './adfCheck';

// 페이지 ID나 페이지 URL(…/pages/123456/…)을 받는다.
export function pageIdFrom(input) {
  const s = String(input ?? '').trim();
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/\/pages\/(\d+)/) ?? s.match(/[?&]pageId=(\d+)/);
  return m ? m[1] : null;
}

export async function checkConfluencePage(pageId, lang = 'en') {
  const res = await api.asUser().requestConfluence(
    route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) {
    const err = new Error(res.status === 404 ? 'Page not found, or you cannot view it.' : `Confluence returned HTTP ${res.status}.`);
    err.status = res.status;
    throw err;
  }
  const page = await res.json();
  const adf = JSON.parse(page.body?.atlas_doc_format?.value ?? '{"type":"doc","content":[]}');
  const base = page._links?.base ?? '';
  const pageUrl = `${base}${page._links?.webui ?? ''}`;
  const result = checkAdf(adf, { pageId, pageUrl, lang });
  return { id: `page-${pageId}`, status: 'done', kind: 'confluence-page', pageId, title: page.title, url: pageUrl, checkedAt: new Date().toISOString(), ...result };
}
