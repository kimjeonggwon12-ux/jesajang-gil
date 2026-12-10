import { createClient } from '@supabase/supabase-js';
import {unixRestFetch} from './unix-fetch.js';

let client;

const authOptions = { persistSession: false, autoRefreshToken: false };
function databaseSettings() {
  const url = String(process.env.DATABASE_API_URL || '').trim();
  const key = String(process.env.DATABASE_API_KEY || '').trim();
  if (!!url !== !!key) throw new Error('DATABASE_API_URL과 DATABASE_API_KEY를 함께 설정하세요.');
  if (!url) return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY, dedicated: false };
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('DB API 기준 주소를 확인하세요.'); }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash
    || (parsed.protocol !== 'https:' && !local && !process.env.DATABASE_API_SOCKET)
    || /\/rest\/v1\/?$/.test(parsed.pathname)
    || (process.env.DATABASE_API_SOCKET && parsed.pathname !== '/')) {
    throw new Error('DB API는 HTTPS 기준 주소로 설정하세요. 인증값·쿼리·/rest/v1은 주소에 넣지 마세요.');
  }
  return { url: url.replace(/\/+$/, ''), key, dedicated: true };
}

function restOnlyFetch(base) {
  const expected = new URL(base + '/rest/v1/');
  return async (input, init) => {
    const request = new Request(input, init), url = new URL(request.url);
    if (url.origin !== expected.origin || !url.pathname.startsWith(expected.pathname) || url.username || url.password) {
      throw new Error('지정 DB API의 REST 경로만 호출할 수 있어요.');
    }
    // 다른 주소로 이동하며 DB 키를 전달하거나 저장을 재시도하지 않는다.
    return globalThis.fetch(request, { redirect: 'error' });
  };
}

/** 업무 DB 전용. 별도 접속을 설정하지 않으면 기존 Supabase 연결을 유지한다. */
export function db() {
  if (!client) {
    const { url, key, dedicated } = databaseSettings();
    if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 환경변수가 없습니다.');
    const socket=process.env.DATABASE_API_SOCKET;
    const fetch = socket ? unixRestFetch(socket, url) : dedicated ? restOnlyFetch(url) : null;
    client = createClient(url, key, { auth: authOptions, ...(fetch ? { global: { fetch } } : {}) });
  }
  return client;
}

/** 오류를 예외로 바꿔 data 만 돌려준다. */
export async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** DB 의 "겹치면 안 됨" 제약에 걸린 오류인가(동시에 같은 것을 두 번 넣으려 한 경우). */
export const isDuplicate = (err) => /duplicate key/i.test(String(err?.message || err));

const PAGE = 1000;

/**
 * 한 번에 1000행까지만 주는 API 제한을 넘어 전부 읽는다.
 * build() 는 순서가 고정된 쿼리를 새로 만들어 돌려줘야 한다.
 */
export async function selectAll(build, expectedPages = 1) {
  const rows = [];
  // 몇 쪽이 될지 짐작이 가면 그만큼은 한꺼번에 요청한다(차례로 기다리지 않게).
  for (let from = 0; ; from += PAGE * expectedPages) {
    const pages = await Promise.all(Array.from({ length: expectedPages }, (_, i) =>
      run(build().range(from + i * PAGE, from + (i + 1) * PAGE - 1))));
    for (const page of pages) rows.push(...page);
    if (pages.at(-1).length < PAGE) return rows;
  }
}
