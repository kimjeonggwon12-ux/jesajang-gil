import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {calendarDate,dateObject,shiftDate,eventsOn,monthWeeks,upcomingEvents,eventRange,eventPrefix,intentKey,departmentCounts,canEditEvent,eventHost} from '../next-app/lib/calendar.ts';
import {calendarCsv} from '../shared/calendar-export.js';
const rows=Array.from({length:85},(_,i)=>({eventId:String(i),category:['공식','내일정','부서'][i%3],dept:['청','부','교','장','자','청년회'][i%6],region:i%2?'01지역':'',title:'가짜'+i,startDate:`2026-11-${String(i%28+1).padStart(2,'0')}`,endDate:'2026-12-01',repeatDays:i%4===0?[0,3]:[],repeatUntil:i%4===0?'2026-12-15':'',createdBy:'9900000000001'}));
test('반복·기간·부서 탭·같은 날짜 순서는 기존 HTML 계산과 같다',()=>{
  const html=readFileSync(new URL('../app.html',import.meta.url),'utf8'),a=html.indexOf('    const calDow ='),b=html.indexOf('    const CAL_CHIPS',a),context={calSt:{events:rows,view:''}};vm.createContext(context);vm.runInContext(html.slice(a,b)+'\nthis.on=calEventsOn;',context);
  for(const view of ['','청','부','교','자','장'])for(let day=0;day<70;day++){const date=shiftDate('2026-10-28',day);context.calSt.view=view;assert.deepEqual(eventsOn(rows,date,view),JSON.parse(JSON.stringify(context.on(date))));}
});
test('달력 35/42칸과 일요일 시작은 윤년·연말에도 날짜가 빠지지 않는다',()=>{
  for(let year=2024;year<=2030;year++)for(let month=0;month<12;month++){const weeks=monthWeeks(year,month),dates=weeks.flat();assert.ok([35,42].includes(dates.length));assert.equal(dateObject(dates[0]).getDay(),0);assert.equal(dateObject(dates.at(-1)).getDay(),6);for(let day=1;day<=new Date(year,month+1,0).getDate();day++)assert.ok(dates.includes(calendarDate(new Date(year,month,day))));for(let i=1;i<dates.length;i++)assert.equal(dates[i],shiftDate(dates[i-1],1));}
  assert.equal(monthWeeks(2026,1).length,5);
});
test('다가오는 일정은 120일 안 첫 회차만 보여 주며 반복 기간과 기기 참석 키를 보존한다',()=>{
  const first=upcomingEvents(rows,'2026-11-01','청',30);assert.equal(new Set(first.map(x=>x.event.eventId)).size,first.length);for(const {event,date}of first)assert.ok(eventsOn([event],date,'청').length);
  assert.equal(upcomingEvents([{...rows[0],startDate:'2027-11-01',endDate:'2027-11-01',repeatDays:[]}],'2026-11-01','').length,0);
  assert.equal(eventRange({...rows[0],repeatDays:[0,3],repeatUntil:'2026-12-01'}),'매주 일·수요일 (2026-11-01 ~ 2026-12-01)');assert.equal(intentKey(rows[0]),'calatt_0_2026-11-01');assert.equal(eventHost({...rows[0],hostDept:'',dept:'옛 주관부서'}),'옛 주관부서');assert.equal(eventHost({...rows[2],hostDept:'',dept:'청'}),'');assert.equal(eventPrefix({...rows[2],dept:'청',region:'01지역'},'청'),'1지역)');
});
test('부서 현황은 기존 원문 지역명을 보존하고 다른 부서의 같은 지역을 합치지 않는다',()=>{
  const events=[{...rows[2],dept:'청',region:'01지역'},{...rows[2],dept:'청',region:'1지역'},{...rows[2],dept:'부',region:'01지역'}],summary=departmentCounts(events);assert.equal(summary.count('청','01지역'),1);assert.equal(summary.count('부','01지역'),1);assert.equal(summary.count('청',''),2);assert.deepEqual(summary.depts,['부','청']);
  const data={official:false,deptManager:'청'};assert.equal(canEditEvent(events[0],data,'outsider'),true);assert.equal(canEditEvent(events[2],data,'outsider'),false);assert.equal(canEditEvent({...rows[0],category:'공식'},data,rows[0].createdBy),false);
});
test('일정 작성자 번호의 앞자리 0과 구분 표시를 맞추되 비어 있거나 잘못된 번호에는 편집권을 주지 않는다',()=>{
  const event={...rows[1],createdBy:' 00990-0000123 '};
  const data={official:false,deptManager:''};
  assert.equal(canEditEvent(event,data,'9900000123'),true);
  assert.equal(canEditEvent({...event,createdBy:'9900000123'},data,'00 990-0000123'),true);
  assert.equal(canEditEvent(event,data,'9900000124'),false);
  for(const invalid of ['', '  - ', '000', '00-0', 'r_9900000123', 'a9900000123']){
    assert.equal(canEditEvent({...event,createdBy:invalid},data,invalid),false);
    assert.equal(canEditEvent(event,data,invalid),false);
  }
  assert.equal(canEditEvent({...event,category:'공식'},data,'9900000123'),false);
  assert.equal(canEditEvent({...event,category:'공식'},{...data,official:true},'9900000124'),true);
  const department={...event,category:'부서',dept:'청년회'};
  assert.equal(canEditEvent(department,data,'9900000123'),true);
  assert.equal(canEditEvent(department,{...data,deptManager:'청'},'9900000124'),true);
  assert.equal(canEditEvent(department,{...data,deptManager:'all'},'9900000124'),true);
  assert.equal(canEditEvent(department,{...data,deptManager:'장'},'9900000124'),false);
});
test('HTML 달력은 일정 조회 실패를 알리고 다시 불러와도 월과 부서 필터를 보존한다',async()=>{
  const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
  assert.match(html,/<p id="calLoadError" data-pz-pg="board" role="alert" hidden>/);
  const start=html.indexOf('async function calLoadEvents');
  const end=html.indexOf('async function calLoadAll',start);
  const label={textContent:''},notice={hidden:true,querySelector:()=>label},retry={disabled:false};
  const events=[{eventId:'old'}],calSt={events,y:2026,m:10,view:'장'};
  const pending=[],read=({action,memberId},apply)=>{
    assert.equal(action,'getCalendarEvents');
    assert.equal(memberId,'9900000000001');
    return new Promise((resolve,reject)=>pending.push({resolve:(value)=>resolve(value),reject})).then(apply);
  };
  const nodes={calLoadError:notice,calLoadRetry:retry},renders=[];
  const context=vm.createContext({
    calSt,window:{},MEMBER_ID:'9900000000001',apiSWR:read,document:{getElementById:id=>nodes[id]},
    calRenderViews(){},calDrawCalendar(){renders.push([calSt.y,calSt.m,calSt.view]);},calRenderUpcoming(){},pzRenderEvents(){},
  });
  vm.runInContext(html.slice(start,end),context);
  const failed=context.calLoadEvents();
  pending.shift().resolve({ok:false,error:'격리 검증용 요청 실패'});
  await failed;
  assert.equal(notice.hidden,false);
  assert.equal(label.textContent,'격리 검증용 요청 실패');
  assert.equal(calSt.events,events);
  const disconnected=retry.onclick();
  assert.equal(retry.disabled,true);
  pending.shift().reject(new Error('서버 연결 오류'));
  await disconnected;
  assert.equal(label.textContent,'서버 연결 오류');
  assert.equal(retry.disabled,false);
  const recovered=retry.onclick();
  const nextEvents=[{eventId:'fresh'}];
  pending.shift().resolve({rows:nextEvents,weeks:[],deptManager:'장'});
  await recovered;
  assert.equal(notice.hidden,true);
  assert.equal(calSt.events,nextEvents);
  assert.equal(calSt.deptManager,'장');
  assert.deepEqual(renders,Array(3).fill([2026,10,'장']));
});
test('Next 달력은 같은 세션의 마지막 읽기 결과만 실패·재시도 중 보존한다',async()=>{
  const source=readFileSync(new URL('../next-app/components/calendar/Calendar.tsx',import.meta.url),'utf8');
  const start=source.indexOf('function useCalendarEvents()'),end=source.indexOf('export default function Calendar',start);
  const requestQueue=[],state=[];
  let token='first-session',slot=0,previousDeps,cleanup;
  const query=action=>{
    assert.equal(action,'getCalendarEvents');
    return new Promise((resolve,reject)=>requestQueue.push({resolve,reject}));
  };
  const context=vm.createContext({
    Error,useMember:()=>({session:{token},query}),
    useState(initial){
      const index=slot++;
      if(!(index in state))state[index]=initial;
      return [state[index],next=>{state[index]=typeof next==='function'?next(state[index]):next;}];
    },
    useEffect(effect,deps){
      if(previousDeps?.every((value,index)=>value===deps[index]))return;
      cleanup?.();previousDeps=deps;cleanup=effect();
    },
    useCallback:fn=>fn,
  });
  vm.runInContext(stripTypeScriptTypes(source.slice(start,end)),context);
  const render=()=>{slot=0;return context.useCalendarEvents();};
  const flush=async()=>{await Promise.resolve();await Promise.resolve();};
  const firstData={rows:[{eventId:'first-event'}]};
  assert.equal(render().loading,true);
  requestQueue.shift().resolve(firstData);await flush();
  assert.equal(render().data,firstData);
  render().reload();
  assert.equal(render().data,firstData);
  requestQueue.shift().reject(new Error('다시 시도해야 하는 오류'));await flush();
  assert.equal(render().data,firstData);
  assert.equal(render().error,'다시 시도해야 하는 오류');
  render().reload();render();
  const late=requestQueue.shift();
  token='new-session';
  const changed=render();
  assert.equal(changed.data,null);assert.equal(changed.error,'');
  late.resolve(firstData);await flush();
  assert.equal(render().data,null);
  const secondData={rows:[{eventId:'second-event'}]};
  requestQueue.shift().resolve(secondData);await flush();
  assert.equal(render().data,secondData);assert.equal(render().error,'');
});
test('참석자 CSV는 기존 8열/BOM과 모든 행을 보존하고 셀 수식을 문자열로 만든다',()=>{
  const result=calendarCsv([{applicantName:'이름',applicantDept:'청',applicantRole:'교',guestName:'쉼표,따옴표"',guestDept:'부',guestAge:'30',guestStage:'친분',eventTitle:'행사'},{guestName:' =HYPERLINK("bad")',guestAge:'\t=1'}]);assert.equal(result.charCodeAt(0),0xfeff);assert.equal(result.split('\n')[0].split(',').length,8);assert.ok(result.includes('"쉼표,따옴표"""'));assert.ok(result.includes('"\' =HYPERLINK'));assert.ok(result.includes('"\'\t=1"'));assert.equal(calendarCsv(Array(1005).fill({guestName:'가짜'})).split('\n').length,1006);
});

test('HTML 행사 관리 삭제 취소와 오류는 편집 폼을 닫지 않는다',async()=>{
  const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
  const start=html.indexOf('function calAdmBindEventForm('),end=html.indexOf('// ---------------- 스탭·참석자 집계',start);
  const nodes={efCancel:{},efSave:{},efDelete:{disabled:false},evFormHost:{innerHTML:'편집하던 내용'}};
  let confirms=false,response={error:'행사 삭제 실패'},loaded=0,rendered=0;
  const calls=[],notices=[];
  const context=vm.createContext({
    document:{getElementById:id=>nodes[id]},confirm:()=>confirms,alert:msg=>notices.push(msg),
    async callApi(body){calls.push([body.action,body.eventId]);return response;},
    async calAdmLoadEvents(){loaded++;},calAdmRender(){rendered++;},
  });
  vm.runInContext(html.slice(start,end),context);
  context.calAdmBindEventForm({eventId:'isolated-event'});
  await nodes.efDelete.onclick();
  assert.deepEqual(calls,[]);
  assert.equal(nodes.evFormHost.innerHTML,'편집하던 내용');
  confirms=true;
  await nodes.efDelete.onclick();
  assert.deepEqual(notices,['행사 삭제 실패']);
  assert.equal(nodes.evFormHost.innerHTML,'편집하던 내용');
  assert.equal(nodes.efDelete.disabled,false);
  assert.equal(loaded,0);
  response={ok:true};
  await nodes.efDelete.onclick();
  assert.deepEqual(calls,[['deleteCalendarEvent','isolated-event'],['deleteCalendarEvent','isolated-event']]);
  assert.equal(nodes.evFormHost.innerHTML,'');
  assert.equal(loaded,1);
  assert.equal(rendered,1);
});

test('HTML 관리자 광고는 JSON 오류에서 초안을 유지하고 성공 때만 기존 목록을 다시 읽는다',async()=>{
  const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
  const start=html.indexOf('function calAdmBindAds()'),end=html.indexOf('// ═',start);
  const nodes={adSave:{},adTitle:{value:' 가상 제목 '},adBody:{value:' 가상 내용 '},adEnd:{value:'2026-12-21'}};
  const date={dataset:{adEnd:'isolated-ad'},value:'2026-12-22'};
  const retry={dataset:{adRetry:'isolated-ad'},hidden:true};
  const erase={dataset:{delAd:'isolated-ad'}};
  const elements={
    '[data-ad-end]':[date],'[data-ad-retry]':[retry],'[data-del-ad]':[erase],
    '[data-ad-end], [data-ad-retry], [data-del-ad]':[date,retry,erase],
  };
  let response={error:'광고 쓰기 실패'},confirms=false,loaded=0,rendered=0;
  const calls=[],alerts=[],calAdmAdEndDrafts=new Map();
  const context=vm.createContext({
    document:{getElementById:id=>nodes[id],querySelectorAll:selector=>elements[selector]},
    confirm:()=>confirms,alert:message=>alerts.push(message),
    async callApi(payload){calls.push(payload);return response;},
    async calAdmLoadAds(verify){assert.equal(verify,true);loaded++;},
    calAdmRender(){rendered++;},calAdmTab:'ads',calAdmAdEndDrafts,
    calAdmAds:[{adId:'isolated-ad',title:'기존 가상 광고',body:'내용',sort:1}],
  });
  vm.runInContext(html.slice(start,end),context);
  context.calAdmBindAds();
  await nodes.adSave.onclick();
  assert.equal(nodes.adTitle.value,' 가상 제목 ');
  assert.equal(nodes.adBody.value,' 가상 내용 ');
  assert.equal(nodes.adEnd.value,'2026-12-21');
  assert.equal(nodes.adSave.disabled,false);
  await date.onchange();
  assert.equal(date.value,'2026-12-22');
  assert.equal(retry.hidden,false);
  assert.equal(calAdmAdEndDrafts.get('isolated-ad'),'2026-12-22');
  await erase.onclick();
  assert.equal(calls.length,2);
  confirms=true;await erase.onclick();
  assert.equal(calls.length,3);
  assert.equal(loaded,0);
  assert.equal(rendered,0);
  assert.deepEqual(alerts,Array(3).fill('광고 쓰기 실패'));
  response={ok:true};
  await retry.onclick();
  assert.equal(calls.at(-1).ad.endDate,'2026-12-22');
  assert.equal(retry.hidden,true);
  assert.equal(calAdmAdEndDrafts.has('isolated-ad'),false);
  await nodes.adSave.onclick();
  assert.equal(nodes.adTitle.value,'');
  await erase.onclick();
  assert.equal(calls.at(-1).adId,'isolated-ad');
  assert.equal(loaded,3);
  assert.equal(rendered,3);
});

test('행사 집계는 선택을 바꾼 직후 이전 명단을 숨기고 늦은 응답을 무시한다',async()=>{
  const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
  const from=html.indexOf('let calAdmReportRequest='),end=html.indexOf('function calAdmCountRow',from);
  assert.ok(from>=0 && end>from);
  const responses=new Map();
  const context=vm.createContext({
    calAdmReportEventId:'first',calAdmReport:{total:4},calAdmTab:'report',calAdmRender(){},
    callApi:({eventId})=>new Promise((resolve,reject)=>responses.set(eventId,{resolve,reject})),
  });
  vm.runInContext(html.slice(from,end),context);
  const first=context.calAdmLoadReport();
  assert.equal(context.calAdmReport,null);
  context.calAdmReportEventId='second';
  const second=context.calAdmLoadReport();
  responses.get('second').resolve({total:1});await second;
  responses.get('first').resolve({total:4});await first;
  assert.equal(context.calAdmReport.total,1);
  const failed=context.calAdmLoadReport();
  responses.get('second').reject(Error('조회 실패'));await failed;
  assert.equal(context.calAdmReport.error,'조회 실패');
  const retry=context.calAdmLoadReport();responses.get('second').resolve({total:0});await retry;
  assert.equal(context.calAdmReport.total,0);
});

test('공개 공지는 최신 문답 두 건과 총수만 묶어 받고, 질문 조회 실패 후에도 공지를 읽을 수 있다',async t=>{
  const fake=await import('./helpers/fake-db.mjs');
  t.mock.module(new URL('../server/lib/db.js',import.meta.url).href,{exports:{
    db:fake.db,run:fake.run,selectAll:fake.selectAll,isDuplicate:fake.isDuplicate,
  }});
  const {default:calendar}=await import('../server/actions/calendar.js');
  const ads=Array.from({length:51},(_,i)=>({id:i+1,ad_id:'demo'+i,title:'가상 공지',sort_no:i,body:'본문',end_date:'2099-12-31'}));
  const questions=['둘째','셋째','첫째','제외'].map((body,i)=>({id:i+1,ad_id:'demo50',body,
    author_name:'시험 작성자',author_id:'가상 내부 번호',answer:'가상 답변',answerer_name:'시험 담당',
    created_at:i===2?'2020-01-01T10:00:00':'2020-01-02T10:00:00',status:i===3?'삭제':'게시'}));
  fake.reset({calendar_ads:[...ads,{id:53,ad_id:'expired',title:'지난 공지',end_date:'2000-01-01'}],ad_questions:questions});
  const before=await calendar.getCalendarAds({});
  assert.equal(before.rows.length,51);
  assert.ok(before.rows.every(ad=>!('preview' in ad)));
  assert.equal(fake.calls.filter(call=>call.table==='ad_questions').length,0);
  const board=await calendar.getCalendarAds({questionPreviews:true});
  assert.deepEqual(board.rows[0].preview,{total:0,recent:[]});
  const preview=board.rows.at(-1).preview;
  assert.equal(preview.total,3);
  assert.deepEqual(preview.recent.map(q=>q.text),['둘째','셋째']);
  assert.deepEqual(Object.keys(preview.recent[0]).sort(),['answer','answererName','authorName','text']);
  assert.equal(fake.calls.filter(call=>call.table==='ad_questions').length,2);
  fake.faults.add('ad_questions');
  const failure=await calendar.getCalendarAds({questionPreviews:true});
  assert.ok(failure.previewError);
  assert.deepEqual(failure.rows,before.rows);
});
