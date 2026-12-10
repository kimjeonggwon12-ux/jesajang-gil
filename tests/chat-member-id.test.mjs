import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import * as fake from './helpers/fake-db.mjs';
import {createPrivateChat} from '../next-app/lib/private-chat.mjs';

globalThis.fetch=async()=>{throw Error('외부 통신 차단');};
mock.module('../server/lib/db.js',{exports:{db:fake.db,run:fake.run,selectAll:fake.selectAll,isDuplicate:fake.isDuplicate}});
const {default:chat}=await import('../server/actions/chat.js');
const {authenticateRequest}=await import('../server/lib/request-auth.js');
const {withActor}=await import('../server/lib/request-context.js');
const {tokenFor,pinVersion}=await import('../server/lib/auth.js');
const {encId,maskOut,unmaskIn}=await import('../server/lib/idref.js');
const {fixMemberIds}=await import('../server/lib/id-alias.js');
const {normId}=await import('../server/lib/util.js');
const tick=()=>new Promise(setImmediate);

test('교사·관리자만 있는 계정의 가림 참조가 기존 대화와 송수신·읽음의 같은 방을 사용한다',async t=>{
  const original=process.env.AUTH_SIGNING_KEY;
  process.env.AUTH_SIGNING_KEY='isolated-chat-member-scope-test-key';
  t.after(()=>{if(original===undefined)delete process.env.AUTH_SIGNING_KEY;else process.env.AUTH_SIGNING_KEY=original;});
  const teacher='00990-00000123',admin='00990 00000124',other='00990-00000125';
  const profile=(id,name)=>({member_id:id,nid:normId(id),name,dept:'청년회',position:'교관',region:'1지역',note:''});
  const pins=[teacher,admin,other].map(id=>({nid:normId(id),pin_hash:'synthetic-only',salt:'synthetic-salt',ver:'v1'}));
  const rawRoom=[teacher,admin].sort().join('__');
  const originalMessage={id:1,chat_id:rawRoom,from_id:teacher,from_nid:normId(teacher),to_id:normId(admin),to_nid:normId(admin),message:'가상 기존 대화',sent_at:'2026-11-01 14:01:00',is_read:false};
  const phone='01000000123';
  fake.reset({teachers:[profile(teacher,'가상 교사'),profile(other,'가상 다른 교사')],admins:[profile(admin,'가상 관리자')],
    teacher_profiles:[{member_id:teacher,nid:normId(teacher),phone}],member_pins:pins,chat_messages:[originalMessage]});
  const scoped=(caller,action,input)=>authenticateRequest(action,{...fixMemberIds(unmaskIn({...input})),_tk:tokenFor(caller,'m',{pinVersion:pinVersion(pins.find(pin=>pin.nid===normId(caller)))})});
  const request=async(caller,action,input={})=>{
    const {actor,body}=await scoped(caller,action,input);
    const output=await withActor(actor,()=>chat[action](body));
    return maskOut(output,actor.nid);
  };
  assert.equal((await scoped(admin,'getMessages',{})).actor.memberId,admin);
  assert.equal((await scoped(admin,'getMessages',{})).actor.teacher,null);
  const teacherRef=encId(teacher),adminRef=encId(admin);
  const roomRef=encId(rawRoom);
  for(const bad of ['00990-00000124','000',teacherRef.slice(0,-1)+'!','junk'+normId(teacher)]){
    await assert.rejects(request(admin,'getMessages',{toId:bad,paged:true}),{status:400});
  }
  await assert.rejects(request(other,'getMessages',{chatId:roomRef,paged:true}),{status:403});
  await assert.rejects(request(other,'markRead',{chatId:roomRef,throughId:1}),{status:403});
  await assert.rejects(request(admin,'getMessages',{memberId:teacher,toId:adminRef,paged:true}),{status:403});
  assert.equal((await request(admin,'getMessages',{chatId:roomRef})).rows[0].isMine,undefined);
  const history=(await request(admin,'getChatList')).rows[0];
  assert.equal(history.chatId,roomRef);
  assert.equal(history.otherId,teacherRef);

  let state;
  const calls=[];
  const controller=createPrivateChat({
    request:(action,body)=>{calls.push({action,body});return request(admin,action,body);},
    conversation:{toId:history.otherId},onChange:next=>{state=next;},schedule:()=>0,cancel(){},
  });
  t.after(()=>controller.dispose());
  fake.faults.add('chat_messages');
  controller.start();
  await tick();
  assert.equal(state.loaded,false);
  assert.match(state.error,/unavailable/);
  assert.equal(fake.rows.chat_messages[0].is_read,false);
  fake.faults.clear();
  await controller.refresh();
  assert.equal(state.error,'');
  assert.equal(state.rows[0].message,originalMessage.message);
  assert.equal(state.rows[0].fromId,teacherRef);
  assert.equal(state.rows[0].isMine,false);
  assert.equal(state.rows[0].isIncoming,true);
  assert.equal(fake.rows.chat_messages[0].is_read,true);
  assert.deepEqual(calls.find(call=>call.action==='markRead').body,{toId:teacherRef,throughId:1});

  const reply={toId:teacherRef,message:'가상 관리자 답장'};
  fake.faults.add('chat_messages');
  await assert.rejects(request(admin,'sendMessage',reply),/unavailable/);
  assert.equal(fake.rows.chat_messages.length,1);
  fake.faults.clear();
  assert.equal((await request(admin,'sendMessage',reply)).chatId,roomRef);
  assert.equal((await request(teacher,'sendMessage',{toId:adminRef,message:'가상 교사 답장'})).chatId,roomRef);
  assert.deepEqual(fake.rows.chat_messages.map(row=>row.chat_id),[rawRoom,rawRoom,rawRoom]);
  // The in-memory substitute does not populate the schema's default is_read=false.
  for(const row of fake.rows.chat_messages.slice(1))row.is_read=false;
  await controller.refresh();
  assert.deepEqual(state.rows.map(row=>[row.id,row.isMine,row.isIncoming]),[[1,false,true],[2,true,false],[3,false,true]]);
  assert.deepEqual(fake.rows.chat_messages.map(row=>row.is_read),[true,false,true]);
  const oldRoom=(await request(teacher,'getMessages',{chatId:roomRef,paged:true})).rows;
  const openedByPeer=(await request(teacher,'getMessages',{toId:adminRef,paged:true})).rows;
  assert.deepEqual(oldRoom,openedByPeer);
  assert.deepEqual(oldRoom.map(row=>[row.isMine,row.isIncoming]),[[true,false],[false,true],[true,false]]);
  assert.deepEqual(fake.rows.chat_messages[0],{...originalMessage,is_read:true});

  const past=(await request(teacher,'getChatList')).rows[0];
  assert.equal(past.chatId,roomRef);
  assert.equal(past.otherId,encId(normId(admin)));
  assert.notEqual(past.otherId,adminRef,'기존 대화의 발신 화면은 원래 수신자 표기를 복원한다');
  const exact={chatId:past.chatId,toId:past.otherId};
  const wrongRecipient={...exact,toId:encId(other),message:'가상 거절'};
  const outsider={chatId:roomRef,toId:adminRef,message:'가상 권한 없음'};
  const missingRoom={...exact,chatId:encId([teacher,normId(admin)].sort().join('__')),message:'가상 다른 방'};
  await assert.rejects(request(teacher,'sendMessage',wrongRecipient),{status:403});
  await assert.rejects(request(teacher,'shareContact',{...wrongRecipient,preview:true}),{status:403});
  await assert.rejects(request(teacher,'shareContact',{...wrongRecipient,expectedPhone:phone}),{status:403});
  await assert.rejects(request(other,'sendMessage',outsider),{status:403});
  await assert.rejects(request(teacher,'sendMessage',missingRoom),{status:404});
  assert.equal(fake.rows.chat_messages.length,3);

  assert.equal((await request(teacher,'sendMessage',{...exact,message:'가상 기록에서 답장'})).chatId,roomRef);
  assert.deepEqual(await request(teacher,'shareContact',{...exact,preview:true}),{phone});
  assert.match((await request(teacher,'shareContact',{...exact,expectedPhone:'01000000999'})).error,/변경/);
  assert.equal(fake.rows.chat_messages.length,4);
  assert.equal((await request(teacher,'shareContact',{...exact,expectedPhone:phone})).chatId,roomRef);
  assert.equal(fake.rows.chat_messages.length,5);
  assert.ok(fake.rows.chat_messages.every(row=>row.chat_id===rawRoom));
  const received=(await request(admin,'getMessages',{chatId:roomRef,paged:true,afterId:3})).rows;
  assert.deepEqual(received.map(row=>[row.id,row.isMine,row.isIncoming]),[[4,false,true],[5,false,true]]);
  assert.deepEqual(received.map(row=>row.message),['가상 기록에서 답장',`가* 교사 교사님이 연락처를 공유했습니다\n${phone}`]);
});
