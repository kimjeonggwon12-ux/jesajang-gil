import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {STATUS_TOOLS_PATH} from '../next-app/lib/classic-navigation.mjs';
import {isPilotPage,PILOT_PAGES} from '../shared/pilot-paths.mjs';
const source=readFileSync(new URL('../next-app/worker/pilot-bridge.js',import.meta.url),'utf8');
// 실제 브라우저 결과와 구분하는 이벤트 계약 검사. 로그인 전환/오래 열린 폼/오류를 재현한다.
function harness({site='B',token='',reply={enabled:true,site:'common'},status=200,pathname='/',search='',hash='',pilotMode,pilotPaths}={}){
 const events={},store=new Map(token?[['pd_tk_v1',token]]:[]),nodes=new Map(),state={reloads:0,confirms:0,calls:0,reply,status};
 const node=()=>({style:{},setAttribute(){},remove(){nodes.delete(this.id);},append(){},appendChild(){}});
 const document={currentScript:{dataset:{site,pilotMode,pilotPaths}},documentElement:{setAttribute(){},removeAttribute(){}},head:node(),body:{append(n){nodes.set(n.id,n);}},getElementById:id=>nodes.get(id),createElement:node,addEventListener:(name,fn)=>{events[name]=fn;}};
 const window={addEventListener:(name,fn)=>{events[name]=fn;}};
 const location={pathname,hash,replace(value){state.destination=value;},search,href:`http://127.0.0.1:58444${pathname}${search}`,origin:'http://127.0.0.1:58444',reload(){state.reloads++;},assign(value){state.destination=value;}};
 vm.runInNewContext(source,{window,document,location,localStorage:{getItem:k=>store.get(k)||null,removeItem:k=>store.delete(k)},fetch:async()=>{state.calls++;return {status:state.status,ok:state.status<400,json:async()=>state.reply};},URL,Date,confirm:()=>{state.confirms++;return false;}});
 return {state,events,store,nodes,location,settle:()=>new Promise(resolve=>setImmediate(resolve))};
}
test('첫 로그인으로 A 배정 시 불필요한 작성 취소 확인 없이 새 화면을 연다',async()=>{const h=harness();await h.settle();h.events.input();h.store.set('pd_tk_v1','signed-login');h.state.reply={enabled:true,site:'A'};h.events['ts-session-change']();await h.settle();assert.equal(h.state.reloads,1);assert.equal(h.state.confirms,0);});
test('오래 열린 B 작성 중 A 복귀는 입력을 확인 없이 버리지 않는다',async()=>{const h=harness({token:'signed-login',reply:{enabled:true,site:'B'}});await h.settle();h.events.input();h.state.reply={enabled:true,site:'A'};h.events['ts-session-change']();await h.settle();assert.equal(h.state.reloads,0);assert.equal(h.state.confirms,1);});
test('배정 서버 실패는 화면 위 오류로 막고 임의 그룹으로 계속하지 않는다',async()=>{const h=harness({token:'signed-login',status:503});await h.settle();assert.ok(h.nodes.has('pilot-entry-error'));assert.equal(h.state.reloads,0);});
test('만료된 로그인은 브라우저 표를 지우고 다시 입장한다',async()=>{const h=harness({token:'expired',status:401});await h.settle();assert.equal(h.store.has('pd_tk_v1'),false);assert.equal(h.state.reloads,1);});
test('배정 기능 비활성은 화면 이동을 강제하지 않으며 반복 타이머도 만들지 않는다',async()=>{const h=harness({token:'signed-login',reply:{enabled:false,site:'B'}});await h.settle();assert.equal(h.state.reloads,0);assert.equal(h.state.calls,1);assert.doesNotMatch(source,/setInterval/);});

test('삭제된 센터 경로는 A 배정에서도 분기 요청이나 새로고침을 하지 않는다',async()=>{const h=harness({token:'signed-login',reply:{enabled:true,site:'A'},pathname:'/centers',pilotPaths:'/ /activities /admin/edu-report'});await h.settle();assert.equal(h.state.calls,0);assert.equal(h.state.reloads,0);});

test('공통 현황 보조 화면은 양쪽 배정을 유지하고 이전 현황 링크만 해당 분기로 연다',async()=>{
 for(const site of ['A','B']){
  const view=harness({token:'signed-login',reply:{enabled:true,site},pathname:STATUS_TOOLS_PATH,pilotPaths:PILOT_PAGES.join(' ')});
  await view.settle();
  assert.equal(view.state.calls,1);
  assert.equal(view.state.reloads,0);
  const href=view.location.origin+'/status?view=activity';
  let intercepted=false;
  view.events.click({button:0,target:{closest:()=>({href,hasAttribute:()=>false})},preventDefault:()=>{intercepted=true;},stopImmediatePropagation(){}});
  assert.equal(intercepted,true);
  assert.equal(view.state.destination,href);
 }
});

test('공통 현황에서 명시한 부서 명단만 양쪽 배정과 관계없이 공통 화면을 유지한다',async()=>{
 const directory='?'+new URLSearchParams({dept:'청년회',view:'directory',from:'status-tools'});
 const direct='?'+new URLSearchParams({dept:'청년회',view:'directory'});
 for(const group of ['A','B'])for(const [pathname,search,routed] of [
  ['/members',directory,false],['/members',direct,true],['/members','?view=directory&from=status-tools',true],
  ['/members','?dept=청년회&from=status-tools',true],['/members','',true],['/admin',directory,true],
 ]){
  assert.equal(isPilotPage(pathname,new URLSearchParams(search)),routed);
  const h=harness({token:'signed-login',reply:{enabled:true,site:group},pathname,search,pilotPaths:PILOT_PAGES.join(' ')});
  await h.settle();
  assert.equal(h.state.reloads,routed&&group==='A'?1:0,`${group} ${pathname}${search}`);
 }
});

test('인쇄한 출석 QR은 현재 화면·배정에 관계없이 출석 전용 주소를 연다',async()=>{
 for(const site of ['A','B']){
  const h=harness({site,pathname:'/admin/education',hash:'#attend=CH2048'});
  await h.settle();
  assert.equal(h.state.destination,'/attend?meeting=CH2048');
  assert.equal(h.state.calls,0);
 }
});
test('분기를 사용하지 않는 화면에서도 같은 페이지의 출석 QR 이동을 처리한다',async()=>{
 const h=harness({pathname:'/admin/attendance',pilotMode:'links-only'});
 h.location.hash='#admin';h.events.hashchange();
 assert.equal(h.state.destination,undefined);
 h.location.hash='#attend=RS1100';h.events.hashchange();
 assert.equal(h.state.destination,'/attend?meeting=RS1100');
 assert.equal(h.state.calls,0);
});
