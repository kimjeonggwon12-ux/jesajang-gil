import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {deliverCoachSummary,journalCoachDraft,planCoachDraft} from '../next-app/lib/coach-conversation.ts';
import {maskName} from '../next-app/lib/status-extra.ts';
const source=readFileSync(new URL('../app.html',import.meta.url),'utf8');
test('일지 교관 요청 문구는 원본의 가린 이름·단계·오늘/다음 활동과 생략 조건을 보존한다',()=>{
 const code=source.slice(source.indexOf('function requestCoachForJournal(idx)'),source.indexOf('async function openCoachPickModal'));
 for(const name of ['가짜대상','김','두글',''])for(const row of [{stage:'복음방',todayWork:'함께 읽음\n질문함',nextWork:'다음 만남',note:'포함하지 않는 비고'},{stage:'',todayWork:'',nextWork:''},{stage:'상담1',todayWork:'',nextWork:' / <글자> '}]){
  let text;const context={home:{detailJournal:{target:{targetName:name},journal:[row]}},maskName,openCoachPickModal:value=>{text=value;}};
  vm.runInNewContext(code,context);context.requestCoachForJournal(0);assert.equal(journalCoachDraft(name,row),text);assert.ok(!text.includes(row.note||'포함하지 않는 비고'));
 }
});
test('센터 계획 상의 문구는 원본의 월 표시·기본 단계·빈 목표를 보존한다',()=>{
 const code=source.slice(source.indexOf('window.glToCoach ='),source.indexOf('// 대상자 상세 → 개강 인도',source.indexOf('window.glToCoach =')));
 for(const goalCohort of ['2027-01','2026-12',''])for(const stage of ['센터수강','복음방','']){
  let text;const target={targetName:'가짜대상',goalCohort,stage};const context={window:{},glTarget:()=>target,glLabel:g=>g?`${Number(g.slice(5))}월 개강`:'',maskName,openCoachPickModal:v=>{text=v;}};
  vm.runInNewContext(code,context);context.window.glToCoach('T');assert.equal(planCoachDraft(target),text);
 }
});

test('A 교관 선택창을 열 때마다 현재 목록을 읽고 닫힌 창의 이전 응답을 버린다',async()=>{
 const start=source.indexOf('let coachPickRows');
 const end=source.indexOf('function targetDetailViewHtml()',start);
 assert.ok(start>=0&&end>start);
 const dialog={open:false,showModal(){this.open=true;},close(){this.open=false;}},info={},list={};
 const elements={coachPickModal:dialog,coachPickInfo:info,coachPickList:list};
 const requests=[],chats=[];
 const context={document:{getElementById:id=>elements[id]},memberId:'가상 교사',esc:String,
  callApi:(payload,options)=>new Promise(resolve=>requests.push({payload,options,resolve})),
  requestChatWith:(...args)=>chats.push(args)};
 vm.runInNewContext(source.slice(start,end),context);
 const revoked={coachId:'r_old',name:'회수 대상 교관',dept:'청년회'};
 const first=context.openCoachPickModal('첫 요약');
 requests[0].resolve({rows:[revoked]});
 await first;
 assert.match(list.innerHTML,/회수 대상 교관/);
 context.closeCoachPickModal();

 const previous=context.openCoachPickModal('닫을 창');
 context.closeCoachPickModal();
 const current=context.openCoachPickModal('회수 뒤 다시 열기');
 assert.doesNotMatch(list.innerHTML,/회수 대상 교관/);
 requests[2].resolve({rows:[]});
 await current;
 requests[1].resolve({rows:[revoked]});
 await previous;
 assert.match(list.innerHTML,/등록된 교관이 없습니다/);
 assert.doesNotMatch(list.innerHTML,/회수 대상 교관/);
 context.pickCoach(0);
 assert.equal(chats.length,0);

 context.closeCoachPickModal();
 const failed=context.openCoachPickModal('조회 오류');
 requests[3].resolve({error:'가상 교관 조회 오류'});
 await failed;
 assert.match(list.innerHTML,/가상 교관 조회 오류/);
 assert.doesNotMatch(list.innerHTML,/회수 대상 교관/);

 context.closeCoachPickModal();
 const retried=context.openCoachPickModal('재조회한 요약');
 requests[4].resolve({rows:[{...revoked,coachId:'r_current',name:'현재 교관'}]});
 await retried;
 context.pickCoach(0);
 assert.deepEqual(chats,[['r_current','현재 교관','재조회한 요약']]);
 assert.equal(dialog.open,false);
 assert.equal(requests.length,5);
 assert.ok(requests.every(({payload,options})=>payload.action==='getCoachList'&&options.fresh===true));
});

test('교관 요청 목록은 늦은 응답을 무시하고 최신 조회 실패와 재시도를 구분한다',async()=>{
 const start=source.indexOf('async function aiLoadMyCoachRequests()');
 const end=source.indexOf('function aiChatTime(',start);
 assert.ok(start>=0&&end>start);
 const requests=[];
 const askCoach={myRequests:[],readVersion:0};
 const context={aiState:{memberId:'교사1',askCoach},aiRender(){},callApi:()=>new Promise(resolve=>requests.push(resolve))};
 vm.runInNewContext(source.slice(start,end),context);
 const first=context.aiLoadMyCoachRequests();
 const second=context.aiLoadMyCoachRequests();
 requests[1]({rows:[{handlerAnswer:'새 답변'}]});
 await second;
 requests[0]({error:'이전 조회 오류'});
 await first;
 assert.equal(askCoach.myRequests[0].handlerAnswer,'새 답변');
 assert.equal(askCoach.loadError,'');
 const failed=context.aiLoadMyCoachRequests();
 requests[2]({error:'목록 조회 실패'});
 await failed;
 assert.equal(askCoach.loadError,'목록 조회 실패');
 assert.equal(askCoach.myRequests.length,0);
 const retry=context.aiLoadMyCoachRequests();
 requests[3]({rows:[]});
 await retry;
 assert.equal(askCoach.loadError,'');
 assert.equal(askCoach.myRequestsLoaded,true);
});

test('같은 교관과 요약은 동시 선택과 탭 새로고침 뒤에도 한 번만 전송한다',async()=>{
 const marks=new Map(),storage={getItem:key=>marks.get(key),setItem:(key,value)=>marks.set(key,value)};
 let writes=0;
 const send=async()=>{writes++;};
 const input=['가상 교사','첫 교관','가상 전달 본문'];
 assert.deepEqual(await Promise.all([deliverCoachSummary(...input,send,storage),deliverCoachSummary(...input,send,storage)]),['sent','sent']);
 const reloaded=await import('../next-app/lib/coach-conversation.ts?deliverySuccessReload');
 assert.equal(await reloaded.deliverCoachSummary(...input,send,storage),'sent');
 assert.equal(writes,1);
 assert.match([...marks.keys()][0],/^ts-coach-summary:[a-f0-9]{64}$/);
 assert.deepEqual([...marks.values()],['sent']);
 assert.equal(await deliverCoachSummary(input[0],'다른 교관',input[2],send,storage),'sent');
 assert.equal(writes,2);
});

test('서버 저장 뒤 응답을 잃으면 이전 전송을 다시 시도하지 않는다',async()=>{
 const marks=new Map(),storage={getItem:key=>marks.get(key),setItem:(key,value)=>marks.set(key,value)};
 let writes=0;
 const send=async()=>{writes++;throw new Error('연결 끊김');};
 const input=['가상 교사','첫 교관','응답 유실 검증용 요약'];
 assert.equal(await deliverCoachSummary(...input,send,storage),'unknown');
 const reloaded=await import('../next-app/lib/coach-conversation.ts?deliveryUnknownReload');
 assert.equal(await reloaded.deliverCoachSummary(...input,send,storage),'unknown');
 assert.equal(writes,1);
 assert.deepEqual([...marks.values()],['unknown']);
});
