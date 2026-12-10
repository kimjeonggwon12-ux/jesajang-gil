import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as p from '../next-app/lib/attendance-admin.ts';
import * as attendance from '../next-app/lib/attendance.ts';
import {
 activeQuestions,retiredQuestions,describeAttendanceQuestion,editAttendanceQuestions,inheritAttendanceQuestions,
 attendanceSurveyVersion,attendanceSurveyRevision,reviseAttendanceQuestions,changedAttendanceSurvey,
} from '../server/lib/attendance-survey.js';
const {attendanceLabel}=attendance;
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const meeting={meetingId:'MT150001',title:'가짜 모임',date:'2026-11-12',start:'09:00',end:'18:00',place:'시험 장소',openBefore:30,slots:[],org:'부녀',district:'유아모',questions:[{id:'q1',label:'방법',type:'choice',options:['현장','온라인'],required:true},{id:'q2',label:'후기',type:'text',options:[],required:false}],askDistrict:true,askDept:true,status:'집계완료'};
const record={recordId:'AT1',meetingId:meeting.meetingId,memberId:'0099000000001',name:'가짜교사',dept:'부녀회',position:'교사',at:'2026-11-12 09:00:00',answers:{q1:'현장',q2:'한 줄, 두 줄\n"확인"'},pickOrg:'부녀',pickDistrict:'유아모',dept24:'교육부',late:'정상'};
const meetings=[meeting,{...meeting,meetingId:'MT150002',date:'2026-11-13'}],records=[record,{...record,recordId:'AT2',meetingId:'MT150002',memberId:'99000000001',at:'2026-11-13 09:01:00'}, {...record,recordId:'AT3',memberId:'r_ab7Cd8',name:'다른교사',answers:{q1:'옛 보기'},at:'2026-11-12 09:02:00'}];
test('사람별 출석·분모·첫 소속·정렬은 기존 HTML 계산과 일치한다',()=>{const ctx=vm.createContext({attNowKst:()=> '2026-11-12 12:00',attAdmMeetings:()=>meetings,attAdmRecords:()=>records});vm.runInContext(part('function attAdmPeople(','function attAdmPeopleHtml()'),ctx);const old=JSON.parse(JSON.stringify(ctx.attAdmPeople()));assert.deepEqual(p.attendancePeople(meetings,records,'2026-11-12'),old);assert.equal(old.total,1);assert.equal(p.peopleCsvRows(meetings,records,'2026-11-12')[1][6],200);});
function legacyCsv(current=meetings,latest=current,rows=records){
 let captured;
 const ctx=vm.createContext({
  attAdm:{data:{meetings:current,records:rows}},
  callApi:async ({exportMeetingId,requireReports})=>{
   assert.equal(requireReports,true);
   return {meetings:latest,records:exportMeetingId?rows.filter(r=>r.meetingId===exportMeetingId):rows};
  },
  attAdmPeople:(ms,rs)=>p.attendancePeople(ms,rs,'2026-11-12'),
  attMeetLabel:attendanceLabel,attNowKst:()=> '2026-11-12',
  attCsv:(_name,rows)=>{captured=JSON.parse(JSON.stringify(rows));},
 });
 const fn=part('async function attAdmAct(', "if (act === 'del')");
 assert.ok(fn);
 vm.runInContext(part('const attAnsText =','// 2026-11-11: 정기 교육')+fn+'}',ctx);
 return async (mode,id)=>{await ctx.attAdmAct(mode,id);return captured;};
}
test('모임·사람 CSV의 열·정렬·전체 범위는 기존 내보내기와 같다',async()=>{
 const csv=legacyCsv();
 assert.deepEqual(p.meetingCsvRows(meeting,records),await csv('csv',meeting.meetingId));
 assert.deepEqual(p.peopleCsvRows(meetings,records,'2026-11-12'),await csv('csvPeople'));
});
test('모임 표·CSV가 현재 설문일 때는 한 명 한 행, 이전 설문이 있으면 원래 타임의 답을 같은 날짜 순으로 보인다',async()=>{
 const evening={...record,recordId:'AT-evening',at:'2026-11-12 19:00:00',answers:{q1:'온라인',retired:'이전 저녁 답'}};
 const parent={...record,additionalRecords:[evening]};
 const history={...meeting,retiredQuestions:[{id:'retired',type:'text',label:'예전 질문',retired:true}]};
 const openA=legacyCsv([meeting],[meeting],[parent]);
 assert.deepEqual(p.attendanceDetailRows(meeting,parent),[parent]);
 assert.deepEqual(p.meetingCsvRows(meeting,[parent]),await openA('csv',meeting.meetingId));
 assert.equal(p.meetingCsvRows(meeting,[parent]).length,2);
 const oldA=legacyCsv([history],[history],[parent]);
 assert.deepEqual(p.attendanceDetailRows(history,parent).map(r=>r.recordId),['AT1','AT-evening']);
 const csv=p.meetingCsvRows(history,[parent]);
 assert.deepEqual(csv,await oldA('csv',meeting.meetingId));
 assert.equal(csv[0].at(-1),'예전 질문 (이전 문항)');
 assert.equal(csv[2].at(-1),'이전 저녁 답');
});
test('설문·지역·부서 집계는 빈 보기와 이전 보기도 보존하고 자유문을 세지 않는다',()=>{const t=p.attendanceTallies(meeting,records);assert.deepEqual(t.tallies[0].values,[{label:'현장',count:2},{label:'온라인',count:0},{label:'옛 보기',count:1}]);assert.equal(t.tallies.length,3);assert.equal(t.departments[0].count,3);assert.equal(t.tallies[1].values[0].count,3);});
test('모임 편집은 원본을 바꾸지 않고 완료 상태·타임·설문 입력을 보존한다',()=>{const original=JSON.stringify(meeting),f=p.attendanceForm(meeting,false);f.slots[0].start='10:00';f.questions[0].optionsText='현장， 온라인\n추가';const body=p.attendanceFormBody(f);assert.equal(JSON.stringify(meeting),original);assert.equal(body.status,'집계완료');assert.equal(body.start,'10:00');assert.deepEqual(body.questions[0].options,['현장','온라인','추가']);assert.ok(!('key'in body.questions[0]));assert.equal(p.attendanceForm(null,true).slots.length,2);});
test('두 설문 편집기는 제목·질문 순서·보기 순서와 응답 형식 차이를 구분한다',()=>{
 const questions=meeting.questions;
 const legacyCheck=vm.runInNewContext(part('function attAffectsAttendanceAnswers(','// 모임 만들기/수정 — 설문 문항 편집 포함')+';attAffectsAttendanceAnswers');
 for(const check of [p.affectsAttendanceAnswers,legacyCheck]){
  assert.equal(check(questions,[{...questions[0],label:'출석 방법'},questions[1]]),false);
  assert.equal(check(questions,[...questions].reverse()),false);
  assert.equal(check(questions,[questions[1]]),true);
  assert.equal(check(questions,[...questions,{...questions[1],id:''}]),true);
  assert.equal(check(questions,[{...questions[0],type:'multi'},questions[1]]),true);
  assert.equal(check(questions,[{...questions[0],options:['온라인','현장']},questions[1]]),false);
  assert.equal(check(questions,[{...questions[0],options:['현장','신규']},questions[1]]),true);
 }
 const legacy=[questions[0],{...questions[1],id:'q3'}];
 assert.equal(p.affectsAttendanceAnswers(legacy,legacy),false);
 assert.equal(legacyCheck(legacy,legacy),false);
});
test('삭제·추가·보기 변경으로 기존 답이 다른 질문에 붙지 않으며 최신 A/B CSV가 답을 함께 보인다',async()=>{
 const initial=meeting.questions;
 const changed=editAttendanceQuestions([{...initial[1],label:'후기 문구 변경'},{id:'',label:'새 질문',type:'text'}],initial);
 const [existing,added]=activeQuestions(changed);
 assert.equal(existing.id,'q2');
 assert.ok(!['q1','q2'].includes(added.id));
 assert.deepEqual(retiredQuestions(changed),[{...initial[0],retired:true}]);
 const once=editAttendanceQuestions([{...initial[0],options:['온라인','현장']},initial[1]],initial);
 assert.equal(activeQuestions(once)[0].id,'q1');
 const twice=editAttendanceQuestions([{...initial[0],options:['후원','온라인']},initial[1]],once);
 assert.notEqual(activeQuestions(twice)[0].id,'q1');
 assert.equal(retiredQuestions(twice)[0].id,'q1');
 assert.equal(retiredQuestions(twice)[0].options[0],'온라인');
 const after=editAttendanceQuestions([{...initial[0],type:'text'},existing,added],changed);
 assert.ok(!['q1','q2',added.id].includes(activeQuestions(after)[0].id));
 const latest={...meeting,questions:activeQuestions(changed),retiredQuestions:retiredQuestions(changed)};
 const csv=await legacyCsv(meetings,[latest])('csv',meeting.meetingId);
 assert.deepEqual(csv,p.meetingCsvRows(latest,records));
 assert.deepEqual(csv[0].slice(-3),['후기 문구 변경','새 질문','방법 (이전 문항)']);
 assert.deepEqual(csv[1].slice(-3),[record.answers.q2,'','현장']);
 assert.deepEqual(record.answers,{q1:'현장',q2:'한 줄, 두 줄\n"확인"'});
 assert.equal(p.attendanceTallies(latest,records).tallies.some(t=>t.title.includes('방법')),false);
 assert.equal(changedAttendanceSurvey(changed,attendanceSurveyVersion(initial),{}),true);
 assert.equal(changedAttendanceSurvey(changed,undefined,{q1:'현장'}),true);
 assert.equal(changedAttendanceSurvey(changed,attendanceSurveyVersion(activeQuestions(changed)),{q2:'기존 답'}),false);
 const full=editAttendanceQuestions(Array.from({length:22},(_,i)=>({label:'새 질문 '+i,type:'text'})),changed);
 assert.equal(activeQuestions(full).length,20);
 assert.ok(retiredQuestions(full).some(q=>q.id==='q1'));
});
test('이미 생긴 정기 모임은 독립 문항과 보관한 답의 ID를 새 공통 질문에서 재사용하지 않는다',()=>{
 const original=meeting.questions;
 const distinctOccurrence=[{...original[0],label:'별도 회차에서 바꾼 질문'},original[1]];
 const template=editAttendanceQuestions([{...original[0],label:'정기 질문 이름 변경'},original[1]],original);
 const merged=inheritAttendanceQuestions(template,original,distinctOccurrence);
 const current=activeQuestions(merged);
 assert.notEqual(current[0].id,'q1');
 assert.equal(current[0].seriesQuestionId,'q1');
 assert.equal(current[1].id,'q2');
 assert.equal(retiredQuestions(merged)[0].label,'별도 회차에서 바꾼 질문');
 const again=inheritAttendanceQuestions(template,template,merged);
 assert.deepEqual(again,merged);
 const remove=editAttendanceQuestions([template[1]],template);
 const after=inheritAttendanceQuestions(remove,template,merged);
 assert.deepEqual(activeQuestions(after).map(q=>q.id),['q2']);
 assert.deepEqual(retiredQuestions(after).map(q=>q.id),[current[0].id,'q1']);
});
function replayFirstSeriesOccurrence(handler, conflict=false) {
 const section=(from,to)=>handler.slice(handler.indexOf(from),handler.indexOf(to,handler.indexOf(from)));
 const questions=reviseAttendanceQuestions(meeting.questions);
 const old={seriesId:'RS1234',title:'가상 정기 교육',slots:[],questions,status:'열림'};
 const updated={...old,questions:reviseAttendanceQuestions(editAttendanceQuestions([questions[1],{label:'새 질문',type:'text'}],questions))};
 let live=old,row=null,writes=0,updates=0,missedUpcoming=0;
 const builder=()=>({
  selection:'',filters:{},data:null,
  eq(key,value){this.filters[key]=value;return this;},
  is(key,value){return this.eq(key,value);},
  neq(){return this;},order(){return this;},not(){return this;},
  limit(){return row?[{meeting_id:row.meeting_id}]:[];},
  insert(value){
   // 편집 요청의 오늘 회차 열거는 생성 요청의 DB 쓰기보다 먼저 끝났다.
   if(!row)missedUpcoming++;
   live=updated;
   writes++;
   row=value;
   return this;
  },
  update(value){this.data=value;return this;},
  select(fields){
   this.selection=fields;
   if(this.data){
    updates++;
    if(conflict)row={...row,questions:reviseAttendanceQuestions(editAttendanceQuestions([...activeQuestions(row.questions),{label:'독립 회차 질문',type:'text'}],row.questions))};
    if(attendanceSurveyRevision(row.questions)!==this.filters['questions->0->>surveyRevision'])return [];
    row={...row,...this.data};
    return [{meeting_id:row.meeting_id}];
   }
   if(fields==='meeting_id,questions')return {data:[row]};
   return this;
  },
 });
 const ctx=vm.createContext({
  activeQuestions,inheritAttendanceQuestions,attendanceSurveyRevision,reviseAttendanceQuestions,
  findSeries:async()=>live,seriesToday:()=>({todayOn:true}),db:()=>({from:builder}),run:async result=>result,
  newId:()=> 'MT9999',kstDateTime:()=> '2026-11-12 09:01:00',setTimeout:()=>{},forgetMeeting:()=>{},MEETING_TTL_MS:10_000,
 });
 vm.runInContext([
  section('function matchSurveyRevision(', 'async function saveAttendMeeting('),
  section('const seriesFields =', '/** QR 번호'),
 ].join('\n'),ctx);
 return ctx.seriesDayMeeting(old,'2026-11-12',true).then(result=>({result,row,writes,updates,missedUpcoming}));
}
test('정기 교육 수정이 첫 회차 INSERT에 앞선 경합을 동기화하고 또 충돌하면 한 번만 쓴다',async()=>{
 const handler=readFileSync(new URL('../server/actions/attendance.js',import.meta.url),'utf8');
 const synced=await replayFirstSeriesOccurrence(handler);
 assert.equal(synced.result.meetingId,'MT9999');
 assert.equal(synced.missedUpcoming,1);
 assert.equal(synced.writes,1);
 assert.equal(synced.updates,1);
 assert.deepEqual(Array.from(activeQuestions(synced.row.questions),q=>q.label),['후기','새 질문']);
 assert.equal(activeQuestions(synced.row.questions)[0].id,'q2');
 assert.deepEqual(Array.from(retiredQuestions(synced.row.questions),q=>[q.id,q.label]),[['q1','방법']]);
 const conflict=await replayFirstSeriesOccurrence(handler,true);
 assert.match(conflict.result.error,/다시 확인/);
 assert.equal(conflict.writes,1);
 assert.equal(conflict.updates,1);
 assert.ok(activeQuestions(conflict.row.questions).some(q=>q.label==='독립 회차 질문'));
});
test('공개 조회와 기록은 같은 설문 ID를 읽으며 한 타임·두 타임의 오래된 제출을 분리한다',async()=>{
 const handler=readFileSync(new URL('../server/actions/attendance.js',import.meta.url),'utf8');
 const section=(from,to)=>handler.slice(handler.indexOf(from),handler.indexOf(to,handler.indexOf(from)));
 const previous=[...meeting.questions,{id:'q3',label:'저녁 답만 있는 질문',type:'text',options:[]},{id:'q4',label:'내 답에 없는 질문',type:'text',options:[]}];
 const newer=reviseAttendanceQuestions(editAttendanceQuestions([previous[1],{label:'새 문의',type:'text'}],previous));
 const extra=activeQuestions(newer)[1];
 const previousVersion=attendanceSurveyVersion(previous);
 const latestVersion=attendanceSurveyVersion(activeQuestions(newer));
 const sessionStart='09:00',now='2026-11-12 09:01:00';
 const slots=[{start:sessionStart,end:'10:00'},{start:'14:00',end:'16:00'}];
 const forMeeting=(questions,times)=>({...meeting,slots:times,questions:activeQuestions(questions),_attendanceState:{questions}});
 const latest=forMeeting(newer,[]);
 const recorded=[],observedRpc=[],meetingReads=[],qrResolutions=[];
 const chain={
  select:()=>chain,eq:()=>chain,order:()=>chain,limit:()=>[],
  insert(row){recorded.push(row);return {select:()=>({data:[row]})};},
 };
 let snapshots=[latest], own=false, concurrentChange=true;
 const ctx=vm.createContext({
  activeQuestions,retiredQuestions,describeAttendanceQuestion,changedAttendanceSurvey,attendanceSurveyVersion,
  clip:(value,length)=>String(value??'').trim().slice(0,length),normId:id=>id,
  pickList:(values,allowed)=>Array.isArray(values)?values.filter(v=>allowed.includes(v)):[],
  resolveMeetingId:async (id,options)=>{qrResolutions.push(options);return {meetingId:id};},
  findMeeting:async (_id,options)=>{meetingReads.push(options);return snapshots.shift();},
  checkIdentity:async()=>({person:{name:'가짜교사',dept:'청년회'}}),
  attendWindow:()=>({open:true}),attendanceSlot:()=>({start:sessionStart,end:'10:00'}),slotLabel:x=>x,
  db:()=>({from:()=>chain,rpc:(name,payload)=>{
   assert.equal(name,'attendance_session_submit');
   observedRpc.push(payload);
   if(concurrentChange)return {data:{errorCode:'meeting_changed'}};
   recorded.push(payload.p_record);
   return {data:{record:payload.p_record,firstAttendance:false}};
  }}),
  run:async result=>result,canReadOwnAttendance:()=>own,currentAttendance:(_meeting,row)=>row||null,
  toRecord:row=>row,readPicks:()=>({pickOrg:'청년',pickDistrict:'1',dept24:''}),
  kstDate:()=>meeting.date,kstDateTime:()=>now,lateText:()=>'',newId:()=> 'ATsample',
  orgFromDept:()=> '청년',districtFromRegion:()=> '1',meetLabel:()=> '청년 1지역',
  loadMeetings:async()=>[latest],loadRecords:async()=>[{...record,additionalRecords:[{answers:{q3:'저녁 답',q4:' '}}]}],
  forgetMeeting:()=>{},isTestMeeting:()=>true,
  notifyAttendance:()=>{throw new Error('이 검사에서 발송하지 않는다');},runLater:()=>{},
 });
 vm.runInContext([
  section('function toPublic(', '// ── 출석 기록'),
  section('const surveyChanged =', '/** 모임에 부서가'),
  section('function readAnswers(', '/** 참석자가 고른'),
  section('async function submitAttendance(', '// ── 출석 알림'),
  section('async function getMyAttendance(', '/** 11/30: 나의교실'),
 ].join('\n'),ctx);
 const base={meetingId:meeting.meetingId,memberId:record.memberId,name:record.name};
 snapshots=[latest];const open=await ctx.getAttendMeeting({meetingId:meeting.meetingId});
 assert.equal(open.meeting.retiredQuestions,undefined);
 assert.equal(open.meeting.questions[0].surveyRevision,undefined);
 assert.equal(open.meeting.surveyVersion,latestVersion);
 assert.equal(qrResolutions.at(-1).fresh,false);
 assert.equal(meetingReads.at(-1).fresh,false);
 own=true;chain.limit=()=>[record];snapshots=[latest];
 const history=await ctx.getAttendMeeting({...base,fresh:true});
 assert.equal(qrResolutions.at(-1).fresh,true);
 assert.equal(meetingReads.at(-1).fresh,true);
 assert.equal(history.meeting.retiredQuestions.length,1);
 assert.equal(history.meeting.retiredQuestions[0].id,'q1');
 assert.equal(history.meeting.retiredQuestions[0].retired,true);
 assert.equal(history.mine.answers.q1,'현장');
 const personal=await ctx.getMyAttendance(base);
 assert.deepEqual(Array.from(personal.meetings[0].retiredQuestions,q=>q.id),['q1','q3']);
 own=false;chain.limit=()=>[];
 for(const stale of [{surveyVersion:previousVersion,answers:{q2:'같은 답'}},{answers:{q1:'현장',q2:'같은 답'}}]){
  snapshots=[latest];const response=await ctx.submitAttendance({...base,...stale});
  assert.equal(response.surveyChanged,true);
 }
 assert.equal(recorded.length,0);
 snapshots=[forMeeting(previous,slots),forMeeting(newer,slots)];
 const race=await ctx.submitAttendance({...base,surveyVersion:previousVersion,answers:{q1:'현장',q2:'같은 답'},sessionStart});
 assert.equal(race.surveyChanged,true);
 assert.equal(observedRpc.length,1);
 assert.deepEqual(observedRpc[0].p_expected.questions,previous);
 assert.equal(observedRpc[0].p_record.answers[extra.id],undefined);
 assert.equal(recorded.length,0);
 concurrentChange=false;snapshots=[forMeeting(newer,slots)];
 const sameActive=await ctx.submitAttendance({...base,answers:{q2:'같은 답'}});
 assert.equal(sameActive.ok,true);
 assert.equal(recorded.length,1);
 assert.equal(recorded[0].answers.q2,'같은 답');
 assert.equal(recorded[0].answers[extra.id],'');
 assert.equal(recorded[0].answers.q1,undefined);
 assert.equal(attendanceSurveyVersion(activeQuestions(reviseAttendanceQuestions(newer))),latestVersion);
 assert.notEqual(attendanceSurveyRevision(reviseAttendanceQuestions(newer)),attendanceSurveyRevision(newer));
});
function renderableAttendanceComponent(t,name,modules) {
 const require=createRequire(new URL('../next-app/package.json',import.meta.url));
 let babel;
 try{babel=require('next/dist/compiled/babel/core');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;t.skip('Next.js 의존성 설치 후 실행');return null;}
 const source=readFileSync(new URL('../next-app/components/attendance/'+name+'.tsx',import.meta.url),'utf8');
 const {code}=babel.transformSync(source,{filename:name+'.tsx',babelrc:false,configFile:false,
  presets:[require('next/dist/compiled/babel/preset-typescript').default,[require('next/dist/compiled/babel/preset-react').default,{runtime:'automatic'}]],
  plugins:[require('next/dist/compiled/babel/plugin-transform-modules-commonjs').default]});
 const exports={};
 const dependencies={'react/jsx-runtime':require('react/jsx-runtime'),...modules};
 vm.runInNewContext(code,{exports,require:key=>{assert.ok(key in dependencies,key);return dependencies[key];}});
 return exports.default;
}
function elements(node) {
 if(Array.isArray(node))return node.flatMap(elements);
 return node?.props?[node,...elements(node.props.children)]:[];
}
test('관리자 출석 주소는 거절만 나의 교실로 돌리고 위임 열람과 조회 복구를 유지한다',t=>{
 const noop=()=>{},nav=[],queryEnabled=[];
 let admin=false,query={};
 const wrapper={default:noop};
 const modules={
  react:{useState:value=>[value,noop],useCallback:value=>value,useMemo:callback=>callback(),useEffect:effect=>effect()},
  'next/navigation':{useRouter:()=>({replace:href=>nav.push(href)})},
  '../MemberArea':{useMember:()=>({access:{isAdmin:admin},request:noop})},
  '../../lib/use-query':{useQuery:(_action,_params,enabled)=>{queryEnabled.push(enabled);return query;}},
  '../Ui':{AppToast:noop,ErrorNote:noop,Loading:noop,Modal:noop},
  '../../lib/attendance':attendance,'../../lib/attendance-admin':p,
  './useAttendanceTask':{useAttendanceTask:()=>({setError:noop,setNotice:noop})},
  './MeetingForm':wrapper,'./AttendanceQr':wrapper,'../../lib/download':{downloadBase64:noop},'./AttendanceDelegation':wrapper,
 };
 const render=renderableAttendanceComponent(t,'AttendanceAdmin',modules);
 if(!render)return;
 render();
 admin=true;query={status:403};render();
 query={status:503,error:'가상 조회 실패'};const retry=render();
 query={data:{meetings:[],series:[],records:[]}};const delegated=render();
 assert.deepEqual(nav,['/activities','/activities']);
 assert.deepEqual(queryEnabled,[false,true,true,true]);
 assert.equal(retry.props.className,'classic-attendance');
 assert.equal(delegated.props.className,'classic-attendance');
});
test('모임 설문 변경의 첫 저장은 안내를 띄우고 같은 수정 저장 버튼으로 두 번째에 저장한다',async t=>{
 const state=[],saved=[],writes=[];
 let hook=0,pending;
 const noop=()=>{};
 const render=renderableAttendanceComponent(t,'MeetingForm',{
  react:{
   useCallback:callback=>callback,useId:()=> 'meeting-title',
   useState(initial){
    const index=hook++;
    if(!(index in state))state[index]=typeof initial==='function'?initial():initial;
    return [state[index],next=>{state[index]=typeof next==='function'?next(state[index]):next;}];
   },
  },
  '../MemberArea':{useMember:()=>({request:async (action,body)=>{writes.push({action,body});}})},
  '../Ui':{AppToast:noop,Modal:noop},
  '../../lib/attendance':attendance,'../../lib/attendance-admin':p,
  './useAttendanceTask':{useAttendanceTask:()=>({setError:noop,active:()=>true,run:work=>{pending=work();}})},
 });
 if(!render)return;
 const renderForm=()=>{hook=0;return elements(render({value:{...meeting,count:1},repeat:false,onClose:noop,onSaved:message=>saved.push(message)}));};
 let tree=renderForm();
 const deletion=tree.find(el=>el.type==='button'&&[el.props.children].flat().join('')==='질문 1 삭제');
 assert.ok(deletion);
 deletion.props.onClick();
 tree=renderForm();
 tree.find(el=>el.type==='form').props.onSubmit({preventDefault:noop});
 assert.equal(writes.length,0);
 tree=renderForm();
 assert.match(tree.find(el=>el.props.role==='alert').props.children,/한 번 더 저장/);
 assert.equal(tree.find(el=>el.type==='button'&&el.props.className==='kko-btn-main').props.children,'수정 저장');
 tree.find(el=>el.type==='form').props.onSubmit({preventDefault:noop});
 await pending;
 assert.equal(writes.length,1);
 assert.equal(writes[0].action,'saveAttendMeeting');
 assert.deepEqual(Array.from(writes[0].body.meeting.questions,q=>q.id),['q2']);
 assert.deepEqual(saved,['모임을 수정했어요.']);
});
test('QR 완료는 실제 모임 제목과 기록을 표시하고 현재 타임 안내는 제출 화면에만 남긴다',t=>{
 const noop=()=>{};
 let data=null;
 const render=renderableAttendanceComponent(t,'AttendanceCheck',{
  react:{
   useRef:current=>({current}),useCallback:callback=>callback,useEffect:noop,
   useState(initial){return [initial===null?data:initial===true?false:typeof initial==='function'?initial():initial,noop];},
  },
  '../../lib/api':{callApi:noop},'../Ui':{AppToast:noop},'../../lib/attendance':attendance,
 });
 if(!render)return;
 const titleId='actual-meeting-title';
 const props={titleId,meetingId:meeting.meetingId,method:'qr',identity:{name:record.name,memberId:record.memberId,token:''},current:()=>true,onChange:noop};
 const title=tree=>tree.find(el=>el.props.id===titleId);
 assert.equal(title(elements(render(props))).props.className,'sr-only');
 data={meeting:{...meeting,open:true,sessionLabel:'오후 12:01~23:59'},mine:null};
 const draft=elements(render(props));
 assert.equal(title(draft).props.children,meeting.title);
 assert.ok(draft.some(el=>el.type==='strong'&&el.props.children.includes('오후 12:01~23:59')));
 data={...data,mine:record};
 const receipt=elements(render(props));
 assert.equal(title(receipt).props.children,meeting.title);
 assert.ok(receipt.some(el=>el.type==='b'&&el.props.children==='출석 완료'));
 assert.ok(receipt.some(el=>el.type==='b'&&el.props.children===record.answers.q2));
 assert.ok(!receipt.some(el=>el.type==='strong'&&el.props.children.includes('오후 12:01~23:59')));
});
test('CSV는 한글·줄바꿈·따옴표를 유지하고 수식으로 실행될 입력을 문자로 만든다',()=>{assert.equal(p.attendanceCsv([['한글','한,칸','줄\n바꿈','"인용"',2]]),'\uFEFF한글,"한,칸","줄\n바꿈","""인용""",2');for(const cell of ['=1+1',' +SUM(A1)','-2+3','@x','\t작업','\r작업'])assert.ok(p.attendanceCsv([[cell]]).includes("'"));assert.equal(p.attendanceCsv([['일반 글',0]]),'\uFEFF일반 글,0');});
