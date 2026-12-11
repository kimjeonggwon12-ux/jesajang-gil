import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {loadRuntimeSettings} from '../ops/self-hosting/runtime-preload.mjs';
import {createReadOnlyReviewFetch} from '../ops/self-hosting/read-only-review.mjs';
const loader=fileURLToPath(new URL('../ops/self-hosting/runtime-preload.mjs',import.meta.url));
test('실행 JSON은 키의 줄바꿈·특수문자를 보존하고 공개 파일·링크·실행 제어 변수는 거절한다',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'teacher-runtime-')),file=path.join(root,'runtime.json'),env={};
 try{
  const value={AUTH_SIGNING_KEY:'fictional-$HOME-#-\n-"-\\',SCJ_PREPARATION_MODE:'0',NEXT_PUBLIC_APP_BASE_PATH:'/teachers'};
  writeFileSync(file,JSON.stringify(value),{mode:0o600});loadRuntimeSettings(file,env);assert.deepEqual(env,value);
  const link=path.join(root,'link.json');symlinkSync(file,link);assert.throws(()=>loadRuntimeSettings(link,{}));
  chmodSync(file,0o644);assert.throws(()=>loadRuntimeSettings(file,{}));chmodSync(file,0o600);
  for(const bad of [{...value,NODE_OPTIONS:'--require=untrusted'},{...value,HOME:'/untrusted'},{...value,AUTH_SIGNING_KEY:null}]){writeFileSync(file,JSON.stringify(bad));const clean={};assert.throws(()=>loadRuntimeSettings(file,clean));assert.deepEqual(clean,{});}
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('Node 선행 로더는 앱 경로 모듈이 평가되기 전에 설정을 적용한다',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'teacher-preload-')),file=path.join(root,'runtime.json');
 try{
  writeFileSync(file,JSON.stringify({NEXT_PUBLIC_APP_BASE_PATH:'/teachers',AUTH_SIGNING_KEY:'fictional-line\n'}),{mode:0o600});
  const module=new URL('../shared/app-path.mjs',import.meta.url).href;
  const code=`import {APP_BASE_PATH} from ${JSON.stringify(module)};console.log(JSON.stringify({path:APP_BASE_PATH,newline:process.env.AUTH_SIGNING_KEY.endsWith('\\n')}));`;
  const child=spawnSync(process.execPath,['--import',loader,'--input-type=module','-e',code],{env:{...process.env,SCJ_RUNTIME_CONFIG:file,NEXT_PUBLIC_APP_BASE_PATH:''},encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);assert.deepEqual(JSON.parse(child.stdout),{path:'/teachers',newline:true});
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('실제 데이터 대조는 지정 조회만 허용하고 DB 변경·보고·AI 생성·저장소 쓰기를 전송 전에 막는다',async()=>{
 const log=[],sent=[],account='b'.repeat(32),env={DATABASE_API_URL:'https://edu.scjthomas.kr/teachers/_db',DATABASE_API_KEY:'fictional-db',
  SCJ_READ_ONLY_RPCS:JSON.stringify(['member_info','roster_counts']),R2_ACCOUNT_ID:account,R2_BUCKET:'fictional-images'};
 const check=createReadOnlyReviewFetch(env,async(req,options)=>{sent.push({method:req.method,redirect:options.redirect});return new Response('{}');},x=>log.push(x));
 for(const [url,method] of [
  [env.DATABASE_API_URL+'/rest/v1/teachers?select=nid','GET'],[env.DATABASE_API_URL+'/rest/v1/rpc/roster_counts','POST'],
  ['https://'+account+'.r2.cloudflarestorage.com/fictional-images/probe','HEAD'],['https://api.telegram.org/botfictional-secret/getMe','GET'],
 ])await check(url,{method});
 for(const [url,method] of [
  [env.DATABASE_API_URL+'/rest/v1/teachers','POST'],[env.DATABASE_API_URL+'/rest/v1/teachers','PATCH'],
  [env.DATABASE_API_URL+'/rest/v1/rpc/cohort_set_attendance','POST'],[env.DATABASE_API_URL+'/rest/v1/rpc/bump_app_visit','GET'],
  ['https://api.telegram.org/botfictional-secret/sendMessage','POST'],['https://generativelanguage.googleapis.com/v1beta/models/fictional:generateContent','POST'],
  ['https://'+account+'.r2.cloudflarestorage.com/fictional-images/probe','DELETE'],['https://untrusted.invalid/','GET'],
 ])await assert.rejects(()=>check(url,{method}),/읽기 전용/);
 assert.equal(sent.length,4);assert.ok(sent.every(x=>x.redirect==='error'));assert.equal(log.filter(x=>!x.allowed).length,8);
 assert.doesNotMatch(JSON.stringify(log),/fictional-secret|select=nid|Authorization/);
 assert.throws(()=>createReadOnlyReviewFetch({...env,SCJ_READ_ONLY_RPCS:'["cohort_set_attendance"]'},()=>{}));
 assert.throws(()=>createReadOnlyReviewFetch({...env,DATABASE_API_URL:'fictional-secret-invalid-url'},()=>{}),e=>!e.message.includes('fictional-secret'));
});
