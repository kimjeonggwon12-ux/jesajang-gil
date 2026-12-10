import assert from 'node:assert/strict';
import {test,mock} from 'node:test';

process.env.ATT_BOT_TOKEN='local-clergy-test';
const room={dept:'샘플',chat_id:'-990007/12'};
const png=Buffer.from('sample'), names='샘플 참석 명단';
let upload;
mock.module('../server/lib/images.js',{exports:{
  r2Configured:()=>upload!=='off',
  putImage:async()=>{if(upload==='failure')throw Error('시험 저장소 응답 없음');return 'https://test.invalid/card.png';},
}});
const {sendRoomCardText}=await import('../server/lib/report-room.js');
const accepted=()=>Response.json({ok:true,result:{message_id:123}});
const refused=()=>Response.json({ok:false,error_code:400,description:'Bad Request'},{status:400});

async function send(mode,replies){
  upload=mode;
  const calls=[];
  const request=mock.method(globalThis,'fetch',async (address,options)=>{
    const u=new URL(address);
    assert.equal(u.origin,'https://api.telegram.org');assert.ok(u.pathname.startsWith('/botlocal-clergy-test/'));
    const data=options.body instanceof FormData?Object.fromEntries(options.body):JSON.parse(options.body);
    assert.equal(data.chat_id,'-990007');assert.equal(Number(data.message_thread_id),12);
    calls.push(u.pathname.split('/').at(-1));
    if(!replies.length)throw Error('예정되지 않은 추가 전송');
    return replies.shift()();
  });
  try{
    let id,error;
    try{id=await sendRoomCardText(room,png,names);}catch(e){error=e;}
    return {id,error,calls};
  }finally{request.mock.restore();}
}
test('교역자 카드와 첫 명단은 지정된 주제에 한 통으로 전달한다',async()=>{
  const result=await send('on',[accepted]);assert.equal(result.id,123);assert.deepEqual(result.calls,['sendMessage']);
});
test('링크 준비 실패나 확정된 거절에는 사진과 명단을 순서대로 전달한다',async()=>{
  for(const mode of ['off','failure','rejected']){
    const result=await send(mode,mode==='rejected'?[refused,accepted,accepted]:[accepted,accepted]);
    assert.equal(result.id,123);assert.deepEqual(result.calls,mode==='rejected'?['sendMessage','sendPhoto','sendMessage']:['sendPhoto','sendMessage']);
  }
  const result=await send('off',[refused,accepted]);assert.equal(result.id,123);assert.deepEqual(result.calls,['sendPhoto','sendMessage']);
});
test('수신 결과를 모르는 경우 다른 형식으로 다시 보내지 않는다',async()=>{
  const uncertain=[()=>{throw Error('응답 유실');},()=>new Response('gateway',{status:502}),
    ()=>Response.json({ok:false,error_code:500},{status:500}),()=>Response.json({ok:true,result:{}})];
  for(const mode of ['on','off'])for(const failure of uncertain){
    const r=await send(mode,[failure,accepted,accepted]);
    assert.ok(r.error);assert.deepEqual(r.calls,[mode==='on'?'sendMessage':'sendPhoto']);
  }
});
