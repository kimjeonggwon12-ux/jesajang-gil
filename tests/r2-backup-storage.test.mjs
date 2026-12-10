import test from 'node:test';import assert from 'node:assert/strict';import {gzipSync} from 'node:zlib';
import {createR2BackupStorage,readBackupR2Config} from '../server/lib/r2-backup-storage.js';
import {saveVerifiedBackup,inspectBackups} from '../server/lib/backup-storage.js';
const config={endpoint:'https://'+'a'.repeat(32)+'.r2.cloudflarestorage.com',bucket:'teacher-square-server-backups',prefix:'teachersquare/production/app-encrypted/',private:true,accessKeyId:'fixture-key-123456789',secretAccessKey:'fixture-secret-123456789',encryptionKey:'b'.repeat(64),downloadSecret:'c'.repeat(64),downloadBase:'https://edu.scjthomas.kr/teachers/_backup/download'};
function fixture(){
 const files=new Map(),calls=[];let corrupt=false;
 const fetch=async(request,options)=>{
  assert.equal(options.redirect,'error');const url=new URL(request.url),p=url.pathname.slice(('/'+config.bucket+'/').length);calls.push({method:request.method,path:p});
  assert.equal(url.origin,config.endpoint);assert.equal(url.pathname.split('/')[1],config.bucket);
  if(request.method==='HEAD'&&url.pathname==='/'+config.bucket)return new Response(null,{status:200});
  if(url.searchParams.get('list-type')==='2'){
   const prefix=url.searchParams.get('prefix');assert(prefix.startsWith(config.prefix));const contents=[...files].filter(([name])=>name.startsWith(prefix)).map(([name,b])=>`<Contents><Key>${name}</Key><Size>${b.length}</Size><LastModified>2026-12-11T00:00:00.000Z</LastModified></Contents>`).join('');
   return new Response('<ListBucketResult>'+contents+'<IsTruncated>false</IsTruncated></ListBucketResult>');
  }
  assert(p.startsWith(config.prefix));
  if(request.method==='PUT'){assert.equal(request.headers.get('if-none-match'),'*');if(files.has(p))return new Response(null,{status:412});const bytes=Buffer.from(await request.arrayBuffer());assert.equal(Number(request.headers.get('content-length')),bytes.length);files.set(p,bytes);return new Response(null,{status:200});}
  if(request.method==='DELETE'){files.delete(p);return new Response(null,{status:204});}
  const b=files.get(p);if(!b)return new Response(null,{status:404});if(request.method==='HEAD')return new Response(null,{headers:{'content-length':String(b.length)}});
  return new Response(corrupt&&p.endsWith('.json.gz')?Buffer.alloc(b.length):b,{headers:{'content-length':String(b.length)}});
 };
 return {client:createR2BackupStorage(config,{fetch}),files,calls,corrupt:()=>{corrupt=true;}};
}
test('R2에서 백업 저장·완료 기록·SHA·목록·서명 다운로드 계약을 유지한다',async()=>{
 const f=fixture(),now=()=>new Date(),takenAt='2026-12-11 07:30:00';const bytes=gzipSync(Buffer.from(JSON.stringify({takenAt,counts:{teachers:1},data:{teachers:[{id:'synthetic'}]}})));
 const made=await saveVerifiedBackup(f.client,async()=>({bytes,counts:{teachers:1},takenAt}),async()=>{},now);assert(made.verified);
 const status=await inspectBackups(f.client);assert.equal(status.health.state,'healthy');assert.equal(status.rows.length,1);
 const store=f.client.storage.from('backups');assert.equal((await store.upload(made.name,bytes,{upsert:false})).error.statusCode,'412');
 const signed=await store.createSignedUrl(made.name,600,{download:made.name});assert(signed.data.signedUrl.startsWith(config.downloadBase+'?token='));assert(!signed.data.signedUrl.includes(config.encryptionKey));assert([...f.files.values()].every(b=>b.subarray(0,5).toString()==='TSBK1'));
 const listed=await store.list('_monitor',{search:'.result.json',limit:1});assert.equal(listed.data.length,1);
 assert.equal((await store.remove([made.name])).error,null);assert.equal((await inspectBackups(f.client)).health.state,'file_missing');
});
test('백업 파일 내용이 바뀌면 실패 기록을 남기고 성공으로 처리하지 않는다',async()=>{
 const f=fixture();f.corrupt();const takenAt='2026-12-11',bytes=gzipSync(Buffer.from(JSON.stringify({takenAt,counts:{teachers:0},data:{teachers:[]}})));
 await assert.rejects(saveVerifiedBackup(f.client,async()=>({bytes,counts:{teachers:0},takenAt})),/읽기 실패|내용 불일치/);assert([...f.files.keys()].some(k=>k.endsWith('.failed.json')));assert.equal((await inspectBackups(f.client)).health.state,'failed');
});
test('다른 버킷·경로 이탈·덮어쓰기·감시 파일 삭제를 거절한다',async()=>{
 assert.throws(()=>readBackupR2Config(JSON.stringify({...config,prefix:'teachersquare/production/repository/'})));
 const f=fixture(),s=f.client.storage.from('backups');assert.throws(()=>f.client.storage.from('photos'));
 assert((await s.download('../repository/key')).error);assert((await s.upload('x',Buffer.from('x'),{upsert:true})).error);assert((await s.remove(['_monitor/record.json'])).error);assert.equal(f.calls.length,0);
});
