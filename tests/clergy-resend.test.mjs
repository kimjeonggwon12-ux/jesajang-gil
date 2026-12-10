import assert from 'node:assert/strict';
import {beforeEach,mock,test} from 'node:test';
import * as fake from './helpers/fake-db.mjs';

for(const key of Object.keys(process.env))if(/SUPABASE|TEACHERSQUARE|TELEGRAM|ATT_BOT|R2_|VERCEL|AUTH_SIGNING/.test(key))delete process.env[key];
process.env.TEACHERSQUARE_CRON_KEY='isolated-job';
process.env.EDU_ATTENDANCE_TEST_CHAT='-990004/11';
const realDb=await import('../server/lib/db.js');
mock.module('../server/lib/db.js',{exports:{...realDb,...fake}});
const room=await import('../server/lib/report-room.js');
let calls=[],faultAt=0;
function record(id,text,form){
 calls.push({id,text,form});
 if(calls.length===faultAt)throw Error('시험 응답 끊김');
}
mock.module('../server/lib/report-room.js',{exports:{...room,
 sendRoomCardText:async(r,png,text)=>{assert.ok(Buffer.isBuffer(png));record(r.chat_id,text,'card');},
 sendRoomText:async(id,text)=>record(id,text,'text'),
}});
const attendance=await import('../server/lib/room-attendance.js');
mock.module('../server/lib/room-attendance.js',{exports:{...attendance,
 kyoPreview:async(m,phase)=>({png:Buffer.from('sample'),caption:'시험 요약',texts:['첫 명단 '+phase,'다음 명단 '+m.title]}),
}});
const {default:handler}=await import('../api/index.js');
const {deliverReportBatch}=await import('../server/lib/report-delivery-batch.js');
const base={action:'tsKyoResend',meetingId:'SAMPLE',key:'isolated-job'};
async function request(options={}){
 let status=0,value;
 await handler({method:'POST',body:{...base,...options}},{setHeader(){},status(n){status=n;return this;},json(v){value=v;return this;}});
 return {status,value};
}
beforeEach(()=>{
 calls=[];faultAt=0;process.env.EDU_ATTENDANCE_TEST_CHAT='-990004/11';
 fake.reset({attend_meetings:[{meeting_id:'SAMPLE',title:'교육',date:'2026-11-24',status:'열림'}],
  report_rooms:[
   {dept:'교역자',chat_id:'-990001/10',active:true},{dept:'#중진',chat_id:'-990002',active:true},
   {dept:'#교육:'+attendance.THURSDAY_MISSION_SERIES_ID,chat_id:'-990003',active:true},
   {dept:'교역자',chat_id:'-990099',active:false},{dept:'*',chat_id:'-990098',active:true},
  ]});
});
test('서버 작업 인증을 확인하며 견본은 전달 기록을 쓰지 않는다',async()=>{
 assert.equal((await request({key:''})).status,401);
 assert.equal((await request({key:'',dry:true})).status,401);
 assert.ok((await request({meetingId:'absent'})).value.error);
 const {value}=await request({dry:true,phase:'오전'});
 assert.deepEqual(value,{ok:true,caption:'시험 요약',texts:['첫 명단 오전','다음 명단 교육']});
 assert.deepEqual(calls,[]);assert.deepEqual(fake.rows.edu_delivery_log,[]);assert.deepEqual(fake.rows.cohort_summary_log,[]);
});
test('교역자 기본 방·목요 교육방·중진방·개인 시험방만 각각 선택한다',async()=>{
 for(const [to,id] of [[undefined,'-990001/10'],['edu','-990003'],['jungjin','-990002'],['test','-990004/11']]){
  calls=[];const r=await request({to});assert.deepEqual(r.value,{ok:true,sent:[id]});
  assert.deepEqual(calls,[{id,text:'첫 명단 최종',form:'card'},{id,text:'다음 명단 교육',form:'text'}]);
 }
 assert.equal(fake.rows.cohort_summary_log.filter(r=>r.cohort_id==='#jungjin:kyo').length,1);
 assert.equal(fake.rows.edu_delivery_log.length,4);
});
test('잘못된 목적지나 미연결 방에서 다른 방으로 발송하지 않는다',async()=>{
 assert.ok((await request({to:'unknown'})).value.error);
 fake.rows.report_rooms.find(r=>r.dept==='#중진').active=false;
 assert.equal((await request({to:'jungjin'})).value.ok,false);
 delete process.env.EDU_ATTENDANCE_TEST_CHAT;
 assert.equal((await request({to:'test'})).status,503);
 assert.deepEqual(calls,[]);assert.deepEqual(fake.rows.edu_delivery_log,[]);
});
const automaticContext={namespace:'#jungjin:kyo',kind:'최종',ref:'SAMPLE',date:'2026-11-24',room:{dept:'#중진',chat_id:'-990002'}};
test('중진 첫 수동 발송은 예약과 완료 기록을 공유하고 이미 완료된 보고는 의도적으로 다시 보낼 수 있다',async()=>{
 assert.ok((await request({to:'jungjin'})).value.ok);
 const automatic=await deliverReportBatch(automaticContext,async()=>assert.fail('이미 전달된 자료'));
 assert.equal(automatic.state,'legacy');assert.equal(calls.length,2);
 assert.ok((await request({to:'jungjin'})).value.ok);
 assert.equal(calls.length,4);assert.equal(fake.rows.cohort_summary_log.length,1);
});
test('첫 중진 발송 중 응답이 끊기면 자동 발송도 멈추고 완료 표식을 남기지 않는다',async()=>{
 faultAt=2;const first=await request({to:'jungjin'});assert.equal(first.value.ok,false);
 assert.equal(fake.rows.edu_delivery_log[0].status,'unknown');assert.equal(fake.rows.cohort_summary_log.length,0);
 assert.equal((await deliverReportBatch(automaticContext,async()=>assert.fail('미확인 자료'))).ok,false);
 assert.equal((await request({to:'jungjin'})).value.ok,false);assert.equal(calls.length,2);
});
