import {beforeEach, mock, test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as fake from './helpers/fake-db.mjs';

const original = process.env.WORDSQUARE_ORIGINAL_ROOT;
const root = original ? pathToFileURL(resolve(original) + '/') : new URL('../', import.meta.url);
mock.module(new URL('server/lib/db.js', root).href, {exports:{
  db:fake.db, run:fake.run, selectAll:fake.selectAll, isDuplicate:fake.isDuplicate,
}});
const {default:action, wordsquareTick, WORDSQUARE_CHANNEL} = await import(new URL('server/lib/wordsquare-videos.js', root));
const samples = [
  ['TESTVIDEO01', '성경동화 &amp; 다음 이야기'],
  ['TESTVIDEO02', '성경 동화 기존에 지운 영상'],
  ['TESTVIDEO03', '시리즈 외 소식'],
  ['TESTVIDEO04', '바이블 프리즘 첫 이야기'],
];
const xml = '<feed>' + samples.map(([id,title]) => '<entry><yt:videoId>' + id + '</yt:videoId><title>' + title +
  '</title><published>2026-11-21T16:00:00Z</published></entry>').join('') + '</feed>';
const monday = new Date('2026-11-23T00:00:00Z');
let fetches;
beforeEach(() => {
  fake.reset({videos:[{id:1,video_key:'VD-historical',youtube_id:'TESTVIDEO02',status:'삭제',parts:[]}]});
  process.env.TEACHERSQUARE_CRON_KEY = 'local-only-wordsquare-test';
  fetches = 0;
  globalThis.fetch = async url => {
    assert.equal(url, 'https://www.youtube.com/feeds/videos.xml?channel_id=' + WORDSQUARE_CHANNEL);
    fetches++;
    return new Response(xml);
  };
});

test('말씀광장 미리보기·등록 결과와 일반 교재·영상 목록이 일치한다', async () => {
  const key = process.env.TEACHERSQUARE_CRON_KEY;
  assert.ok((await action.wordsquareSync({})).error);
  assert.equal(fetches, 0);
  const preview = await action.wordsquareSync({key, dry:true});
  assert.equal(fake.rows.videos.length, 1);
  assert.deepEqual(preview.added.map(v => [v.videoId,v.parts,v.date]),
    [['TESTVIDEO04',['무신앙'],'2026-11-22'],['TESTVIDEO01',['복음방'],'2026-11-22']]);
  const saved = await action.wordsquareSync({key});
  assert.deepEqual(saved.added, preview.added);
  const videos = (await import(new URL('server/actions/videos.js', root))).default;
  const listed = await videos.getVideos({});
  assert.deepEqual(listed.videos.map(v => [v.videoId, v.title]),
    [['TESTVIDEO01','성경동화 & 다음 이야기'],['TESTVIDEO04','바이블 프리즘 첫 이야기']]);
  assert.equal((await action.wordsquareSync({key})).added.length, 0);
});

test('월요일 09시~20시 예약에서 피드 실패 후 재시도, 중복 실행 방지', async t => {
  t.mock.timers.enable({apis:['Date'],now:monday.getTime() - 60000});
  assert.equal(await wordsquareTick(), null);
  t.mock.timers.setTime(monday.getTime());
  const feed = globalThis.fetch;
  globalThis.fetch = async () => new Response('',{status:503});
  assert.match((await wordsquareTick()).error, /503/);
  assert.equal(fake.rows.cohort_summary_log.length, 0);
  globalThis.fetch = feed;
  assert.equal((await wordsquareTick()).added.length, 2);
  assert.equal(await wordsquareTick(), null);
  assert.equal(fake.rows.cohort_summary_log.length, 1);
  fake.rows.cohort_summary_log.length = 0;
  t.mock.timers.setTime(monday.getTime() + 11*3600000);
  assert.equal(await wordsquareTick(), null);
  t.mock.timers.setTime(monday.getTime() + 24*3600000);
  assert.equal(await wordsquareTick(), null);
  assert.equal(fetches, 1);
});

test('현재 서버는 예약 인증과 동시 수동·예약 호출에도 같은 영상 한 행을 보장한다', {skip:!!original}, async t => {
  const {authenticateRequest} = await import('../server/lib/request-auth.js');
  await assert.rejects(authenticateRequest('wordsquareSync',{}), e => e.status === 401);
  const key = process.env.TEACHERSQUARE_CRON_KEY;
  const {body,actor} = await authenticateRequest('wordsquareSync',{key});
  assert.ok(actor.cron);
  t.mock.timers.enable({apis:['Date'],now:monday});
  const feed = globalThis.fetch;
  globalThis.fetch = async () => new Response('<html>Temporarily unavailable</html>');
  assert.ok((await wordsquareTick()).error);
  assert.equal(fake.rows.cohort_summary_log.length,0);
  globalThis.fetch = feed;
  const {actions} = await import('../server/registry.js');
  await Promise.all([actions.wordsquareSync(body),wordsquareTick()]);
  assert.deepEqual(fake.rows.videos.map(v=>v.youtube_id).sort(),['TESTVIDEO01','TESTVIDEO02','TESTVIDEO04']);
});
