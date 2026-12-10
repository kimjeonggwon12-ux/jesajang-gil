import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {AccessError} from '../server/lib/request-context.js';
import {EducationReportError} from '../server/lib/report-delivery-batch.js';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {REASONS} from '../server/lib/edu-card.js';
import {orgLabel,EDU_STAT_ROOMS,EARLY_NEWS_ROOMS,eduStatDeptOff,attendanceAlert,topicPending} from '../server/lib/report-room.js';

// 0ea5ac7의 보고 계산/서식을 독립 실행해 대조한다. 실제 개인 상수나 방 번호는 저장/출력하지 않는다.
const oldSource=execFileSync('git',['show','0ea5ac7:server/lib/edu-attendance.js'],{encoding:'utf8'});
const newSource=readFileSync(new URL('../server/lib/edu-attendance.js',import.meta.url),'utf8');
const json=x=>JSON.parse(JSON.stringify(x));
const m={meetingId:'MT-FAKE-LATEST',date:'2026-11-13',title:'가짜 목요 교육'};
const rooms=[{dept:'#교육:RS-FAKE',chat_id:'-990201',active:true},{dept:'청년회',chat_id:'-990202',active:true},{dept:'청년회/01지역',chat_id:'-990203',active:true},{dept:'#중진',chat_id:'-990204',active:true}];
function sandbox(source,{admin=[],self=[],reportRooms=rooms}={}){
 const lookups={admin:0,self:0};
 const sources={report_rooms:reportRooms,cohort_summary_log:admin};
 const query=(table)=>{
   const criteria=[];
   assert.ok(Object.hasOwn(sources,table),table);
   return {select(){return this;},eq(field,value){criteria.push([field,value]);return this;},order(){return this;},
     then(resolve){if(table==='cohort_summary_log')lookups.admin++;return Promise.resolve(sources[table].filter(row=>criteria.every(([field,value])=>row[field]===value))).then(resolve);}};
 };
 const selfExcusedModule={async selfExcusedOf(kind,date){
   lookups.self++;
   return new Map(self.filter(row=>row.kind===kind&&row.date===date&&row.active).map(row=>[row.nid,row.reason]));
 }};
 const roomAttendanceModule={onLeaveNids:async()=>new Set()};
 const ctx=vm.createContext({AccessError,EducationReportError,Buffer,console,process:{env:{}},normId:s=>String(s).replace(/\D/g,''),kstDateTime:()=> '2026-11-13 12:00:00',REASONS,orgLabel,topicPending,EDU_STAT_ROOMS,EARLY_NEWS_ROOMS,eduStatDeptOff,attendanceAlert,BOARD_THEME:{},lookups,selfExcusedModule,roomAttendanceModule,db:()=>({from:query}),run:async q=>q,selectAll:async make=>make(),eduCardPng:c=>Buffer.from(JSON.stringify(c)),workbookFiles:s=>{ctx.sheets=s;return{};},zip:()=>Buffer.from('PK')});
 const code=source.replace(/^import .*;\n/gm,'').replace(/export default \{[^}]+\};/g,'').replace(/export /g,'')
   .replaceAll("await import('../actions/edu-excused-self.js')",'selfExcusedModule')
   .replaceAll("await import('./room-attendance.js')",'roomAttendanceModule');
 vm.runInContext(code+`;prepare=async()=>this.prepared;prevRates=async()=>this.previous;this.oracle={deptWhole,deptSheetsOf,buildEduAttendance,cardData,eduExcel,sectionLines,prepareEduReport:typeof prepareEduReport==='function'?prepareEduReport:undefined,eduPreview:typeof eduPreview==='function'?eduPreview:undefined};`,ctx);
 return ctx;
}
function prepared(sessions){
 const rows=[
  ['가짜행서A','24부서','가짜행서부','02',{오전:{late:'정상'},저녁:{late:'3분 지각'}}],
  ['가짜기획B','24부서','가짜기획부','01',{저녁:{late:'정상'}}],
  ['가짜행서C','24부서','가짜행서부','02',{}],
  ['가짜기타D','24부서','','',{}],
  ['가짜청년E','청년회','','',{오전:{late:'1분 지각'}}],
  ['가짜부녀F','부녀회','','',{}],
  ['가짜교역G','교회교역','','',{오전:{late:'정상'}}],
 ];
 return {people:rows.map(([name,dept,affiliation,district,att],i)=>({name,dept,affiliation,district,nid:String(9900000000200+i),member_id:String(9900000000200+i),region:'01지역',position:'담당',key:dept==='24부서'?'':dept==='교회교역'?'교역자':dept+'/01지역',att:Object.fromEntries(Object.entries(att).filter(([s])=>sessions.includes(s)))})),outside:[],sessions,phase:sessions.length>1?'최종':sessions[0]};
}
test('24부서 보고는 현행 A처럼 정상 참석자 이름을 글에서 빼고 카드·엑셀 계산을 보존한다',async()=>{
 for(const sessions of [['오전'],['저녁'],['오전','저녁']]){
  const old=sandbox(oldSource),now=sandbox(newSource),P=prepared(sessions),edu={series:{series_id:'RS-FAKE',summary_to:'room'}};
  const operating=process.env.TEACHERSQUARE_OPERATING_REPORT_SOURCE
    ?sandbox(readFileSync(process.env.TEACHERSQUARE_OPERATING_REPORT_SOURCE,'utf8')):null;
  for(const c of [old,now,operating].filter(Boolean)){c.prepared=P;c.previous={'가짜기획부':50,'가짜행서부':100,'기타':0,'종합':50};}
  for(const dept of ['24부서','청년회','부녀회']){
   const parts=json(await now.oracle.deptWhole(m,P.phase,P,edu,dept));
   const historical=json(await old.oracle.deptWhole(m,P.phase,P,edu,dept));
   assert.deepEqual(parts[0],historical[0],dept);
   const lists=parts.slice(1).map(part=>part.text).join('\n');
   assert.doesNotMatch(lists,/<b>(?:오전|저녁) 참석자 /,dept);
   assert.match(lists,/<b>(?:불참자|미참석자) /,dept);
   if(operating)assert.deepEqual(parts,json(await operating.oracle.deptWhole(m,P.phase,P,edu,dept)),dept);
  }
  const beforeSheets=await old.oracle.deptSheetsOf(m,P,edu),afterSheets=await now.oracle.deptSheetsOf(m,P,edu);
  assert.deepEqual(json(afterSheets),json(beforeSheets));assert.deepEqual(json(afterSheets.map(x=>x.name)),['24부서']);
  const C=now.oracle.cardData(m,P,now.previous);now.oracle.eduExcel(m,P,C,afterSheets);old.oracle.eduExcel(m,P,C,beforeSheets);
  assert.deepEqual(json(now.sheets),json(old.sheets));assert.deepEqual(json(now.sheets.map(x=>x.name)),['총합','24부서','명단','재적 밖 참석']);
  const read=async c=>(await c.oracle.buildEduAttendance(m,P.phase,edu,{eduOnly:true})).map(({part,sheets,...p})=>p);
  if(operating){
   assert.deepEqual(json(await read(now)),json(await read(operating)));
   assert.deepEqual(json(now.sheets),json(operating.sheets));
  }
  const c=json(JSON.parse((await now.oracle.deptWhole(m,P.phase,P,edu,'24부서'))[0].png.toString()));
  assert.equal(c.firstHead,'부서');assert.deepEqual(c.rows.map(r=>r.label),['가짜기획부','가짜행서부','기타']);
  if(sessions.length===2){assert.equal(c.total.n,4);assert.equal(c.total.came,2);assert.equal(c.total.late,1);assert.equal(c.total.absent,2);assert.deepEqual(c.total.by,{오전:1,저녁:2});}
 }
});
test('24부서가 없으면 기존 세 시트와 다른 부서 보고를 유지한다',async()=>{
 const old=sandbox(oldSource),now=sandbox(newSource),P=prepared(['오전','저녁']);P.people=P.people.filter(p=>p.dept!=='24부서');
 const edu={series:{series_id:'RS-FAKE',summary_to:'room'}};
 for(const c of [old,now]){c.prepared=P;c.previous=null;const sheets=await c.oracle.deptSheetsOf(m,P,edu);assert.equal(sheets.length,0);c.oracle.eduExcel(m,P,c.oracle.cardData(m,P,null),sheets);}
 assert.deepEqual(json(now.sheets),json(old.sheets));assert.deepEqual(json(now.sheets.map(x=>x.name)),['총합','명단','재적 밖 참석']);
});

const thursday={...m,date:'2026-11-19',title:'가짜 목요 사명자 교육'};
const thursdayEdu={series:{series_id:'RS-FAKE',title:thursday.title,roster_key:'목요사명자',summary_to:'live'}};
const thursdayRooms=[...rooms,{dept:'청년회#교육',chat_id:'-990205/7',active:true}];
const memberId=(i)=>String(9900000000300+i);
function thursdayFixture(sessions){
 const attendance=[{오전:{late:'정상'},저녁:{late:'정상'}},{오전:{late:'3분 지각'}},{저녁:{late:'정상'}},{},{},{},{},{}];
 const people=attendance.map((att,i)=>{
   const region=i<4?'01지역':'03지역';
   return {name:'가짜사명자'+(i+1),dept:'청년회',region,key:'청년회/'+region,nid:memberId(i),member_id:memberId(i),position:'담당',att};
 });
 const phase=sessions.length===2?'최종':sessions[0];
 const admin=[2,4,5].map(i=>({id:i,cohort_id:'#excused',kind:'목사교',date:thursday.date,ref_id:memberId(i)}));
 admin.push({id:7,cohort_id:'#excused',kind:'목사교',date:'2026-11-12',ref_id:memberId(6)});
 const self=[1,2,3,5,7].map(i=>({kind:'목사교',date:thursday.date,nid:memberId(i),active:i!==7,reason:'가짜 공무 사유'}));
 self.push({kind:'화전단',date:thursday.date,nid:memberId(6),active:true,reason:'가짜 다른 교육'});
 return {prepared:{people,sessions,phase,outside:[]},markers:{admin,self}};
}
function reportNumbers(value){return json([value.n,value.came,value.late,value.excused,value.absent,value.rate,value.absentRate]);}
function departmentText(parts){return parts.find(p=>p.text?.includes('청년회 전체</b> · 사명자 재적'))?.text;}
const thursdayCases=[
 [['오전'],[8,2,1,4,2,'25.0%','25.0%']],
 [['저녁'],[8,2,0,4,2,'25.0%','25.0%']],
 [['오전','저녁'],[8,3,1,3,2,'37.5%','25.0%']],
];
test('목요 미리보기·발송 자료의 공무 집계: 두 신고를 합치고 해당 타임 참석이 우선한다',async()=>{
 for(const [sessions,expected] of thursdayCases){
   const {prepared,markers}=thursdayFixture(sessions), ctx=sandbox(newSource,{...markers,reportRooms:thursdayRooms});
   ctx.prepared=prepared;ctx.previous=null;
   const report=await ctx.oracle.eduPreview(thursday,prepared.phase,thursdayEdu);
   assert.deepEqual(reportNumbers(report.C.total),expected);
   const department=departmentText(report.parts);
   assert.ok(department.includes(`공무 ${expected[3]}명 · ❌ ${prepared.phase==='최종'?'불참':'미참석'} 2명`));
   const [reportedExcused,absences]=department.split('📋 <b>공무(사전보고자) ')[1].split('❌ <b>');
   for(const name of ['가짜사명자4','가짜사명자5','가짜사명자6'])assert.ok(reportedExcused.includes(name));
   assert.ok(absences.includes('가짜사명자7')&&absences.includes('가짜사명자8'));
   assert.doesNotMatch(absences,/가짜사명자[1-6]/);
   assert.equal(report.parts.some(part=>['청년회','청년회/01지역'].includes(part.room.dept)),false);
   const youthParts=report.parts.filter(part=>part.room.dept==='청년회#교육');
   assert.deepEqual(Array.from(youthParts,part=>!!part.caption),[false,true]);
   assert.deepEqual(reportNumbers(JSON.parse(youthParts.at(-1).png.toString()).total),expected);
   assert.equal(department.includes('가짜 공무 사유'),false);
   assert.deepEqual(json(ctx.lookups),{admin:1,self:1});
   assert.ok(prepared.people.every(p=>!Object.hasOwn(p,'excused')));
 }
});

test('현재 운영 배포의 목요 공무 집계와 부서·지역 글 및 엑셀 셀을 대조한다',
 {skip:!process.env.TEACHERSQUARE_OPERATING_REPORT_SOURCE},async()=>{
 const operatingSource=readFileSync(process.env.TEACHERSQUARE_OPERATING_REPORT_SOURCE,'utf8');
 for(const [sessions,expected] of thursdayCases){
   const {prepared,markers}=thursdayFixture(sessions);
   const live=sandbox(operatingSource,{...markers,reportRooms:thursdayRooms}), candidate=sandbox(newSource,{...markers,reportRooms:thursdayRooms});
   for(const ctx of [live,candidate]){ctx.prepared=structuredClone(prepared);ctx.previous=null;}
   const livePrepared=await live.oracle.prepareEduReport(thursday,prepared.phase,thursdayEdu);
   const operational=await live.oracle.buildEduAttendance(thursday,prepared.phase,thursdayEdu,{allRegions:true,prepared:livePrepared});
   const proposed=await candidate.oracle.eduPreview(thursday,prepared.phase,thursdayEdu);
   assert.equal(departmentText(proposed.parts),departmentText(operational));
   const liveTotals=live.oracle.cardData(thursday,livePrepared,null);
   assert.deepEqual(reportNumbers(liveTotals.total),expected);
   assert.deepEqual(reportNumbers(proposed.C.total),reportNumbers(liveTotals.total));
   for(const key of ['청년회/01지역','청년회/03지역']){
     const lines=(ctx,fixture)=>json(ctx.oracle.sectionLines(key,fixture.people.filter(p=>p.key===key),[],prepared.phase,sessions));
     assert.deepEqual(lines(candidate,proposed.P),lines(live,livePrepared));
   }
   assert.deepEqual(json(candidate.sheets),json(live.sheets));
   const partition = report=>Array.from(report, part=>[part.room.dept,part.room.chat_id,!!part.caption,!!part.doc]);
   assert.deepEqual(partition(proposed.parts),partition(operational));
 }
});
