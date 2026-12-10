import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {AccessError} from '../server/lib/request-context.js';
import {EducationReportError} from '../server/lib/report-delivery-batch.js';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BOARD_THEME,EARLY_NEWS_ROOMS,EDU_STAT_ROOMS,eduStatDeptOff,attendanceAlert,orgLabel,topicPending} from '../server/lib/report-room.js';
const before=file=>execFileSync('git',['show','0ea5ac7:'+file],{encoding:'utf8'});
const after=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const clean=s=>s.replace(/^import .*;\n/gm,'').replace(/^export (?:default )?\{.*\};?$/gm,'').replace(/export /g,'');
const json=x=>JSON.parse(JSON.stringify(x));
const m={meetingId:'MT-FAKE-JJ',title:'가짜 목요 교육',date:'2026-11-13'};
function people(sessions){return [
 ['가짜참석','01',{오전:{late:'정상'},저녁:{late:'2분 지각'}}],['가짜저녁','02',{저녁:{late:'정상'}}],['가짜공무','01',{}],['가짜불참','02',{}],
].map(([name,district,att],i)=>({nid:'99000000003'+String(i).padStart(2,'0'),name,dept:'24부서',affiliation:'가짜부서'+district,district,att:Object.fromEntries(Object.entries(att).filter(([k])=>sessions.includes(k)))}));}
function education(source,P,ex){
 const c=vm.createContext({AccessError,EducationReportError,Buffer,console,process:{env:{}},normId:s=>s,orgLabel:(a,b)=>b,REASONS:['직장','병결','가정사','개인사'],eduCardPng:C=>Buffer.from(JSON.stringify(C))});
 vm.runInContext(clean(source)+';this.api={'+(source.includes('function buildJungjinReport')?'buildJungjinReport':'jungjinParts')+(source.includes('function buildJungjinReport')?'};':'};prepare=async()=>this.P;roster24=async()=>this.P.people;excusedOf=async()=>this.ex;'),c);
 c.P=P;c.ex=ex;return c;
}
test('중진 오전·저녁·최종의 제목·명단은 현행 A 기준이며 실제 참석이 공무보다 우선한다',()=>{
 for(const sessions of [['오전'],['저녁'],['오전','저녁']])for(const kind of ['목사교','화전단']){
  const phase=sessions.length>1?'최종':sessions[0],P={people:people(sessions),sessions,phase,outside:[]},ex=new Set([P.people[0].nid,P.people[2].nid]);
  const b=education(after('server/lib/edu-attendance.js'),P,ex).api.buildJungjinReport(m,phase,kind,P,ex);
  const title=kind==='화전단'?'화요전도단':'목요 사명자 교육';
  assert.equal(b.C.title,`11/13 24부서 ${title} ${phase==='최종'?'':phase+' '}출석현황`);
  assert.match(b.parts.slice(1).map(part=>part.text).join('\n'),/【 24부서 장부청 소속 】/);
  assert.doesNotMatch(b.parts.slice(1).map(part=>part.text).join('\n'),/<b>(?:오전|저녁) 참석자 /);
  if(process.env.TEACHERSQUARE_OPERATING_REPORT_SOURCE){
   const live=education(readFileSync(process.env.TEACHERSQUARE_OPERATING_REPORT_SOURCE,'utf8'),P,ex);
   assert.deepEqual(json(b),json(live.api.buildJungjinReport(m,phase,kind,P,ex)));
  }
  assert.equal(b.C.total.n,4);assert.equal(b.C.total.excused,1);
  assert.equal(b.C.total.came+b.C.total.excused+b.C.total.absent,4);assert.equal(b.C.total.rate,sessions[0]==='오전'&&sessions.length===1?'25.0%':'50.0%');
 }
});
test('한 소속의 긴 공무 명단도 빠뜨리지 않고 메시지 길이 안에서 나눈다',()=>{
 const P={people:Array.from({length:1007},(_,i)=>({nid:String(i),name:'가짜성명'+String(i).padStart(4,'0'),dept:'24부서',affiliation:'가짜소속',district:'01',att:{}})),sessions:['오전'],phase:'오전',outside:[]},ex=new Set(P.people.map(p=>p.nid)),c=education(after('server/lib/edu-attendance.js'),P,ex);
 const r=c.api.buildJungjinReport(m,'오전','목사교',P,ex),texts=r.parts.slice(1).map(p=>p.text),all=texts.join('\n');
 assert.equal(r.C.total.excused,1007);assert.equal(r.C.total.absent,0);assert.ok(texts.every(t=>t.length<=3900));for(const p of P.people)assert.equal(all.split(p.name).length-1,1);
});
test('공무 칸과 일반 이전 참석률 카드의 SVG가 최신 운영 서식과 같다',()=>{
 for(const excusedCol of [true,false]){
  const C={title:'가짜 출석',rows:[{label:'가짜부서',n:4,came:2,rate:'50.0%',prev:'25.0%',excused:1,absent:1,absentRate:'25.0%'}],total:{n:4,came:2,rate:'50.0%',prev:'25.0%',excused:1,absent:1,absentRate:'25.0%'},reasonTotal:1,excusedCol};
  const run=s=>{const c=vm.createContext({Buffer,path,fileURLToPath,bundledFontFiles:()=>[],Resvg:class{constructor(svg){this.svg=svg;}render(){return{asPng:()=>Buffer.from(this.svg)};}}});vm.runInContext(clean(s).replaceAll('import.meta.url',JSON.stringify(import.meta.url))+';this.card=eduCardPng;',c);return c.card(C).toString();};
  assert.equal(run(after('server/lib/edu-card.js')),run(before('server/lib/edu-card.js')));
 }
});
function bot(source){
 const q={select(){return this;},eq(){return this;},limit(){return this;},then(resolve){return Promise.resolve([{ref_id:'#중진'}]).then(resolve);}};
 const c=vm.createContext({console,process:{env:{}},BOARD_COLS:[],boardLabel:x=>x,db:()=>({from:()=>q}),run:async q=>q,esc:s=>String(s),kstDate:()=> '2026-11-13',kstDateTime:()=> '2026-11-13 '+c.hm+':00'});
 vm.runInContext(clean(source)+`;this.api={summaryTick,sendJungjinTiers,composeEvening};sendNoonSummary=async()=>this.calls.push('noon');sendEveningSummary=async()=>this.calls.push('evening');sendDailySummary=async()=>this.calls.push('daily');sendNewsOneline=async()=>this.calls.push('news');`,c);
 return c;
}
test('중진 등급 문구와 22시 뉴스 다음 실행 순서는 운영과 같다',async()=>{
 for(const source of [before('server/actions/bot.js'),after('server/actions/bot.js')]){
  const c=bot(source);vm.runInContext(`composeEvening=async()=>({tiers:'가짜 등급 집계'});pendingChurchRooms=async()=>[{dept:'#중진',chat_id:'-990301'}];sendToRooms=async(rooms,kind,day,send)=>{for(const r of rooms)await send(r);return ['#중진'];};sendRoomText=async(chat,text)=>this.output=text;`,c);
  await c.api.sendJungjinTiers('2026-11-13');assert.equal(c.output,'🏷 <b>교자장부청 교사 등급 현황</b> · 11월 13일(금) 밤 10시\n휴교사·활동교사·정교사·우수교사\n\n가짜 등급 집계');
  vm.runInContext(`sendJungjinTiers=async()=>this.calls.push('jungjin');`,c);
  for(const [hm,expected] of [['21:59',[]],['22:00',['evening','news','jungjin']],['22:59',['evening','news','jungjin']],['23:00',['evening','daily']]]){c.hm=hm;c.calls=[];await c.api.summaryTick();assert.deepEqual(json(c.calls),expected);}
 }
});
test('출석 자동 마감에서 중진과 기존 교육을 함께 호출하고 시험 접두/과정 모임은 제외한다',async()=>{
 const calls=[],c=vm.createContext({console,ea:{postJungjin:async()=>{calls.push('jungjin');return['중진'];},eduFor:async()=>({}),postEduAttendance:async()=>{calls.push('education');return['교육'];}}});
 vm.runInContext(clean(after('server/lib/room-attendance.js')).replaceAll("import('./edu-attendance.js')",'Promise.resolve(this.ea)')+';this.post=postRoomAttendance;',c);
 assert.deepEqual(json(await c.post(m,'최종')),['중진','교육']);assert.deepEqual(calls,['jungjin','education']);calls.length=0;
 assert.deepEqual(json(await c.post(m,'오전','[시험]')),['교육']);assert.deepEqual(calls,['education']);
 for(const excluded of [{...m,title:'[TEST] 가짜'},{...m,cohortId:'CH-FAKE'}])assert.deepEqual(json(await c.post(excluded,'최종')),[]);
});
test('다른 모임의 출석은 현재 모임의 출석을 중복 처리하지 않는다',async()=>{
 const attendance=[
  {id:'99000000123',meetingId:'OTHER',session:'오전',dup:false},
  {id:'0099000000123',meetingId:'TARGET',session:'오전',dup:true},
  {id:'99000000123',meetingId:'TARGET',session:'오전',dup:true},
  {id:'99000000123',meetingId:'TARGET',session:'저녁',dup:true},
 ].map(row=>({...row,teacherDept:'청년회',region:'01지역'}));
 const c=vm.createContext({
  process:{env:{}},normId:id=>id.replace(/^0+/,''),roomKeyOf:(dept,region)=>dept+'/'+region,
  closingData:async()=>({rows:attendance}),
 });
 vm.runInContext(clean(after('server/lib/room-attendance.js'))
  .replace("await import('../actions/attendance-closing.js')",'{closingData:this.closingData}')
  +';rosterCounts=async()=>new Map();this.prepare=prepare;',c);
 const m={meetingId:'TARGET',title:'가짜 모임'};
 for(const phase of ['오전','저녁','최종']){
  const {by}=await c.prepare(m,phase);
  const sessions=by.get('청년회/01지역');
  assert.equal(sessions.오전?.length??0,phase==='저녁'?0:1);
  assert.equal(sessions.저녁?.length??0,phase==='오전'?0:1);
 }
});
const roomDate='2026-11-24';
const roomFixtures=[
  ['장년회','-990501'],['부녀회','-990502'],['청년회','-990503'],['청년회/01지역','-990504'],['청년회#교육','-990505/7'],
].map(([dept,chat_id])=>({dept,chat_id,active:true}));
function reportRooms(source,rooms=roomFixtures){
 const calls=[],sent=new Set();
 const prepared={order:['오전','저녁'],counts:new Map(),by:new Map()};
 for(const dept of ['장년회','부녀회','청년회'])for(const region of ['01지역','03지역']){
  const key=dept+'/'+region;
  prepared.counts.set(key,2);
  prepared.by.set(key,{오전:[{name:'가짜교사'+region,late:'정상 출석',id:String(prepared.by.size+100000000)}]});
 }
 const c=vm.createContext({
  console,Buffer,process:{env:{}},kstDate:()=>roomDate,kstDateTime:()=>roomDate+' 20:55:00',
  BOARD_THEME,EARLY_NEWS_ROOMS,EDU_STAT_ROOMS,eduStatDeptOff,attendanceAlert,orgLabel,topicPending,normId:String,
  db:()=>({from:()=>({select(){return this;},eq(){return rooms;}})}),run:async q=>q,
  prepared,ea:{postJungjin:async()=>[],eduFor:async()=>null},
  bot:{sendEarlyNews:async()=>{if(!sent.has('news')){calls.push(['뉴스']);sent.add('news');}return{failures:[]};}},
  tablePng:card=>Buffer.from(JSON.stringify({alert:card.alert||'',rows:card.rows})),
  sendRoomText:async(chat)=>calls.push([chat,'명단']),
  sendRoomBoardConfirmed:async(room)=>calls.push([room.chat_id,'카드']),
  runReportBatch:async(context,send)=>{if(sent.has(context.ref))return{state:'legacy'};await send();sent.add(context.ref);return{state:'delivered'};},
 });
 vm.runInContext(clean(source)
  .replaceAll("await import('./edu-attendance.js')",'globalThis.ea')
  .replaceAll("await import('../actions/bot.js')",'globalThis.bot')
  +';prepare=async()=>this.prepared;this.api={buildRoomAttendance,postRoomAttendance};',c);
 return {api:c.api,calls};
}
test('화요·금요 출석은 현행 A처럼 청년회 교육 주제와 지정 부서에 카드 한 건씩을 구성한다',async()=>{
 for(const title of ['화요전도단','금요 교사 교육']){
  const m={meetingId:'MT-ORDER-FAKE',date:roomDate,title};
  const candidate=reportRooms(after('server/lib/room-attendance.js'));
  const parts=await candidate.api.buildRoomAttendance(m,'최종');
  const expected=roomFixtures.filter((_,i)=>[0,1,4].includes(i)).map(room=>[room.chat_id,true]);
  const signature=items=>Array.from(items,part=>[part.room.chat_id,!!part.caption]);
  assert.deepEqual(signature(parts),expected);
  for(const p of parts.filter(x=>x.room.dept==='청년회#교육'&&x.caption))assert.match(JSON.parse(p.png).alert,/출석 대책회의/);
  if(process.env.TEACHERSQUARE_OPERATING_ROOM_SOURCE){
   const live=reportRooms(readFileSync(process.env.TEACHERSQUARE_OPERATING_ROOM_SOURCE,'utf8'));
   const liveParts=await live.api.buildRoomAttendance(m,'최종');
   assert.deepEqual(json(parts),json(liveParts));
   await live.api.postRoomAttendance(m,'최종');
   await live.api.postRoomAttendance(m,'최종');
   assert.deepEqual(live.calls,[['뉴스'],...expected.map(([chat])=>[chat,'카드'])]);
  }
  await candidate.api.postRoomAttendance(m,'최종');
  await candidate.api.postRoomAttendance(m,'최종');
  assert.deepEqual(candidate.calls,[['뉴스'],...expected.map(([chat,card])=>[chat,card?'카드':'명단'])]);
 }
 const unlinked=[...roomFixtures.slice(0,-1),{...roomFixtures.at(-1),chat_id:'-990505'}];
 const parts=await reportRooms(after('server/lib/room-attendance.js'),unlinked).api.buildRoomAttendance({meetingId:'MT-ORDER-FAKE',date:roomDate,title:'화전단'},'최종');
 assert.ok(parts.every(part=>!part.room.dept.startsWith('청년회')));
});
test('교육일은 20:50부터 지정 방 뉴스가 먼저 나가고 22시에는 기존 야간 작업을 실행한다',async()=>{
 const c=bot(after('server/actions/bot.js'));
 vm.runInContext("isEduDay=async()=>globalThis.eduDay;sendEarlyNews=async()=>globalThis.calls.push('early');sendJungjinTiers=async()=>globalThis.calls.push('jungjin');",c);
 for(const [day,hm,expected] of [
  [true,'20:49',[]],[false,'20:50',[]],[true,'20:50',['early']],
  [true,'21:59',['early']],[true,'22:00',['evening','news','jungjin']],
 ]){
  c.eduDay=day;c.hm=hm;c.calls=[];
  await c.api.summaryTick();
  assert.deepEqual(c.calls,expected);
 }
});
test('중진 시험 도구는 운영 키·유효 날짜·설정된 시험 방을 쓰고 뉴스 실패 뒤 등급을 보내지 않는다',async()=>{
 const c=bot(after('server/actions/bot.js'));c.process.env.TEACHERSQUARE_CRON_KEY='fake-key';c.calls=[];
 vm.runInContext(`this.test=tsJungjinTest;testChat=()=>'-990309';sendNewsOneline=async(body,chat)=>{this.calls.push({body,chat});return {ok:this.newsOk};};sendJungjinTiers=async(day,to)=>{this.calls.push({day,to});return{sent:['test']};};`,c);
 assert.equal((await c.test({key:'bad'})).error,'unauthorized');await assert.rejects(c.test({key:'fake-key',date:'2026-02-30'}));assert.equal(c.calls.length,0);
 c.newsOk=false;assert.equal((await c.test({key:'fake-key',date:'2026-11-13'})).news,false);assert.equal(c.calls.length,1);
 c.calls=[];c.newsOk=true;assert.equal((await c.test({key:'fake-key',date:'2026-11-13'})).news,true);assert.equal(c.calls.length,2);assert.equal(c.calls[0].chat,'-990309');assert.equal(c.calls[1].to.chat_id,'-990309');
});
