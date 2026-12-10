import {test,beforeEach,mock} from 'node:test';
import assert from 'node:assert/strict';
import * as memory from './helpers/fake-db.mjs';

const room={dept:'부녀회/05지역',chat_id:'-990001/8',title:'가상 지역 방',active:true};
const inactive={...room,dept:'가상 해제방',active:false};
const syntheticOwner='9900000000990';
let dbWrites,failSentRecord;
function from(table) {
  const query=memory.db().from(table);
  for(const method of ['insert','update','upsert','delete']) {
    const original=query[method]?.bind(query);
    if(!original)continue;
    query[method]=(...args)=>{
      dbWrites++;
      if(table==='edu_delivery_log'&&method==='insert'&&memory.rows.edu_delivery_log.some(row=>row.delivery_key===args[0].delivery_key)) {
        return Promise.resolve({data:null,error:{code:'23505'}});
      }
      if(failSentRecord&&table==='edu_delivery_log'&&method==='update'&&args[0].status==='sent') {
        const failure={data:null,error:{message:'private record detail'}};
        return {eq(){return this;},select(){return Promise.resolve(failure);}};
      }
      return original(...args);
    };
  }
  return query;
}

await mock.module('../server/lib/db.js',{exports:{db:()=>({from}),run:memory.run,selectAll:memory.selectAll}});
await mock.module('../server/lib/table-image.js',{exports:{tablePng(){throw Error('그림 생성 범위 아님');}}});
await mock.module('../server/actions/roster.js',{exports:{
  isApprover:async id=>id===syntheticOwner,loadRoster:async()=>[],
  findTeacher(){},findTeacherLoose(){},fixActivityNids(){},adminsAsTeachers(){},
}});
process.env.ATT_BOT_TOKEN='local-test-secret';
const {reportRoomsAdmin,sendRoomBoard,sendRoomBoardConfirmed}=await import('../server/lib/report-room.js');
const {deliverEduParts}=await import('../server/lib/edu-delivery.js');

beforeEach(()=>{
  memory.reset({report_rooms:[room,inactive],edu_delivery_log:[],cohort_summary_log:[]});
  dbWrites=0;
  failSentRecord=false;
});

test('기존 보고방 권한으로 등록 한 곳을 전송·기록변경 없이 점검한다',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const method=new URL(url).pathname.split('/').at(-1);
    const body=JSON.parse(options.body);
    calls.push(method);
    if(method==='getMe')return Response.json({ok:true,result:{id:123}});
    assert.equal(body.chat_id,'-990001');
    if(method==='getChat')return Response.json({ok:true,result:{title:'가상 지역 방',type:'supergroup',is_forum:true}});
    assert.equal(method,'getChatMember');
    assert.equal(body.user_id,123);
    return Response.json({ok:true,result:{status:'restricted',can_send_messages:false}});
  });
  const check=(key,memberId=syntheticOwner)=>reportRoomsAdmin({op:'check',key,memberId,chatId:'-arbitrary'});
  assert.match((await check(room.dept,'denied')).error,/담당 관리자/);
  assert.match((await check('-arbitrary')).error,/등록된/);
  assert.equal((await check(inactive.dept)).check.status,'off');
  assert.deepEqual(calls,[]);
  assert.deepEqual((await check(room.dept)).check,{
    ok:false,label:room.dept,title:room.title,status:'restricted',problems:['봇이 글을 못 씀(제한)'],
  });
  assert.deepEqual(calls,['getMe','getChat','getChatMember']);
  assert.equal(dbWrites,0);
});

test('보고 오류 로그는 제공자 숫자와 미확정 상태만 남기고 내용을 노출하지 않는다',async t=>{
  const logs=[],sends=[];
  let status=400;
  t.mock.method(console,'warn',message=>logs.push(message));
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const method=new URL(url).pathname.split('/').at(-1);
    assert.equal(method,'sendMessage');
    sends.push(JSON.parse(options.body));
    if(status===200)return Response.json({ok:true,result:{message_id:8}});
    return Response.json({ok:false,error_code:status,description:'LOCAL-PRIVATE-BODY -990001 local-test-secret',parameters:{retry_after:status===429?12:undefined}},{status});
  });
  const part={room,text:'LOCAL-PRIVATE-BODY'};
  for(status of [400,403,429,200]) {
    failSentRecord=status===200;
    const meeting={meetingId:'MT-LOCAL-'+status,date:'2026-12-10'};
    const first=await deliverEduParts(meeting,'최종',[part]);
    assert.equal(first.failed.length,1);
    assert.equal(memory.rows.edu_delivery_log.find(r=>r.meeting_id===meeting.meetingId).status,'unknown');
    await deliverEduParts(meeting,'최종',[part]);
  }
  assert.equal(sends.length,4);
  assert.equal(logs.length,4);
  assert.ok(logs.every(line=>!/(LOCAL-PRIVATE-BODY|-990001|local-test-secret|private record detail|https:\/\/)/.test(line)));
  const diagnostics=logs.map(line=>JSON.parse(line.slice('[edu-delivery] '.length)));
  assert.deepEqual(diagnostics.map(({reason,httpStatus,providerCode,retryAfter,confirmedRejected})=>[reason,httpStatus,providerCode,retryAfter,confirmedRejected]),[
    ['provider_rejected',400,400,null,true],
    ['provider_rejected',403,403,null,true],
    ['rate_limited',429,429,12,false],
    ['sent_record_unconfirmed',null,null,null,false],
  ]);
});

test('확정 사진 거절과 방 이전은 같은 전송 결과를 유지하며 고정된 이벤트명만 기록한다',async t=>{
  const plainRoom={...room,chat_id:'-990001'};
  memory.reset({report_rooms:[plainRoom]});
  const logs=[],calls=[];
  const privateDetail='LOCAL-PRIVATE-BODY -990001 -990002 https://local.invalid/local-test-secret';
  const replies=[
    () => Response.json({ok:false,error_code:400,description:privateDetail},{status:400}),
    () => Response.json({ok:false,error_code:400,description:privateDetail,parameters:{migrate_to_chat_id:-990002}},{status:400}),
    () => Response.json({ok:true,result:{message_id:17}}),
    () => {throw Error(privateDetail);},
    () => {throw Error(privateDetail);},
    () => Response.json({ok:true,result:{message_id:18}}),
  ];
  t.mock.method(console,'log',message=>logs.push(message));
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const method=new URL(url).pathname.split('/').at(-1);
    const destination=method==='sendPhoto'?options.body.get('chat_id'):JSON.parse(options.body).chat_id;
    calls.push([method,destination]);
    return replies[calls.length-1]();
  });
  const image=Buffer.from('가상 장면');
  assert.equal(await sendRoomBoardConfirmed(plainRoom,image,privateDetail,privateDetail),17);
  assert.equal(memory.rows.report_rooms[0].chat_id,'-990002');
  const migrated={...plainRoom,chat_id:'-990002'};
  await assert.rejects(sendRoomBoardConfirmed(migrated,image,privateDetail,privateDetail),/수신 여부를 확인하지 못했어요/);
  assert.equal(calls.length,4,'불명확한 사진 뒤에는 텍스트 전송이 없다');
  assert.equal(await sendRoomBoard(migrated,image,privateDetail,privateDetail),18);
  assert.deepEqual(calls,[
    ['sendPhoto','-990001'],['sendMessage','-990001'],['sendMessage','-990002'],
    ['sendPhoto','-990002'],['sendPhoto','-990002'],['sendMessage','-990002'],
  ]);
  assert.deepEqual(logs,[
    '[report-room] photo_rejected_text_fallback',
    '[report-room] stored_chat_migrated',
    '[report-room] photo_failed_text_fallback',
  ]);
});
