import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedEduReport, ER, today } from './helpers/edu-report-fixture.mjs';
import { ids, jwt, sql } from './helpers/local-db.mjs';

test('정기교육 예약 실행에서 오전·마감 보고, 정책 누락과 재시도를 확인한다', async t => {
  for (const key of Object.keys(process.env)) {
    if (/SUPABASE|TEACHERSQUARE|GEMINI|TELEGRAM|R2_|ATT_|BOT_TOKEN|EDU_ATTENDANCE/.test(key)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, {
    SUPABASE_URL: 'http://127.0.0.1:58733',
    SUPABASE_SERVICE_ROLE_KEY: jwt('service_role'),
    ATT_BOT_TOKEN: 'fake-local-only',
    ATT_ADMIN_CHAT: '-990019',
    EDU_ATTENDANCE_TEST_CHAT: '-990019',
    TEACHERSQUARE_CRON_KEY: 'local-only-automation-test',
  });

  const day = today();
  seedEduReport();
  sql(`delete from attend_meetings where meeting_id='${ER.other}'`);
  const originalFetch = globalThis.fetch;
  const originalTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (callback, delay, ...args) => {
    return originalTimeout(callback, delay === 3200 || delay === 1500 ? 1 : delay, ...args);
  };
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.origin === 'http://127.0.0.1:58733') {
      return originalFetch(input, {...init, redirect:'error'});
    }
    if (url.origin !== 'https://api.telegram.org' || !/^\/botfake-local-only\/send(?:Message|Photo|Document)$/.test(url.pathname)) {
      throw Error('격리 검증 외부 요청 차단');
    }
    const body = init?.body;
    const chat = String(body instanceof FormData ? body.get('chat_id') : JSON.parse(body || '{}').chat_id || '');
    assert.match(chat, /^-990\d+$/);
    calls.push({chat, method:url.pathname.split('/').at(-1)});
    return Response.json({ok:true,result:{message_id:calls.length}});
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalTimeout;
  });
  t.mock.timers.enable({apis:['Date'],now:new Date(day+'T11:00:00+09:00')});
  const { default: attendance } = await import('../server/actions/attendance.js');
  const { withActor } = await import('../server/lib/request-context.js');
  const tick = () => withActor({cron:true}, () => attendance.attAutoSummary({key:process.env.TEACHERSQUARE_CRON_KEY}));
  const delivery = phase => Number(sql(`select count(*) from edu_delivery_log where meeting_id='${ER.meeting}' and phase='${phase}' and status='sent'`));
  // 기존 마감 파일 단계는 동일한 번호의 표시 형식만 정리한다.
  const sourceRecords = () => sql(`select md5(jsonb_agg(to_jsonb(r) - 'member_id' order by id)::text) from attend_records r where meeting_id='${ER.meeting}'`);
  const recordsBefore = sourceRecords();
  const status = () => sql(`select status from attend_meetings where meeting_id='${ER.meeting}'`);

  const morning = await tick();
  assert.equal(morning.ok,true,JSON.stringify(morning.failures));
  assert.ok(delivery('오전')>0);
  assert.equal(delivery('최종'),0);
  assert.equal(status(),'열림');
  const morningCalls = calls.length;
  assert.equal((await tick()).ok,true);
  assert.equal(calls.length,morningCalls);

  t.mock.timers.setTime(Date.parse(day+'T20:55:00+09:00'));
  sql(`delete from edu_roster_policy where roster_key='${ER.key}'`);
  const missing = await tick();
  assert.equal(missing.ok,false);
  assert.ok(missing.failures.some(f => f.ref===ER.meeting && f.phase==='최종' && f.reason==='education_policy_missing'));
  assert.equal(status(),'닫힘');
  const incompleteCalls = calls.length;
  assert.equal((await tick()).ok,false);
  assert.equal(calls.length,incompleteCalls);

  sql(`insert into edu_roster_policy(roster_key,excluded_positions,always_present_nids,dept_overrides) values('${ER.key}','{원장}','{9900000000101}','{"9900000000104":"협력교회"}')`);
  const final = await tick();
  assert.equal(final.ok,true,JSON.stringify(final.failures));
  assert.ok(final.closed.includes(ER.meeting));
  assert.ok(delivery('최종')>0);
  assert.equal(status(),'집계완료');
  const completedCalls = calls.length;
  assert.equal((await tick()).ok,true);
  assert.equal(calls.length,completedCalls);
  assert.equal(sourceRecords(),recordsBefore);
  assert.equal(sql(`select count(*) from attend_records where meeting_id='${ER.meeting}' and nid='${ids.member}'`),'1');
});
