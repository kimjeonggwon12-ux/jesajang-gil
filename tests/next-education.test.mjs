import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as p from '../next-app/lib/education.ts';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8'),start=html.indexOf('const cohortAdm ='),part=(a,b)=>{const i=html.indexOf(a,start);return html.slice(i,html.indexOf(b,i));},plain=x=>JSON.parse(JSON.stringify(x));
const today='2026-11-12',ctx=vm.createContext({st:{cur:{today}},todayStr:()=>today,addDays:p.addDays,mondayOf:p.mondayOf});
vm.runInContext(part('function parseBulk(text)','async function saveMembers()')+part('function periodDates(c)','/** 날짜 하나하나')+part('function weeksOf(c, items)','function timetableTab')+part('function phaseOf(c)','function phaseTag(c)'),ctx);
test('교육생 붙여넣기는 기존 쉼표·탭·번호 위치·빈 교회 규칙과 같다',()=>{for(const text of ['가짜교회, 이름, 0990000000001\n이름2\t9900000000005','9900000000001,이름\n\n잘못된 줄','교회\t9900000000001\t이름','교회 12345, 이름, 09900-0000001'])assert.deepEqual(p.parseStudents(text),plain(ctx.parseBulk(text)));});
test('교육 단계·기간 120일·주차는 기존 계산과 날짜 경계를 보존한다',()=>{for(const c of [{}, {startDate:'2026-11-13',endDate:'2026-11-30'}, {startDate:today,endDate:today}, {status:'종료',startDate:today}, {startDate:'2026-01-01',endDate:'2026-12-31'}]){assert.equal(p.phaseOf(c,today),ctx.phaseOf(c));assert.deepEqual(p.periodDates(c,today),plain(ctx.periodDates(c)));assert.deepEqual(p.courseWeeks(c,[{date:'2027-01-03'}],today),plain(ctx.weeksOf(c,[{date:'2027-01-03'}])));}assert.equal(p.periodDates({startDate:'2026-01-01',endDate:'2026-12-31'},today).length,120);});
test('시간표는 기본 평일·범위 밖 일정·종일·메모·겹친 교시를 보존한다',()=>{const item=(date,start,end,title,kind='교육')=>({date,start,end,title,kind,itemId:title,sub:''});const items=[item('2026-11-09','09:00','11:00','긴 수업'),item('2026-11-10','10:00','11:00','다른 수업'),item('2026-11-09','10:00','11:00','겹침'),item('2026-11-14','','','주말수업'),item('2026-11-15','','','메모','주간메모')],g=p.timetable({startDate:'2026-11-09',endDate:'2026-11-13',days:''},items,'2026-11-09');assert.deepEqual(g.days,['2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13','2026-11-14']);assert.equal(g.rows[0].cells[0].span,2);assert.equal(g.rows[1].cells[0],null);assert.equal(g.allDay[0].title,'주말수업');assert.equal(g.memos[0].title,'메모');assert.equal(items.length,5);});
test('출석 열은 교육이 있던 오늘까지의 날만 표시하고 합계는 별도로 보존한다',()=>{const sheet={dates:['2026-11-10','2026-11-11',today,'2026-11-13'],classDates:['2026-11-10',today,'2026-11-13']};assert.deepEqual(p.attendanceColumns(sheet,today),[{date:'2026-11-10',index:0},{date:today,index:2}]);assert.deepEqual([null,'','출석','10분 지각','15:00부터 결석'].map(p.attendanceMark),['','×','○','10분 지각','15:00부터 결석']);});
test('검색된 일부 명단을 이동해도 나머지 교육생 순서와 원본은 유지한다',()=>{const members=[{memberId:'a'},{memberId:'b'},{memberId:'c'},{memberId:'d'}];assert.deepEqual(p.reorderStudents(members,2,-1),['a','c','b','d']);assert.deepEqual(p.reorderStudents(members,0,-1),['a','b','c','d']);assert.deepEqual(members.map(m=>m.memberId),['a','b','c','d']);});

test('동명 과정의 교육생 추가는 화면에서 고른 과정에만 저장한다',async()=>{
  const courses=[
    {cohortId:'other',title:'같은 교육',status:'진행'},
    {cohortId:'selected',title:'같은 교육',status:'진행'},
  ];
  const calls=[];
  let sheet='';
  let selectedId;
  const env=vm.createContext({
    st:{cur:{cohort:courses[1]},list:courses},H:s=>s,esc:s=>s,AREA:'',
    openSheet:html=>{sheet=html;},closeSheet:()=>{},detail:()=>{},toast:()=>{},
    val:key=>({chTitle:'같은 교육',chName:'가상 교육생',chId:'99001125001'}[key]||''),
    document:{getElementById:id=>id==='chTitle'?{dataset:{cohortId:selectedId}}:{}},
    call:async payload=>{calls.push(payload);return {added:1,skipped:[]};},
  });
  vm.runInContext(part('async function addMembers(cohortId)','// ── 과정 화면:'),env);
  await env.addMembers('selected');
  selectedId=sheet.match(/id="chTitle"[^>]*data-cohort-id="([^"]+)"/)?.[1];
  assert.equal(selectedId,'selected');
  await env.saveMembers();
  assert.deepEqual(calls.map(call=>[call.action,call.cohortId]),[['cohortAddMembers','selected']]);
});

test('새 과정의 담당자 목록이 준비될 때까지 이전 입력을 숨기고 뒤늦은 응답을 버린다',async()=>{
  const pending=new Map();
  const picker={value:''};
  let body;
  const env=vm.createContext({
    esc:value=>String(value),toast:()=>{},
    document:{getElementById:id=>id==='edScope'?picker:body},
    openSheet:()=>{body={isConnected:true,textContent:'',innerHTML:''};},
    callApi:async ({action,scopeId})=>{
      if(action==='cohortList')return {cohorts:['첫째','둘째','셋째'].map(title=>({cohortId:title,title}))};
      if(action==='getAttendAdmin')return {series:[],meetings:[]};
      assert.equal(action,'educationDelegations');
      if(scopeId==='첫째')return {tasks:{schedule:'첫째 일정'},items:[]};
      return new Promise(resolve=>pending.set(scopeId,resolve));
    },
  });
  const start=html.indexOf('const educationStaff =');
  vm.runInContext(html.slice(start,html.indexOf('window.educationStaff =',start))+';globalThis.staff=educationStaff;',env);
  await env.staff.open('cohort','첫째');
  assert.match(body.innerHTML,/첫째 일정/);
  const second=env.staff.select(1);
  assert.match(body.textContent,/불러오는 중/);
  const third=env.staff.select(2);
  pending.get('셋째')({tasks:{schedule:'셋째 일정'},items:[]});
  await third;
  assert.match(body.innerHTML,/셋째 일정/);
  pending.get('둘째')({tasks:{schedule:'둘째 일정'},items:[]});
  await second;
  assert.match(body.innerHTML,/셋째 일정/);
  assert.doesNotMatch(body.innerHTML,/둘째 일정/);
});
