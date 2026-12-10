import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import * as p from '../next-app/lib/attendance.ts';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8'),part=(a,b)=>{const start=html.indexOf(a);assert.ok(start>=0,a);const end=html.indexOf(b,start);assert.ok(end>start,b);return html.slice(start,end);};
const old=vm.createContext({});vm.runInContext(part('const attWhen =','const attAnsText =')+part('const ATT_ORG_HAS_DISTRICT =','const attOrgTag =')+part('function attLateOf(', '// 나의 교실 [출석]')+'\nthis.when=attWhen;this.districts=attDistricts;',old);
const meeting={meetingId:'MT1',title:'가짜',date:'2026-11-12',start:'09:00',end:'21:00',start2:'19:00',place:'',openBefore:30,slots:[],org:'청년',district:1,questions:[]};
const record={recordId:'A',meetingId:'MT1',memberId:'9900000000001',name:'가짜',dept:'청년회',position:'교사',answers:{},at:'2026-11-12 09:00:00',method:'QR',pickOrg:'청년',pickDistrict:1,dept24:'',late:''};
test('출석 지각·여러 타임·저녁 시작과 부서 지역 표시는 이전 HTML 계산과 같다',()=>{
 for(const org of ['교역자','자문','장년','부녀','청년','기타','']){assert.deepEqual(p.attendanceDistricts(org),Array.from(old.districts(org)));for(const district of [null,'',1,'03','유아모','기타'])assert.equal(p.attendanceLabel({org,district}),old.attMeetLabel({org,district}));}
 for(const slots of [[],[{start:'09:00',end:'10:30'},{start:'19:00',end:'21:00'}]]){const m={...meeting,slots};assert.equal(p.attendanceWhen(m),old.when(m));for(const at of ['2026-11-11 09:01:00','2026-11-12 08:59:59','2026-11-12 09:00:01','2026-11-12 09:01:59','2026-11-12 18:29:00','2026-11-12 18:30:00','2026-11-12 19:03:00'])for(const late of ['',null,'정상','이전 5분 지각'])assert.equal(p.attendanceLate(m,{...record,at,late}),old.attLateOf(m,{...record,at,late}));}
});
test('개인 집계는 참석한 모임 전체이며 답변·지각·목록 순서를 보존한다',()=>{const data={meetings:[meeting,{...meeting,meetingId:'MT2'},{...meeting,meetingId:'MT3'}],records:[record,{...record,meetingId:'MT2',late:'3분 지각'},{...record,meetingId:'deleted'}]};const rows=p.attendanceRows(data);assert.equal(rows.length,2);assert.equal(rows.filter(r=>r.late).length,1);assert.deepEqual(rows.map(r=>r.meeting.meetingId),['MT1','MT2']);assert.equal(p.attendanceAnswer(['경청','질문']),'경청, 질문');assert.equal(p.attendanceAnswer(undefined),'');assert.equal(p.attendancePick(record),'청년회 1지역');});
test('새 링크·이전 QR에서 모임 ID만 읽고 외부 주소나 실행 문자열로 이동하지 않는다',()=>{for(const id of ['MT140001','RS140001','CH140001'])for(const text of [id,'https://example.invalid/app.html#attend='+id,'/attend?meeting='+id+'&method=scan','/?x=1&attend='+id]){assert.equal(p.attendanceId(text),id);assert.match(p.attendancePath(p.attendanceId(text)),/^\/attend\?meeting=/);}for(const text of ['javascript:alert(1)','https://evil.invalid','MT','A140001','/attend?meeting=MT1<script>','/?attend=MT1%22bad','MT'+ '1'.repeat(40)])assert.equal(p.attendanceId(text),'');assert.equal(p.attendanceMemberId('201130-00010'),'0020113000010');});
test('필수 설문은 공백·빈 선택을 거절하며 선택 값과 순서를 보존한다',()=>{const qs=[{id:'a',label:'선택',type:'multi',required:true,options:['A','B']},{id:'b',label:'글',type:'text',required:true,options:[]}];assert.equal(p.missingAttendanceAnswer(qs,{a:[],b:'확인'}).id,'a');assert.equal(p.missingAttendanceAnswer(qs,{a:['B','A'],b:'  '}).id,'b');assert.equal(p.missingAttendanceAnswer(qs,{a:['B','A'],b:'확인'}),undefined);});

test('앱 버튼 출석은 공무 화면에서 같은 번호·응답을 처리하고 명시 재시도 때까지 입력을 보존한다',async()=>{
 const component=readFileSync(new URL('../next-app/components/attendance/SelfCheckMeetings.tsx',import.meta.url),'utf8');
 const start=component.indexOf('async function submit(meeting:Meeting)');
 const handler=stripTypeScriptTypes(component.slice(start,component.indexOf('\n return {meetings:',start)));
 const current={...meeting,open:true,needCode:true,doneAt:'',ended:false};
 const person={memberId:record.memberId,name:record.name};
 const calls=[],notes=[],pending=[],codes={},locked={current:false};
 let reloads=0,answer=()=>({ok:true});
 const submit=vm.runInNewContext(`${handler}\nsubmit`,{
  Error,TypeError,SyntaxError,codes,locked,session:{account:person},
  request:async(action,body)=>{calls.push({action,...JSON.parse(JSON.stringify(body))});return answer();},
  setCodes:apply=>Object.assign(codes,apply(codes)),setNotice:note=>notes.push([note.message,!!note.error]),
  setPending:value=>pending.push(value),reload:()=>reloads++,
 });
 const aNotes=[],aCalls=[];
 const original=vm.runInNewContext(part('window.scSubmit = async function','function excusedSelfPageHtml')+';window.scSubmit',{
  window:{},App:person,memberId:person.memberId,scState:{busy:'',list:[current],codes},
  renderHome:()=>{},scLoad:()=>{},toast:(message,error)=>aNotes.push([message,!!error]),
  callApi:async(body)=>{aCalls.push(JSON.parse(JSON.stringify(body)));return {ok:true};},
 });
 await submit(current);await original(current.meetingId);
 assert.deepEqual(notes,aNotes);
 assert.equal(calls.length,0);assert.equal(aCalls.length,0);assert.equal(reloads,0);
 codes.MT1='00-247';
 answer=()=>{throw Error('출석 번호가 맞지 않아요. 사회자가 알려 준 번호를 넣어 주세요.');};
 await submit(current);
 assert.match(notes.at(-1)[0],/출석 번호가 맞지 않아요/);assert.equal(codes.MT1,'00-247');assert.equal(reloads,1);
 answer=()=>{throw Error('"오늘 설문" 항목에 답해 주세요.');};
 await submit(current);
 assert.deepEqual(notes.at(-1),['"오늘 설문" 항목에 답해 주세요.',true]);assert.equal(codes.MT1,'00-247');
 answer=()=>{throw TypeError('fetch failed');};
 await submit(current);
 assert.deepEqual(notes.at(-1),['출석하지 못했어요',true]);assert.equal(reloads,3);
 let finish;answer=()=>new Promise(resolve=>{finish=resolve;});
 const active=submit(current);await submit({...current,meetingId:'MT2'});
 assert.equal(calls.length,4);assert.equal(pending.at(-1),'MT1');
 finish({ok:true});await active;
 // A의 요청 본문과 비교하기 위해 같은 번호로 마지막 쓰기를 확인한다.
 codes.MT1='00-247';await original(current.meetingId);
 assert.deepEqual(calls.at(-1),aCalls.at(-1));
 assert.deepEqual(notes.at(-1),aNotes.at(-1));assert.equal(codes.MT1,'');assert.equal(pending.at(-1),'');assert.equal(reloads,4);
 answer=()=>({ok:true,already:true});
 await submit({...current,meetingId:'MT2',needCode:false});
 assert.equal(calls.at(-1).code,'');assert.deepEqual(notes.at(-1),['이미 출석했어요',false]);assert.equal(reloads,5);
 assert.doesNotMatch(component,/href=[^\n]*method=self/);
 assert.match(component,/meeting\.doneAt\.slice\(11,16\)/);
 assert.match(component,/inputMode="numeric" maxLength=\{6\} autoComplete="off"/);
});

test('A 앱 버튼 출석은 조회가 같거나 실패해도 처리 표시를 풀고 같은 모임에서 다시 누를 수 있다',async()=>{
 const first={...meeting,open:true,needCode:true,doneAt:'',ended:false};
 const second={...first,meetingId:'MT2',needCode:false};
 const listed=[first,second];
 const scenes=[],notes=[],requests=[];
 let finishRead;
 let submitResult=()=>({error:'출석 번호가 맞지 않아요.'});
 const page=vm.createContext({window:{},App:{name:record.name},memberId:record.memberId,
  esc:String,renderHome:()=>scenes.push(page.scCardsHtml()),toast:(message,error)=>notes.push([message,!!error]),
  callApi:async body=>{
   requests.push(body.action);
   if(body.action==='submitAttendance')return submitResult();
   return new Promise((resolve,reject)=>{finishRead=result=>result instanceof Error?reject(result):resolve(result);});
  },
 });
 vm.runInContext(part('const scState =','function excusedSelfPageHtml'),page);
 const {scState,scSubmit}=page.window;
 Object.assign(scState,{member:record.memberId,at:Date.now(),list:listed,codes:{MT1:'4013',MT2:'저장 전'}});
 const attempt=scSubmit(first.meetingId);
 assert.match(scenes.at(-1),/출석하는 중…/);
 assert.equal(scenes.at(-1).match(/ disabled /g)?.length,2);
 await attempt;
 assert.equal(scenes.at(-1).match(/출석하기/g)?.length,2);
 assert.doesNotMatch(scenes.at(-1),/출석하는 중…| disabled /);
 assert.match(scenes.at(-1),/value="4013"/);
 assert.deepEqual(notes.at(-1),['출석 번호가 맞지 않아요.',true]);
 const renderCount=scenes.length;
 finishRead({meetings:listed});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(scenes.length,renderCount);
 assert.deepEqual(requests,['submitAttendance','getSelfCheckMeetings']);

 submitResult=()=>{throw Error('격리 요청 실패');};
 await scSubmit(first.meetingId);
 finishRead(Error('격리 조회 실패'));await new Promise(resolve=>setImmediate(resolve));
 assert.doesNotMatch(scenes.at(-1),/출석하는 중…| disabled /);
 assert.match(scenes.at(-1),/value="4013"/);
 assert.deepEqual(notes.at(-1),['출석하지 못했어요',true]);

 scState.codes.MT1='4014';
 submitResult=()=>({ok:true});
 await scSubmit(first.meetingId);
 assert.doesNotMatch(scenes.at(-1),/출석하는 중…| disabled /);
 assert.equal(scState.codes.MT1,'');assert.equal(scState.codes.MT2,'저장 전');
 finishRead({meetings:[{...first,doneAt:'2026-11-12 10:43:00'},second]});
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(scenes.at(-1),/✅ 출석했어요 · 10:43/);
 assert.equal(scenes.at(-1).match(/출석하기/g)?.length,1);
 assert.deepEqual(notes.at(-1),['출석했어요',false]);
 assert.deepEqual(requests,Array.from({length:3},()=>['submitAttendance','getSelfCheckMeetings']).flat());
});
