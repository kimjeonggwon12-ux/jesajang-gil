import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAppPaths,normalizeBasePath} from '../shared/app-path.mjs';
import {nextManifest,scopedWorker} from '../tools/prepare-next-legacy.mjs';
import {preparationRequest,drainServer} from '../ops/self-hosting/server.mjs';
const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
function storage(){const rows=new Map();return {get length(){return rows.size;},key:i=>[...rows.keys()][i]??null,getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k),clear:()=>rows.clear()};}
test('기존 루트와 /teachers 빌드는 내부 경로만 구분하고 외부 주소·초대 매개변수는 보존한다',()=>{
 const root=createAppPaths(),app=createAppPaths('/teachers');
 for(const p of ['/','/api','/rooms?code=ABCDEF12','/app.html#attend=RS990001'])assert.equal(root.path(p),p);
 assert.equal(app.path('/api'),'/teachers/api');assert.equal(app.path('/teachers/api'),'/teachers/api');
 assert.equal(app.path('/app.html#attend=RS990001'),'/teachers/app.html#attend=RS990001');
 for(const p of ['https://files.example.test/file','//cdn.example.test/file','data:image/png,abc','blob:example','#section'])assert.equal(app.path(p),p);
 assert.equal(app.relative('/teachers/activities'),'/activities');assert.equal(app.relative('/teachers'),'/');assert.equal(app.relative('/teachers-other'),'/teachers-other');
 for(const bad of ['/','teachers','//teachers','/teachers/','/../teachers','/teachers?x=1','/Teachers'])assert.throws(()=>normalizeBasePath(bad));
});
test('같은 출처의 다른 프로그램과 이전 루트의 로그인·초안을 읽거나 지우지 않는다',()=>{
 const actual=storage(),root=createAppPaths().storage(actual),teachers=createAppPaths('/teachers').storage(actual),zion=createAppPaths('/zion').storage(actual);
 root.setItem('pd_tk_v1','old-root-token');root.setItem('ts_rp_drafts_990001','old-root-draft');
 teachers.setItem('pd_tk_v1','teachers-token');teachers.setItem('ts_rp_drafts_990001','teachers-draft');zion.setItem('pd_tk_v1','zion-token');
 assert.equal(teachers.length,2);assert.equal(teachers.key(1),'ts_rp_drafts_990001');assert.equal(teachers.getItem('pd_tk_v1'),'teachers-token');
 teachers.removeItem('pd_tk_v1');assert.equal(zion.getItem('pd_tk_v1'),'zion-token');
 teachers.clear();assert.equal(teachers.length,0);assert.equal(root.getItem('pd_tk_v1'),'old-root-token');assert.equal(root.getItem('ts_rp_drafts_990001'),'old-root-draft');assert.equal(zion.length,1);
});
test('설치 앱·초대 스크립트·워커 캐시와 알림은 자기 프로그램 경로 안에서 동작한다',async()=>{
 const m=nextManifest({icons:[{src:'icon.png'}]},'/teachers');assert.equal(m.id,'/teachers/app.html');assert.equal(m.scope,'/teachers/');assert.equal(m.start_url,'/teachers/');assert.equal(m.icons[0].src,'/teachers/icon.png');
 const got=[],location={hash:'#room=ABCD-EF12',replace:x=>got.push(x)};
 vm.runInNewContext(scopedWorker(source('next-app/worker/pilot-bridge.js'),'/teachers'),{window:{addEventListener(){}},location,encodeURIComponent});assert.deepEqual(got,['/teachers/rooms?code=ABCDEF12']);
 const events={},removed=[],prefix='kko-teacher-%2Fteachers-',self={location:{origin:'https://edu.example.test'},addEventListener:(n,f)=>events[n]=f,clients:{claim:async()=>{}},skipWaiting(){}};
 vm.runInNewContext(scopedWorker(source('next-app/worker/service-worker.js'),'/teachers'),{self,caches:{keys:async()=>[prefix+'next-v2',prefix+'next-v3','kko-teacher-next-v3','zion-cache'],delete:async k=>removed.push(k)},URL,Map,Date,Response,setTimeout,clearTimeout});
 let work;events.activate({waitUntil:p=>work=p});await work;assert.deepEqual(removed,[prefix+'next-v2']);
 let touched=false;events.fetch({request:new Request('https://edu.example.test/zion/'),respondWith:()=>touched=true});assert.equal(touched,false);
 events.fetch({request:new Request('https://edu.example.test/teachers/api'),respondWith:()=>touched=true});assert.equal(touched,false);
});
test('준비 모드는 모든 API·웹훅·저장 요청을 차단하며 모드를 잘못 지정하면 중단한다',()=>{
 for(const base of ['', '/teachers'])for(const api of ['/api','/api/tg','/api/backup-health'])for(const method of ['GET','POST','HEAD','OPTIONS'])assert.equal(preparationRequest(method,base+api,'1',base),true);
 assert.equal(preparationRequest('POST','/teachers/activities','1','/teachers'),true);
 assert.equal(preparationRequest('GET','/teachers/activities','1','/teachers'),false);
 assert.equal(preparationRequest('POST','/teachers/api','0','/teachers'),false);
 assert.throws(()=>preparationRequest('GET','/','invalid'));
});
test('서버 종료는 진행 중 요청과 응답 뒤 작업이 끝난 후 앱을 닫는다',async()=>{
 const steps=[];let finishRequest,finishBackground;
 const request=new Promise(r=>finishRequest=r),background=new Promise(r=>finishBackground=r);
 const server={close:callback=>{steps.push('stop-accepting');request.then(()=>callback());},closeIdleConnections:()=>steps.push('idle-closed')};
 const done=drainServer(server,()=>{steps.push('wait-background');return background;},async()=>steps.push('app-closed'),1000);
 await Promise.resolve();assert.equal(steps.includes('wait-background'),false);finishRequest();await new Promise(r=>setImmediate(r));assert.equal(steps.includes('app-closed'),false);
 finishBackground();await done;assert.deepEqual(steps,['stop-accepting','idle-closed','wait-background','app-closed']);
});


test('자체 서버 요청 통계는 성공을 집계하고 느린 요청만 진단하며 개인정보를 남기지 않는다',async()=>{
 const {EventEmitter}=await import('node:events');const {createRequestMetrics}=await import('../ops/self-hosting/request-metrics.mjs');
 const rows=[];let now=0;const loop={max:40e6,enable(){},disable(){},reset(){}};
 const m=createRequestMetrics({write:r=>rows.push(r),clock:()=>now,wall:()=>0,loop});
 const req={method:'POST',url:'/api?token=private-token',headers:{authorization:'private-key'},body:{name:'private-person',pin:'private-pin'}};
 const a=new EventEmitter();a.statusCode=200;m.track(req,a,'/api');now=35;a.emit('finish');a.emit('close');assert.equal(rows.length,0);
 const b=new EventEmitter();b.statusCode=200;m.track(req,b,'/api');now+=2500;b.emit('finish');
 assert.equal(rows.length,1);assert.equal(rows[0].ms,2500);m.flush();assert.equal(rows[1].rows[0].count,2);assert.equal(rows[1].rows[0].aborted,0);
 assert(!JSON.stringify(rows).includes('private-'));m.close();
});
test('실패·연결 종료는 중복 집계하지 않고 느린 이벤트 루프도 개인정보 없이 기록한다',async()=>{
 const {EventEmitter}=await import('node:events');const {createRequestMetrics}=await import('../ops/self-hosting/request-metrics.mjs');
 const rows=[];let now=0,disabled=false;const loop={max:35e9,enable(){},disable(){disabled=true;},reset(){}};
 const m=createRequestMetrics({write:r=>rows.push(r),clock:()=>now,wall:()=>0,loop});
 const a=new EventEmitter();a.statusCode=503;m.track({method:'GET'},a,'/_scj/health');now=45;a.emit('finish');a.emit('close');
 const b=new EventEmitter();b.statusCode=200;m.track({method:'SECRET'},b,'/a-private-path?name=person');now=70;b.emit('close');b.emit('finish');m.close();m.close();
 assert.equal(rows.length,3);assert.equal(rows[0].status,503);assert.equal(rows[1].method,'OTHER');assert.equal(rows[1].outcome,'aborted');assert.equal(rows[2].eventLoopMaxMs,35000);assert.equal(rows[2].active,0);assert.equal(rows[2].rows.reduce((n,r)=>n+r.count,0),2);assert(disabled);
 assert(!JSON.stringify(rows).includes('a-private-path'));assert(!JSON.stringify(rows).includes('SECRET'));
});
test('진단 출력 장애는 응답을 실패시키거나 종료를 방해하지 않는다',async()=>{
 const {EventEmitter}=await import('node:events');const {createRequestMetrics}=await import('../ops/self-hosting/request-metrics.mjs');
 const m=createRequestMetrics({write(){throw Error('sink unavailable');},loop:{max:0,enable(){},disable(){},reset(){}}});const res=new EventEmitter();res.statusCode=503;m.track({method:'POST'},res,'/api');assert.doesNotThrow(()=>res.emit('finish'));assert.doesNotThrow(()=>m.close());
});
