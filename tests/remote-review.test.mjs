import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRemoteReview,remoteReviewFetch,reviewBackupBucket,requireReviewMember} from '../server/lib/remote-review.js';
import {reviewActionBlocked} from '../server/lib/isolated-review.js';
const runId='a'.repeat(32),ids=Array.from({length:7},(_,i)=>'990000000000'+i);
const env={VERCEL_ENV:'preview',SCJ_REMOTE_REVIEW:'1',SCJ_REVIEW_RUN_ID:runId,SCJ_REVIEW_BACKUP_BUCKET:'review-db-'+runId,SCJ_REVIEW_MEMBER_IDS:ids.join(','),TEACHERSQUARE_SYSTEM_OWNER_ID:ids[0],DATABASE_API_URL:'https://edu.scjthomas.kr/teachers/_db',DATABASE_API_KEY:'fixture-key',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture-legacy-key',ATT_BOT_TOKEN:'scj-review-att'};
test('원격 검증은 Preview·가상 계정·새 DB·별도 비공개 백업 설정만 허용한다',()=>{
 assert.equal(validateRemoteReview(env).members.size,7);assert.equal(reviewBackupBucket({}),'backups');
 for(const change of [{VERCEL_ENV:'production'},{DATABASE_API_KEY:''},{SCJ_REVIEW_BACKUP_BUCKET:'backups'},{SCJ_REVIEW_MEMBER_IDS:'123'},{ATT_BOT_TOKEN:'real-token'},{GEMINI_API_KEY:'fixture'},{DATABASE_API_SOCKET:'/tmp/db.sock'},{SCJ_ISOLATED_REVIEW:'1'}])assert.throws(()=>validateRemoteReview({...env,...change}));
});
test('새 DB와 시험 보관함만 실제 전송하며 운영 DB·기존 백업·공개 생성·리다이렉트를 차단한다',async()=>{
 const config=validateRemoteReview(env),sent=[],fetch=remoteReviewFetch(async(request,init)=>{sent.push({url:request.url,redirect:init.redirect});return new Response('{}');},config);
 await fetch(env.DATABASE_API_URL+'/rest/v1/rpc/scj_review_probe');
 await fetch(env.SUPABASE_URL+'/storage/v1/object/'+config.bucket+'/probe.gz');
 await fetch(env.SUPABASE_URL+'/storage/v1/bucket',{method:'POST',body:JSON.stringify({id:config.bucket,public:false})});
 for(const url of [env.SUPABASE_URL+'/rest/v1/teachers',env.SUPABASE_URL+'/storage/v1/object/backups/probe.gz',env.DATABASE_API_URL+'/storage/v1/object','https://external.invalid/'])await assert.rejects(()=>fetch(url));
 await assert.rejects(()=>fetch(env.SUPABASE_URL+'/storage/v1/bucket',{method:'POST',body:JSON.stringify({id:config.bucket,public:true})}));
 assert.equal(sent.length,3);assert(sent.every(r=>r.redirect==='error'));
});
test('실제 Telegram은 전송하지 않고 가짜 봇의 모의 응답만 반환한다',async()=>{
 let sent=0;const events=[],fetch=remoteReviewFetch(async()=>{sent++;throw Error('unexpected network');},validateRemoteReview(env),e=>events.push(e));
 const reply=await (await fetch('https://api.telegram.org/botscj-review-report/sendMessage',{method:'POST',body:'{}'})).json();
 assert.equal(reply.delivered,false);assert.equal(reply.ok,true);assert.equal(sent,0);
 await assert.rejects(()=>fetch('https://api.telegram.org/botreal-token/sendMessage'));assert.equal(sent,0);assert(events.every(e=>e.delivered===false));
});
test('실제 회원의 입장·예약 보고와 직접 첨부 경로는 막고 기본 운영 모드에는 제한을 추가하지 않는다',async()=>{
 const saved=Object.fromEntries(['SCJ_REMOTE_REVIEW','SCJ_REVIEW_MEMBER_IDS'].map(k=>[k,process.env[k]]));
 try{
  process.env.SCJ_REMOTE_REVIEW='1';process.env.SCJ_REVIEW_MEMBER_IDS=ids.join(',');
  requireReviewMember(ids[0]);assert.throws(()=>requireReviewMember('12345678'));assert.equal(reviewActionBlocked('backupNow'),true);
  const {roomDownload}=await import('../server/lib/room-download.js');
  assert.equal((await roomDownload(new Request('https://fixture.invalid/api/room-attachment',{method:'POST',body:'{}'}))).status,403);
  delete process.env.SCJ_REMOTE_REVIEW;requireReviewMember('12345678');assert.equal(reviewActionBlocked('backupNow'),false);
 }finally{for(const [key,value] of Object.entries(saved))value===undefined?delete process.env[key]:process.env[key]=value;}
});
