import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildOrgSnapshot,computeFeedbackStats} from '../server/lib/org-coaching.js';
import {buildOrgAiPrompt} from '../next-app/lib/org-coaching-prompt.mjs';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8'),part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a))),ctx={};vm.createContext(ctx);vm.runInContext(part('const ORG_MAIN_DEPTS =','const EDU_DEPT_ICON =')+part('function daysDiff(', 'async function load()')+part('function buildRosterStats()', '// 2026-09-23: 막대그래프 제거 요청')+part('function buildOrgSnapshot()', 'async function runOrgAiAnalysis('),ctx);const plain=x=>JSON.parse(JSON.stringify(x));
test('전체 AI 입력은 기존 여섯 부서·등급·상담 비율·답변 시간·선택적 결산과 같다',()=>{
 const roster=[{memberId:'1',dept:'청년회',tier:'정교사'},{memberId:'2',dept:'교육부',tier:'활동교사'},{memberId:'3',dept:'부녀회',tier:''},{memberId:' 01 ',dept:'장년회',tier:'옛 등급'},{memberId:'1',dept:'자문회',tier:'정교사'}],tiers=['활동교사','정교사'],rows=[{memberId:'1',source:'AI셀프코칭',status:'완료'},{memberId:'2',source:'사람에스컬레이션',status:'완료',submittedAt:'2026-11-01T00:00:00Z',answeredAt:'2026-11-01T02:30:00Z'},{memberId:'3',source:'사람에스컬레이션',status:'접수'},{memberId:'01',source:'교관요청',status:'완료'},{memberId:'999',source:'교관요청',status:'접수'}];
 for(const feedback of [rows,[],rows.slice(1,2)])for(const settlement of [null,{error:'실패'},{promotionsTotal:3,demotionsTotal:2,inactiveTotal:1,pendingApprovalCount:4,leaders:Array.from({length:12},(_,i)=>({name:'가짜'+i,region:'1지역',leadCount:12-i}))}]){Object.assign(ctx,{roster,rosterTiers:tiers,rows:feedback,settlement});const expected=plain(ctx.buildOrgSnapshot()),actual=buildOrgSnapshot(roster,tiers,feedback,settlement);assert.deepEqual(actual,expected);assert.equal(buildOrgAiPrompt(actual),ctx.buildOrgAiPrompt(expected));}
 assert.deepEqual(computeFeedbackStats(rows),{total:5,answeredCount:3,aiPct:20,escPct:40,avgHours:'2.5'});const s=buildOrgSnapshot(roster,tiers,rows);assert.equal(s.피드백_부서별.find(d=>d.부서==='자문회').total,1);assert.equal(s.피드백_부서별.find(d=>d.부서==='장년회').total,1);assert.equal(s.피드백_부서별.reduce((n,d)=>n+d.total,0),4);
});
test('전체 분석 결과는 같은 탭의 인증된 이동에서만 복원한다',async t=>{
 const stored=new Map(),local=new Map(),origin='http://127.0.0.1:58444';
 let navigation='navigate',referrer=origin+'/admin?view=activity',token='m9900000000001.synthetic-session-a';
 const globals={
  sessionStorage:{getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)},
  localStorage:{getItem:key=>local.get(key)??null,setItem:(key,value)=>local.set(key,value),removeItem:key=>local.delete(key)},
  document:{get referrer(){return referrer;}},location:{origin},performance:{getEntriesByType:()=>[{type:navigation}]},
 };
 const previous=Object.fromEntries(Object.keys(globals).map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value] of Object.entries(globals))Object.defineProperty(globalThis,name,{configurable:true,value});
 t.after(()=>{
  for(const [name,descriptor] of Object.entries(previous)){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor);
   else delete globalThis[name];
  }
 });
 const opened=await import('../next-app/lib/org-analysis-view.ts');
 const view={text:'합성 집계 결과',error:''};
 const current=()=>token==='m9900000000001.synthetic-session-a';
 await opened.rememberOrgAnalysisView(token,view,current);
 assert.equal(stored.size,1);
 assert.equal([...stored.values()].some(value=>value.includes(token)),false);
 const returned=await import('../next-app/lib/org-analysis-view.ts?return-to-teachers');
 assert.deepEqual(await returned.restoreOrgAnalysisView(token,current),view);
 assert.equal(await returned.restoreOrgAnalysisView(token,()=>false),null);
 assert.equal(await returned.restoreOrgAnalysisView('m9900000000004.synthetic-session-b',()=>true),null);
 assert.equal(stored.size,0);

 await opened.rememberOrgAnalysisView(token,view,current);
 navigation='reload';
 const reloaded=await import('../next-app/lib/org-analysis-view.ts?reloaded');
 assert.equal(await reloaded.restoreOrgAnalysisView(token,current),null);
 assert.equal(stored.size,0);

 await opened.rememberOrgAnalysisView(token,view,current);
 navigation='navigate';referrer='https://example.invalid/';
 const newTab=await import('../next-app/lib/org-analysis-view.ts?new-tab');
 assert.equal(await newTab.restoreOrgAnalysisView(token,current),null);

 await opened.rememberOrgAnalysisView(token,view,current);
 const session=await import('../next-app/lib/session.ts');
 session.clearSession();
 assert.equal(stored.size,0);
 const late=opened.rememberOrgAnalysisView(token,view,current);
 token='m9900000000004.synthetic-session-b';
 await late;
 assert.equal(stored.size,0);
});

test('전체 분석은 화면을 떠나도 같은 작업만 끝내고 마지막 권한 확인을 거쳐 한 번 보관한다',async t=>{
 const stored=new Map(),origin='http://127.0.0.1:58444';
 let writes=0;
 const globals={
  sessionStorage:{getItem:key=>stored.get(key)??null,setItem:(key,value)=>{writes++;stored.set(key,value);},removeItem:key=>stored.delete(key)},
  document:{referrer:origin+'/admin?view=activity'},location:{origin},performance:{getEntriesByType:()=>[{type:'navigate'}]},
  setTimeout:callback=>queueMicrotask(callback),
 };
 const previous=Object.fromEntries(Object.keys(globals).map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 for(const [name,value] of Object.entries(globals))Object.defineProperty(globalThis,name,{configurable:true,value});
 t.after(()=>{
  for(const [name,descriptor] of Object.entries(previous)){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor);
   else delete globalThis[name];
  }
 });
 const {startOrgAnalysis,orgAnalysisState,orgAnalysisScope,subscribeOrgAnalysis,retainOrgAnalysisScope,loadOrgAnalysis,runAnalysis}=await import('../next-app/lib/org-analysis-view.ts?in-flight');
 const token='synthetic-admin-session',secondToken='different-synthetic-session';
 const admin={isAdmin:true,dept:'청년회',position:'복음방교관',permissions:{canManageRoster:false,canExportTeachers:false,canChangeTier:false}};
 const scope=orgAnalysisScope(admin),changedScope=orgAnalysisScope({...admin,position:'복음방 대표'});
 let sameSession=true,generateCalls=0,guardCalls=0;
 const isCurrent=()=>sameSession;
 const checkScope=async()=>{guardCalls++;return scope;};
 const views=[];
 const unsubscribe=subscribeOrgAnalysis(()=>views.push(orgAnalysisState(token,scope)));
 let finish;
 const generate=()=>{generateCalls++;return new Promise(resolve=>{finish=resolve;});};

 await loadOrgAnalysis(token,scope,isCurrent);
 assert.equal(generateCalls,0);
 const first=startOrgAnalysis(token,scope,isCurrent,generate,checkScope);
 assert.equal(orgAnalysisState(token,scope).busy,true);
 unsubscribe();
 await loadOrgAnalysis(token,scope,isCurrent);
 const visibleAgain=[];
 const stop=subscribeOrgAnalysis(()=>visibleAgain.push(orgAnalysisState(token,scope)));
 assert.equal(orgAnalysisState(token,scope).busy,true);
 assert.equal(startOrgAnalysis(token,scope,isCurrent,generate,checkScope),first);
 assert.equal(orgAnalysisState(secondToken,scope).text,'');
 assert.equal(orgAnalysisState(token,changedScope).text,'');
 finish('가상 합계 결과');
 await first;
 assert.equal(generateCalls,1);
 assert.equal(guardCalls,1);
 assert.equal(writes,1);
 assert.deepEqual(visibleAgain,[{busy:false,text:'가상 합계 결과',error:''}]);
 assert.equal(views.length,1);
 stop();
 assert.ok([...stored.values()].every(value=>!value.includes(token)&&!value.includes(scope)));

 const beforeLogout=startOrgAnalysis(token,scope,isCurrent,generate,checkScope);
 sameSession=false;
 finish('다른 로그인이 된 뒤 늦은 결과');
 await beforeLogout;
 assert.equal(orgAnalysisState(secondToken,scope).text,'');
 assert.equal(stored.size,0);
 assert.equal(guardCalls,1);

 sameSession=true;
 const beforeRoleChange=startOrgAnalysis(token,scope,isCurrent,generate,checkScope);
 retainOrgAnalysisScope(token,changedScope);
 finish('권한 변경 뒤 늦은 결과');
 await beforeRoleChange;
 assert.equal(orgAnalysisState(token,scope).busy,false);
 assert.equal(stored.size,0);
 assert.equal(guardCalls,1);

 const deniedAtFinish=startOrgAnalysis(token,scope,isCurrent,generate,async()=>changedScope);
 finish('서버에서 보직이 바뀐 결과');
 await deniedAtFinish;
 assert.deepEqual(orgAnalysisState(token,scope),{busy:false,text:'',error:''});
 assert.equal(stored.size,0);

 let lastAttempts=0;
 await startOrgAnalysis(token,scope,isCurrent,async()=>{lastAttempts++;throw Error('가상 503');},checkScope);
 assert.equal(lastAttempts,3);
 assert.deepEqual(orgAnalysisState(token,scope),{busy:false,text:'',error:'잠시 후 다시 시도해주세요.'});
 assert.equal(writes,2);
 await startOrgAnalysis(token,scope,isCurrent,async()=>{lastAttempts++;return '명시 재시도 결과';},checkScope);
 assert.equal(lastAttempts,4);
 assert.equal(orgAnalysisState(token,scope).text,'명시 재시도 결과');
 assert.equal(writes,3);

 let districtOpen=true,districtAttempts=0;
 const districtResult=await runAnalysis(async()=>{districtAttempts++;districtOpen=false;return '닫은 지역 카드의 결과';},()=>districtOpen);
 assert.equal(districtResult,null);
 assert.equal(districtAttempts,1);
 assert.equal(orgAnalysisState(token,scope).text,'명시 재시도 결과');
 assert.equal(writes,3);

 const background=startOrgAnalysis(token,scope,isCurrent,generate,checkScope);
 finish('화면을 떠난 동안 끝난 결과');
 await background;
 await loadOrgAnalysis(token,scope,isCurrent);
 assert.equal(orgAnalysisState(token,scope).text,'화면을 떠난 동안 끝난 결과');
 assert.equal(writes,4);
});
