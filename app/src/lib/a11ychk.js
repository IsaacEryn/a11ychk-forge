// a11ychk.com 연동 API(v1) 클라이언트. 계약: a11ychk 저장소 docs/integration-api.md
// 키는 kvs 시크릿에만 둔다. Atlassian 사용자 정보(accountId 등)는 절대 보내지 않는다(docs/design.md 4절).
import { fetch } from '@forge/api';
import { kvs } from '@forge/kvs';
import { mockCreateScan, mockGetScan } from './mock';

const BASE_URL = 'https://www.a11ychk.com';
const KEY_SECRET = 'a11ychk:integrationKey';
const KEY_PATTERN = /^a11y_[A-Za-z0-9_-]{43}$/;

export class A11ychkError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    Object.assign(this, extra);
  }
}

// 데모 모드: 키 없이 화면과 Rovo 도구를 시연할 때만. `forge variables set A11YCHK_MODE mock`
export const isMockMode = () => process.env.A11YCHK_MODE === 'mock';

export const isValidKeyFormat = (key) => KEY_PATTERN.test(key);

export async function saveKey(key) {
  const trimmed = String(key ?? '').trim();
  if (!isValidKeyFormat(trimmed)) {
    throw new A11ychkError(400, 'keyFormat', 'The key must start with "a11y_" and be 48 characters long.');
  }
  await kvs.setSecret(KEY_SECRET, trimmed);
}

export async function deleteKey() {
  await kvs.deleteSecret(KEY_SECRET);
}

export async function hasKey() {
  return Boolean(await kvs.getSecret(KEY_SECRET));
}

async function request(method, path, body) {
  const key = await kvs.getSecret(KEY_SECRET);
  if (!key) {
    throw new A11ychkError(401, 'keyMissing', 'No A11Y Check integration key is set. A Jira admin can add one in the app settings.');
  }
  const res = await fetch(`${BASE_URL}${path}${path.includes('?') ? '&' : '?'}lang=en`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 본문이 JSON이 아니면 아래에서 serverError로 처리
  }
  if (!res.ok) {
    throw new A11ychkError(
      res.status,
      data?.code ?? 'serverError',
      data?.error ?? `A11Y Check returned HTTP ${res.status}.`,
      { scanId: data?.scanId, retryAfter: res.headers.get('retry-after') }
    );
  }
  return data;
}

// pages를 주면 그 페이지만, 없으면 url 한 페이지만 검사한다(Forge 쪽 기본값).
export async function createScan({ url, pages }) {
  const target = String(url ?? '').trim();
  if (!/^https?:\/\//i.test(target)) {
    throw new A11ychkError(400, 'url_bad_scheme', 'Enter a full http:// or https:// address.');
  }
  if (isMockMode()) return mockCreateScan(target);
  return request('POST', '/api/v1/scans', { url: target, pages: pages?.length ? pages : [target] });
}

export async function getScan(id) {
  if (isMockMode() || String(id).startsWith('mock-')) return mockGetScan(id);
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) {
    throw new A11ychkError(400, 'invalidRequest', 'Scan id is not valid.');
  }
  return request('GET', `/api/v1/scans/${id}`);
}
