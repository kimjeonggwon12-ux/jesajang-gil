import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,randomBytes} from 'node:crypto';
import {createRecoveryHandler,openRecoveryEnvelope,RECOVERY_KEYS} from '../ops/self-hosting/key-recovery/bridge.mjs';
import {SOURCE_KEYS} from '../ops/self-hosting/config-check.mjs';
import {prepareRecovery,receiveRecovery} from '../ops/self-hosting/key-recovery/prepare.mjs';
import {makeNodeHandler} from '../ops/self-hosting/key-recovery/node-handler.mjs';
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,lstatSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
const pair=generateKeyPairSync('rsa',{modulusLength:3072,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
const now=1800000000,host='fictional-recovery-edu-thomas.vercel.app',proof=randomBytes(32).toString('base64url');
const config={operationId:'a'.repeat(32),projectId:'prj_fictional',proofSha256:createHash('sha256').update(proof).digest('hex'),recipientPublicKey:pair.publicKey,createdAt:now-1,expiresAt:now+600};
const env={VERCEL_ENV:'production',VERCEL_PROJECT_ID:config.projectId,VERCEL_URL:host,
 ...Object.fromEntries(RECOVERY_KEYS.map(k=>[k,'fictional-original-'+k])),UNRELATED_SECRET:'fictional-never-export'};
const request=(body={operationId:config.operationId,proof},url='https://'+host+'/api/migration-key-recovery',headers={'content-type':'application/json'})=>new Request(url,{method:'POST',headers,body:JSON.stringify(body)});
const make=(e=env,c=config)=>createRecoveryHandler(c,{env:e,now:()=>now});

test('암호화한 허용 설정만 고정 수신자가 복구하고 값·증명·기타 환경은 응답에 노출하지 않는다',async()=>{
 assert.deepEqual(RECOVERY_KEYS,SOURCE_KEYS);
 const response=await make()(request());assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
 const text=await response.text();assert(!text.includes(env.AUTH_SIGNING_KEY));assert(!text.includes(proof));assert(!text.includes(env.UNRELATED_SECRET));
 const e=JSON.parse(text),result=openRecoveryEnvelope(e,pair.privateKey,config,host,now);
 assert.deepEqual(result.values,Object.fromEntries(RECOVERY_KEYS.map(k=>[k,env[k]])));assert.deepEqual(result.missing,[]);
 const second=await (await make()(request())).json();assert.notEqual(e.iv,second.iv);assert.notEqual(e.ciphertext,second.ciphertext);
});
test('잘못된 증명·수신자 삽입·출처·운영 주소·다른 프로젝트/환경·만료·큰 본문은 반출하지 않는다',async()=>{
 const cases=[
  [make(),request({operationId:config.operationId,proof:'x'.repeat(43)})],
  [make(),request({operationId:config.operationId,proof,recipientPublicKey:pair.publicKey})],
  [make(),request(undefined,undefined,{'content-type':'application/json',origin:'https://untrusted.invalid'})],
  [make(),request(undefined,'https://jesajang-gil.vercel.app/api/migration-key-recovery')],
  [make(),request(undefined,'https://another.vercel.app/api/migration-key-recovery')],
  [make(),request(undefined,'https://'+host+'/api/migration-key-recovery?key=x')],
  [make({...env,VERCEL_ENV:'preview'}),request()],
  [make({...env,VERCEL_PROJECT_ID:'prj_other'}),request()],
  [make(env,{...config,expiresAt:now-1}),request()],
  [make(),request({operationId:config.operationId,proof:'x'.repeat(800)})],
  [make(),new Request('https://'+host+'/api/migration-key-recovery')],
 ];
 for(const [handler,req] of cases){const res=await handler(req);assert.equal(res.status,404);assert.equal(await res.text(),'');}
 const res=await make({...env,AUTH_SIGNING_KEY:''})(request());assert.equal(res.status,503);assert.equal(await res.text(),'');
});
test('다른 후보·작업·만료·수신키·내용 변조는 복호화하지 않고 원본 특수문자와 빈 값은 보존한다',async()=>{
 const values={...env,AUTH_SIGNING_KEY:'fictional-$HASH-#-\n-"-\\',EDU_EXCUSED_EXPORT_NIDS:''};delete values.EDU_MGMT_ENABLED;
 const e=await (await make(values)(request())).json();const got=openRecoveryEnvelope(e,pair.privateKey,config,host,now);
 assert.equal(got.values.AUTH_SIGNING_KEY,values.AUTH_SIGNING_KEY);assert.equal(got.values.EDU_EXCUSED_EXPORT_NIDS,'');assert.deepEqual(got.missing,['EDU_MGMT_ENABLED']);
 const changes=[{...e,operationId:'b'.repeat(32)},{...e,deploymentHost:'other.vercel.app'},{...e,createdAt:now+80},{...e,expiresAt:now+700},
  {...e,ciphertext:(e.ciphertext[0]==='A'?'B':'A')+e.ciphertext.slice(1)},{...e,recipientSha256:'0'.repeat(64)}];
 for(const changed of changes)assert.throws(()=>openRecoveryEnvelope(changed,pair.privateKey,config,host,now),/봉투/);
 assert.throws(()=>openRecoveryEnvelope(e,pair.privateKey,config,host,config.expiresAt),/봉투/);
 assert.throws(()=>openRecoveryEnvelope(e,pair.privateKey,config,'other.vercel.app',now),/봉투/);
 assert.throws(()=>openRecoveryEnvelope(e,pair.publicKey,config,host,now),/봉투/);
});
test('업로드 폴더에는 수신 개인키·증명 원문이 없고 수신 파일은 비공개·새 파일로만 기록한다',async()=>{
 const parent=mkdtempSync(path.join(tmpdir(),'teacher-recovery-')),root=path.join(parent,'new');
 try{
  prepareRecovery(root,{projectId:config.projectId,orgId:'team_fictional',projectName:'fictional'},now-1);
  const receiver=path.join(root,'receiver'),cfg=JSON.parse(readFileSync(path.join(receiver,'public.json'),'utf8'));
  const req=JSON.parse(readFileSync(path.join(receiver,'request.private.json'),'utf8'));
  function files(p){return readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(p,e.name)):[path.join(p,e.name)]);}
  const upload=files(path.join(root,'deployment')).map(p=>readFileSync(p,'utf8')).join('\n');
  assert(!upload.includes(req.proof));assert(!upload.includes('BEGIN PRIVATE KEY'));
  assert.equal(lstatSync(path.join(receiver,'recipient.private.pem')).mode&0o777,0o600);
  const response=await createRecoveryHandler(cfg,{env,now:()=>now})(request(req)),e=await response.json();
  const filename=path.join(receiver,'envelope.json');writeFileSync(filename,JSON.stringify(e),{mode:0o600});
  const result=receiveRecovery(root,filename,host,now);assert.equal(result.ok,true);
  const output=path.join(receiver,'recovered-original.private.json'),before=readFileSync(output,'utf8');
  assert.equal(JSON.parse(before).AUTH_SIGNING_KEY,env.AUTH_SIGNING_KEY);assert.equal(lstatSync(output).mode&0o777,0o600);
  assert.throws(()=>receiveRecovery(root,filename,host,now));assert.equal(readFileSync(output,'utf8'),before);
  assert.throws(()=>prepareRecovery(root,{projectId:config.projectId,orgId:'team_fictional'},now));
 }finally{rmSync(parent,{recursive:true,force:true});}
});
test('실제 Node 함수 입력 스트림에서도 암호화 응답을 받고 오류는 원문 없이 거절한다',async()=>{
 const req=Readable.from([JSON.stringify({operationId:config.operationId,proof})]);Object.assign(req,{method:'POST',url:'/api/migration-key-recovery',headers:{host,'content-type':'application/json'}});
 const res={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(value){this.body=value;}};
 await makeNodeHandler(config,{env,now:()=>now})(req,res);assert.equal(res.statusCode,200);
 const got=openRecoveryEnvelope(JSON.parse(res.body.toString()),pair.privateKey,config,host,now);assert.equal(got.values.AUTH_SIGNING_KEY,env.AUTH_SIGNING_KEY);
});
