import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {normId} from '../server/lib/util.js';

const source=readFileSync(new URL('../server/lib/pilot.js',import.meta.url),'utf8')
 .replace(/^import .*;\n/gm,'').replace(/export /g,'').replace('default {getPilotAdmin,savePilotAdmin};','({getPilotAdmin,savePilotAdmin,pilotSite,isPilotOperator});');
const routingSource=readFileSync(new URL('../server/lib/pilot-routing.js',import.meta.url),'utf8')
 .replace(/^import .*;\n/gm,'').replace(/export /g,'')+'\n({pilotSession});';
function harness(actor={nid:'9900000000990'},members=['00990000-00991'],{manager,refreshedAdmins=actor?.admins,autoSite='A'}={}){
 const calls=[],owner='9900000000990';
 const database={
  rpc:(name,args)=>{
   calls.push({name,args});
   if(name==='site_pilot_search_assignable')return {rows:members.map(memberId=>({memberId,selected:false})),total:members.length};
   if(name==='site_pilot_route')return {site:autoSite};
   return {ok:true,version:2};
  },
  from:table=>{const chain={select:()=>chain,eq:()=>chain,order:()=>chain,single:async()=>({enabled:false,version:1}),limit:async()=>[],neq:async()=>({count:0})};return chain;},
 };
 class AccessError extends Error {
  constructor(message,status=403){super(message);this.status=status;}
 }
 const api=vm.runInNewContext(source,{
  process:{env:{TEACHERSQUARE_PILOT_MANAGER_ID:manager,PILOT_ROUTING_ENABLED:'1'}},db:()=>database,run:async x=>x,normId,
  systemOwnerNid:()=>owner,isSystemOwner:id=>normId(id)===owner,
  requireActor:()=>{if(!actor)throw Error('로그인 필요');return actor;},AccessError,
  sensitiveActor:async()=>({actorNid:actor.nid,actorId:actor.nid,actorState:{admins:refreshedAdmins}}),
 });
 const routing=vm.runInNewContext(routingSource,{
  ...api,pilotEnabled:()=>true,AccessError,Headers,Response,URL,
  tokenInfo:()=>({nid:actor?.nid,expiresAt:Math.floor(Date.now()/1000)+60}),
  authenticateRequest:async()=>({actor}),
 });
 const session=(body={},cookie='')=>routing.pilotSession(new Request('https://review.example/api/pilot-session',{
  method:'POST',headers:{origin:'https://review.example',cookie},body:JSON.stringify({token:'local-fixture',...body}),
 }));
 return {api,calls,session};
}
const change=(targetIds,extra={})=>({operation:'assign',targetIds,expectedVersion:1,reason:'관리자 검증',confirmed:true,...extra});

test('명단에서 받은 하이픈·선행 0 번호를 배정과 해제에 그대로 사용해도 같은 정규 번호로 저장한다',async()=>{
 const {api,calls}=harness(),list=await api.getPilotAdmin({});
 for(const operation of ['assign','remove'])assert.equal((await api.savePilotAdmin(change(list.users.rows.map(p=>p.memberId),{operation}))).ok,true);
 const writes=calls.filter(x=>x.name==='site_pilot_apply');assert.equal(writes.length,2);
 for(const c of writes)assert.deepEqual(Array.from(c.args.p.targetIds),['99000000991']);
});
test('숫자 형식과 공백/하이픈 형식의 중복 대상은 한 명으로 처리한다',async()=>{
 const {api,calls}=harness();assert.equal((await api.savePilotAdmin(change(['0099000000991',' 00990000-00991 ','99000000991']))).ok,true);
 assert.deepEqual(Array.from(calls.at(-1).args.p.targetIds),['99000000991']);
});
test('잘못된 문자·길이·영 번호·빈 사유는 DB 저장 전에 거절한다',async()=>{
 for(const id of ['abc0099000000991','00990000/00991','00990000<script>00991','0000000000000','12','9'.repeat(41),991,null]){
  const {api,calls}=harness();assert.ok((await api.savePilotAdmin(change([id]))).error);assert.equal(calls.length,0);
 }
 const {api,calls}=harness();assert.ok((await api.savePilotAdmin(change(['00990000-00991'],{reason:'  '}))).error);assert.equal(calls.length,0);
});
test('책임자 자신·다른 관리자·손님은 번호 형식과 무관하게 배정 경계를 넘지 못한다',async()=>{
 const {api,calls}=harness();assert.match((await api.savePilotAdmin(change(['099000000-00990']))).error,/책임자/);assert.equal(calls.length,0);
 for(const actor of [null,{nid:'9900000000993'},{nid:'9900000000990',guest:true}]){
  const h=harness(actor);await assert.rejects(h.api.savePilotAdmin(change(['00990000-00991'])));assert.equal(h.calls.length,0);
 }
});

const managerId='99000000991';
const manager={nid:managerId,admins:[{id:1}]};
const managerConfig={manager:'00990000-00991'};

test('지정 운영자는 관리 목록을 보고 본인 B 배정부터 시범 시작과 전체 복귀까지 저장할 수 있다',async()=>{
 const {api,calls}=harness(manager,undefined,managerConfig);
 assert.equal((await api.getPilotAdmin({})).users.rows[0].assignable,true);
 for(const operation of ['assign','remove','start','stop']){
  const ids=['assign','remove'].includes(operation)?['00990000-00991']:[];
  assert.equal((await api.savePilotAdmin(change(ids,{operation}))).ok,true);
 }
 const writes=calls.filter(c=>c.name==='site_pilot_apply');
 assert.equal(writes.length,4);
 for(const c of writes)assert.deepEqual(Array.from(c.args.p.operatorIds),[managerId]);
});

test('명단에서 빠진 지정 계정과 다른 관리자는 운영 권한을 얻지 못한다',async()=>{
 for(const actor of [{...manager,admins:[]},{...manager,nid:'99000000992'},{...manager,guest:true}]){
  const h=harness(actor,undefined,managerConfig);
  await assert.rejects(h.api.getPilotAdmin({}));
  await assert.rejects(h.api.savePilotAdmin(change([],{operation:'stop'})));
  assert.equal((await h.session({ownerView:'B'})).status,403);
  assert.equal(h.calls.length,0);
 }
 const revoked=harness(manager,undefined,{...managerConfig,refreshedAdmins:[]});
 await assert.rejects(revoked.api.savePilotAdmin(change([],{operation:'stop'})),/권한이 바뀌었어요/);
 assert.equal(revoked.calls.length,0);
});

test('지정 운영자의 자동 분기는 배정을 따르고 개인 A/B 선택은 다른 사용자에게 적용되지 않는다',async()=>{
 const h=harness(manager,undefined,managerConfig);
 assert.equal((await (await h.session()).json()).site,'A');
 for(const ownerView of ['A','B']){
  const switched=await h.session({ownerView});
  assert.equal((await switched.json()).site,ownerView);
  const cookie=switched.headers.getSetCookie().find(x=>x.startsWith('ts_pilot_owner_view=')).split(';')[0];
  assert.equal((await (await h.session({},cookie)).json()).site,ownerView);
  const other=harness({...manager,nid:'99000000992'},undefined,managerConfig);
  assert.equal((await (await other.session({},cookie)).json()).site,'A');
 }
 assert.equal((await harness(manager,undefined,{...managerConfig,autoSite:'B'}).api.pilotSite(manager)).site,'B');
});
