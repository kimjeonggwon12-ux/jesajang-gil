import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {encId,decId} from '../server/lib/idref.js';
import {signAccessScope} from '../server/lib/auth.js';

const keys=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','AUTH_SIGNING_KEY','DATABASE_API_URL','DATABASE_API_KEY','DATABASE_API_SOCKET'];
const legacyKey='legacy-fixture-service-key',databaseKey='dedicated-fixture-database-key';
const freshDb=()=>import('../server/lib/db.js?test='+randomUUID());
const freshStorage=()=>import('../server/lib/backup-client.js?test='+randomUUID());
// 공유 검증의 외부 통신 차단은 유지한다. 이 시험이 만든 두 서버에만 실제 HTTP를 보낸다.
function fixtureFetch(origins){
 return async(input,init)=>{
  const request=new Request(input,init),url=new URL(request.url);
  assert.equal(url.hostname,'127.0.0.1');assert(origins.has(url.origin),'시험 서버 밖 통신 거절');
  const body=request.body?Buffer.from(await request.arrayBuffer()):null;
  return new Promise((resolve,reject)=>{
   const sent=http.request(url,{method:request.method,headers:Object.fromEntries(request.headers)},async res=>{
    try{
     const chunks=[];for await(const chunk of res)chunks.push(chunk);
     if(request.redirect==='error'&&res.statusCode>=300&&res.statusCode<400)throw new TypeError('redirect disallowed');
     resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers}));
    }catch(error){reject(error);}
   });
   sent.on('error',reject);sent.end(body);
  });
 };
}
async function fixture(work){
 const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]])),savedFetch=globalThis.fetch,old=[],data=[];let mode='ok',legacyUrl;
 const serve=(list,isData)=>http.createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  list.push({url:req.url,method:req.method,headers:req.headers,body:Buffer.concat(chunks).toString()});
  res.setHeader('Content-Type','application/json');
  if(isData&&mode==='failure'){res.writeHead(503);res.end(JSON.stringify({message:'fixture unavailable'}));return;}
  if(isData&&mode==='redirect'){res.writeHead(307,{Location:legacyUrl+'/unexpected-key-transfer'});res.end();return;}
  if(req.url.startsWith('/storage/v1/bucket/'))res.end(JSON.stringify({id:'backups',name:'backups',public:false}));
  else if(req.url.startsWith('/storage/v1/object/sign/'))res.end(JSON.stringify({signedURL:'/object/sign/backups/probe.json?token=fixture'}));
  else if(req.url.startsWith('/storage/v1/object/'))res.end(JSON.stringify({Key:'backups/probe.json',Id:'fixture'}));
  else if(req.url.includes('/rpc/'))res.end(JSON.stringify({total:7}));
  else res.end(JSON.stringify([{nid:'99000000001'}]));
 });
 const legacy=serve(old,false),database=serve(data,true);
 for(const server of [legacy,database])await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 legacyUrl='http://127.0.0.1:'+legacy.address().port;
 const apiUrl='http://127.0.0.1:'+database.address().port+'/teachers/_db';
 globalThis.fetch=fixtureFetch(new Set([new URL(legacyUrl).origin,new URL(apiUrl).origin]));
 for(const key of keys)delete process.env[key];
 Object.assign(process.env,{SUPABASE_URL:legacyUrl,SUPABASE_SERVICE_ROLE_KEY:legacyKey,AUTH_SIGNING_KEY:'fixture-auth-signing-key-'.repeat(3)});
 try{await work({old,data,legacyUrl,apiUrl,setMode:v=>{mode=v;},dedicated:()=>Object.assign(process.env,{DATABASE_API_URL:apiUrl,DATABASE_API_KEY:databaseKey})});}
 finally{
  globalThis.fetch=savedFetch;
  for(const key of keys){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}
  for(const server of [legacy,database]){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 }
}

test('별도 설정이 없으면 기존 DB·백업 저장소 접속을 그대로 유지한다',async()=>fixture(async f=>{
 const {db}=await freshDb(),{backupStorage}=await freshStorage();
 assert.equal((await db().from('teachers').select('nid')).data[0].nid,'99000000001');
 assert.equal((await backupStorage().storage.getBucket('backups')).data.public,false);
 assert.equal(f.data.length,0);assert.equal(f.old.length,2);
 assert(f.old.every(r=>r.headers.apikey===legacyKey&&r.headers.authorization==='Bearer '+legacyKey));
}));

test('새 DB 조회·RPC와 기존 Storage 업로드·다운로드 서명을 실제 HTTP에서 분리한다',async()=>fixture(async f=>{
 const masked=encId('99000000001'),signature=signAccessScope({nid:'99000000001'});f.dedicated();
 const {db}=await freshDb(),{backupStorage}=await freshStorage();
 assert.equal((await db().from('teachers').select('nid').limit(1)).data[0].nid,'99000000001');
 assert.equal((await db().rpc('fixture_read',{p:7})).data.total,7);
 const storage=backupStorage();assert.equal((await storage.storage.getBucket('backups')).data.public,false);
 assert.equal((await storage.storage.from('backups').upload('probe.json',Buffer.from('{}'),{contentType:'application/json',upsert:false})).error,null);
 const signed=await storage.storage.from('backups').createSignedUrl('probe.json',600,{download:true});assert.equal(signed.error,null);assert(signed.data.signedUrl.startsWith(f.legacyUrl+'/storage/v1/'));
 assert.equal(f.data.length,2);assert(f.data.every(r=>r.url.startsWith('/teachers/_db/rest/v1/')&&r.headers.apikey===databaseKey&&r.headers.authorization==='Bearer '+databaseKey));
 assert(f.old.every(r=>r.url.startsWith('/storage/v1/')&&r.headers.apikey===legacyKey&&r.headers.authorization==='Bearer '+legacyKey));
 assert.equal(process.env.SUPABASE_SERVICE_ROLE_KEY,legacyKey);assert.equal(encId('99000000001'),masked);assert.equal(decId(masked),'99000000001');assert.equal(signAccessScope({nid:'99000000001'}),signature);
}));

test('DB 접속 설정을 반쪽만 넣으면 기존 DB로 우회하지 않고 요청 전에 거절한다',async()=>fixture(async f=>{
 for(const values of [{DATABASE_API_URL:f.apiUrl},{DATABASE_API_KEY:databaseKey}]){
  delete process.env.DATABASE_API_URL;delete process.env.DATABASE_API_KEY;Object.assign(process.env,values);
  const {db}=await freshDb();assert.throws(db,/함께 설정/);
 }
 assert.equal(f.old.length+f.data.length,0);
}));

test('원격 평문 주소·URL 내 인증값·잘못된 REST 기준 주소를 거절한다',async()=>fixture(async f=>{
 for(const url of ['http://outside.invalid/teachers/_db','https://user:secret@data.invalid','https://data.invalid?key=fixture','https://data.invalid#fixture','https://data.invalid/rest/v1','file:///tmp/database']){
  Object.assign(process.env,{DATABASE_API_URL:url,DATABASE_API_KEY:databaseKey});const {db}=await freshDb();assert.throws(db,/주소/);
 }
 assert.equal(f.old.length+f.data.length,0);
}));

test('새 DB 저장 실패는 한 번만 시도하고 이전 DB에 저장하지 않는다',async()=>fixture(async f=>{
 f.dedicated();f.setMode('failure');const {db}=await freshDb();
 const result=await db().from('teachers').insert({nid:'99000000001'});assert.equal(result.status,503);assert(result.error);
 assert.equal(f.data.length,1);assert.equal(f.old.length,0);
}));

test('DB의 다른 주소 리다이렉트를 따라가며 키를 보내지 않는다',async()=>fixture(async f=>{
 f.dedicated();f.setMode('redirect');const {db}=await freshDb();const result=await db().from('teachers').insert({nid:'99000000001'});
 assert(result.error);assert.equal(f.data.length,1);assert.equal(f.old.length,0);
}));

test('새 DB 클라이언트로 Storage를 잘못 호출하면 네트워크 전달 전에 막는다',async()=>fixture(async f=>{
 f.dedicated();const {db}=await freshDb();const result=await db().storage.getBucket('backups');assert(result.error);
 assert.equal(f.data.length+f.old.length,0);
}));

test('Unix 소켓 DB 연결에서도 기존 Storage는 HTTP로 따로 호출한다',async()=>fixture(async f=>{
 const dir=await mkdtemp('/tmp/scj-db-split-'),socket=dir+'/db.sock',received=[];
 const server=http.createServer((req,res)=>{received.push(req.url);res.setHeader('Content-Type','application/json');res.end(JSON.stringify([{nid:'99000000001'}]));});
 await new Promise(resolve=>server.listen(socket,resolve));
 try{
  Object.assign(process.env,{DATABASE_API_URL:'http://postgrest.internal',DATABASE_API_KEY:databaseKey,DATABASE_API_SOCKET:socket});
  const {db}=await freshDb(),{backupStorage}=await freshStorage();assert.equal((await db().from('teachers').select('nid')).data[0].nid,'99000000001');
  assert.equal((await backupStorage().storage.getBucket('backups')).data.public,false);
  assert.equal(received.length,1);assert(received[0].startsWith('/teachers?'));assert.equal(f.old.length,1);assert(f.old[0].url.startsWith('/storage/v1/'));
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
}));
