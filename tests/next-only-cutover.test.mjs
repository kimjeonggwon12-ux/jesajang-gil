import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import actions,{pilotSite,canManagePilot} from '../server/lib/pilot.js';
import {pilotSession,routeForToken} from '../server/lib/pilot-routing.js';
import {LEGACY_ENTRIES,resolveLegacyEntry} from '../next-app/lib/legacy-entry.mjs';
import {legacyFiles,nextManifest} from '../tools/prepare-next-legacy.mjs';
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('배정·개인 A 선택·환경 설정과 무관하게 모든 화면 선택은 B이고 DB 배정 쓰기는 종료한다',async()=>{
 process.env.PILOT_ROUTING_ENABLED='1';process.env.PILOT_FORCE_A='1';
 for(const actor of [null,{nid:'9900000001'},{nid:'9900000002',guest:true},{nid:'9900000003',eduOnly:true}])assert.equal((await pilotSite(actor,'A')).site,'B');
 assert.equal(canManagePilot('9900000001',true),false);
 assert.equal((await routeForToken('old-token',new Headers({cookie:'ts_pilot_owner_view=9900000001:A'}),'A')).site,'B');
 assert.deepEqual(await actions.getPilotAdmin({}),{retired:true,site:'B',routingEnabled:false});
 await assert.rejects(actions.savePilotAdmin({operation:'stop'}),e=>e.status===409);
 delete process.env.PILOT_FORCE_A;delete process.env.PILOT_ROUTING_ENABLED;
});
test('옛 A 탭 호환 응답은 B 이동을 알리고 화면 쿠키만 만료시키며 로그인·기기 저장소는 건드리지 않는다',async()=>{
 const req=body=>new Request('https://example.test/api/pilot-session',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json'},body:JSON.stringify(body)});
 const r=await pilotSession(req({token:'old-token',ownerView:'A'}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{site:'B',enabled:true,canManage:false,retired:true});
 const cookies=r.headers.getSetCookie();assert.equal(cookies.length,2);assert.ok(cookies.every(c=>/Max-Age=0/.test(c)&&/Secure/.test(c)));assert.equal(r.headers.get('Clear-Site-Data'),null);
 const cross=await pilotSession(new Request('https://example.test/api/pilot-session',{method:'POST',headers:{origin:'https://other.test'},body:'{}'}));assert.equal(cross.status,403);
 assert.equal((await pilotSession(req({ownerView:'invalid'}))).status,400);
});
test('옛 앱·관리자·Podo 주소는 실제 Next 화면으로 연결하고 초대/출석 식별자를 보존한다',()=>{
 for(const name of ['podo-admin.html','podo-connect.html','podo-home.html','podo-splash.html'])assert.ok(LEGACY_ENTRIES[name]);
 assert.equal(resolveLegacyEntry('/app.html','','#admin').href,'/admin');
 assert.equal(resolveLegacyEntry('/app.html','','#room=ABCD-EF12').href,'/rooms?code=ABCDEF12');
 for(const prefix of ['MT','RS','CH'])assert.equal(resolveLegacyEntry('/app.html','',`#attend=${prefix}990001`).href,`/attend?meeting=${prefix}990001`);
 assert.equal(resolveLegacyEntry('/feedback-room.html','?tab=history').href,'/coaching/history?view=records');
});
test('어느 기존 경로에서 발급한 초대·출석 해시도 저장소/인증요청 없이 새 주소로 연결한다',()=>{
 const script=source('next-app/worker/pilot-bridge.js');
 for(const hash of ['#room=ABCD-EF12','#attend=MT990001','#attend=RS990001','#attend=CH990001','#room=invalid']){
  const got=[],events={},location={hash,pathname:'/activities',replace:s=>got.push(s)};
  vm.runInNewContext(script,{window:{addEventListener:(n,f)=>events[n]=f},location,encodeURIComponent});
  assert.equal(got.length,hash==='#room=invalid'?0:1);assert.ok(got.every(s=>s.startsWith('/rooms?code=')||s.startsWith('/attend?meeting=')));assert.ok(events.hashchange);
 }
 assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage|location.reload/);
});
test('A 실행 HTML·선택 UI·서버 파일 읽기를 제거하고 독립 자료·설치 앱 식별자는 유지한다',()=>{
 const names=['app.html','home.html','activity-room.html','admin.html','admin-home.html','calendar-admin.html','calendar-room.html','plaza-room.html','connect-room.html','connect-admin.html','district-dashboard.html','district-leader-view.html','edu-dashboard.html','teacher-profile.html','study-room.html','feedback-room.html','podo-admin.html','podo-connect.html','podo-home.html','podo-splash.html'];
 for(const f of names)assert.equal(existsSync(new URL('../'+f,import.meta.url)),false,f);
 assert.ok(legacyFiles.includes('display.html'));assert.ok(names.every(f=>!legacyFiles.includes(f)));
  for(const file of ['coach-slides.js','podo-ui.js','podo-ui.css','tw.css','shared/pilot-paths.mjs'])assert.equal(existsSync(new URL('../'+file,import.meta.url)),false,file);
  for(const file of ['coach-slides.js','podo-ui.js','podo-ui.css','tw.css','roster-excel.js'])assert.equal(legacyFiles.includes(file),false,file);
  assert.doesNotMatch(source('next-app/app/layout.tsx'),/PILOT_PAGES|PILOT_LEGACY|data-pilot-mode|data-pilot-paths/);
 assert.doesNotMatch(source('next-app/proxy.ts'),/routeForToken|pilot-page|PILOT_ROUTING_ENABLED/);
 assert.doesNotMatch(source('next-app/next.config.mjs'),/\.\.\/\*\.html/);
 assert.doesNotMatch(source('next-app/app/api/pilot-page/route.ts'),/readFile/);assert.match(source('next-app/app/api/pilot-page/route.ts'),/410/);
 assert.doesNotMatch(source('next-app/components/AccountSettings.tsx'),/admin\/pilot/);
 assert.deepEqual(JSON.parse(source('vercel.json')).redirects,[]);
 const m=nextManifest({icons:[{src:'icon.png'}]});assert.equal(m.id,'/app.html');assert.equal(m.scope,'/');assert.equal(m.start_url,'/');
});
test('워커 교체는 자기 정적 캐시만 정리하고 기존 창과 계정/초안을 초기화하지 않는다',async()=>{
 const events={},removed=[],cache={addAll:async()=>{}},self={location:{origin:'https://example.test'},addEventListener:(n,f)=>events[n]=f,skipWaiting(){},clients:{claim:async()=>{},navigate(){throw Error('active input must survive');}}};
 vm.runInNewContext(source('next-app/worker/service-worker.js'),{self,caches:{keys:async()=>['kko-teacher-v1','kko-teacher-next-v2','kko-teacher-next-v3','unrelated-cache'],delete:async k=>removed.push(k),open:async()=>cache},URL,setTimeout,clearTimeout,Map,Date,Response});
 let work;events.activate({waitUntil:p=>work=p});await work;assert.deepEqual(removed,['kko-teacher-v1','kko-teacher-next-v2']);
 assert.doesNotMatch(source('next-app/worker/service-worker.js'),/localStorage|sessionStorage|Clear-Site-Data|indexedDB\.deleteDatabase/);
});
