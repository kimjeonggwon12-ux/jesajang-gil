// 관리자가 직접 실행하는 일회성 외부 연동 검사. 웹/예약 진입점으로 사용하지 않는다.
import {readFileSync} from 'node:fs';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {AwsClient} from 'aws4fetch';
import {db,run} from '../../../server/lib/db.js';
import {storeImage,storedSize} from '../../../server/lib/images.js';
import {uploadRoomFile,uploadRoomPhoto,readyAttachment,attachmentId} from '../../../server/lib/room-attachments.js';

const input=JSON.parse(readFileSync('/run/check/input.json','utf8'));
assert.equal(process.env.SUPABASE_URL,'http://postgrest.internal');
assert.equal(process.env.DATABASE_API_SOCKET,'/run/data-api/postgrest.sock');
assert.match(input.runId,/^[a-f0-9]{32}$/);
assert(!Object.entries(process.env).some(([k,v])=>v&&/BOT_TOKEN|GEMINI|OPENAI|AUTH_SIGNING|TEACHERSQUARE_CRON/.test(k)));
assert.equal(process.env.R2_BUCKET,'teacher-square-images');
assert.equal(process.env.R2_PRIVATE_BUCKET,'teacher-square-private');
const probe=await run(db().rpc('scj_review_probe'));
assert.equal(probe.runId,input.runId);assert.equal(probe.isolated,true);
assert.match(probe.database,/^teachers_app_verify_/);
const [target]=await run(db().from('targets').select('target_id').eq('creator_nid',input.memberId).limit(1));
assert(target,'기존 가상 검증 계정의 섭외자가 필요합니다.');
const body={targetId:target.target_id},actor={nid:input.memberId};
const before=await run(db().from('room_attachments').select('id').eq('target_id',body.targetId).eq('uploader_nid',actor.nid));
const originalFetch=globalThis.fetch,created=new Map(),ids=new Set(),checks=[];
const host=process.env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com';
const prefix='_server-connection-check/'+randomUUID();
const sha=b=>createHash('sha256').update(b).digest('hex');
const client=privateBucket=>new AwsClient({service:'s3',region:'auto',retries:0,
 accessKeyId:process.env[privateBucket?'R2_PRIVATE_ACCESS_KEY_ID':'R2_ACCESS_KEY_ID'],
 secretAccessKey:process.env[privateBucket?'R2_PRIVATE_SECRET_ACCESS_KEY':'R2_SECRET_ACCESS_KEY']});
const clients={public:client(false),private:client(true)};
globalThis.fetch=(request,options)=>{
 const u=new URL(typeof request==='string'||request instanceof URL?request:request.url);
 const method=(options?.method||request.method||'GET').toUpperCase();
 if(u.hostname===host&&method==='PUT'){
  const [bucket,...parts]=decodeURIComponent(u.pathname.slice(1)).split('/'),key=parts.join('/');
  assert(bucket===process.env.R2_BUCKET?key.startsWith(prefix+'/'):bucket===process.env.R2_PRIVATE_BUCKET&&/^room-private\/[0-9a-f-]{36}\//.test(key));
  created.set(bucket+'/'+key,{bucket,key});
  if(bucket===process.env.R2_PRIVATE_BUCKET)ids.add(parts[1]);
 }
 return originalFetch(request,{...options,signal:AbortSignal.timeout(45000)});
};
const signed=async(bucket,key,method='GET')=>clients[bucket===process.env.R2_BUCKET?'public':'private'].fetch('https://'+host+'/'+bucket+'/'+key,{method});
const matches=async(bucket,key,bytes)=>{const response=await signed(bucket,key);assert.equal(response.status,200);assert.equal(sha(Buffer.from(await response.arrayBuffer())),sha(bytes));};
let stage='start',failed=false,cleanupError=false;
try{
 stage='public-photo';
 // 사람이 없는 무작위 픽셀로 실제 사본 생성 조건(64KiB 이상)을 충족한다.
 const photo=await sharp(randomBytes(1600*1000*3),{raw:{width:1600,height:1000,channels:3}}).png().toBuffer();
 const url=await storeImage('data:image/png;base64,'+photo.toString('base64'),prefix);
 assert(url.startsWith(process.env.R2_PUBLIC_BASE+'/'));assert.equal(await storedSize(url),photo.length);
 const publicPhoto=await originalFetch(url,{headers:{Origin:'https://edu.scjthomas.kr'},signal:AbortSignal.timeout(30000)});assert.equal(publicPhoto.status,200);assert.equal(publicPhoto.headers.get('access-control-allow-origin'),'https://edu.scjthomas.kr');assert.equal(sha(Buffer.from(await publicPhoto.arrayBuffer())),sha(photo));
 const oldOrigin=await originalFetch(url,{headers:{Origin:'https://jesajang-gil.vercel.app'},signal:AbortSignal.timeout(30000)});assert.equal(oldOrigin.status,200);assert.equal(oldOrigin.headers.get('access-control-allow-origin'),'https://jesajang-gil.vercel.app');await oldOrigin.body?.cancel();
 assert([...created.values()].filter(x=>x.bucket===process.env.R2_BUCKET&&/\.w(?:320|960)\.webp$/.test(x.key)).length===2);
 checks.push('public-photo-original-and-size','public-photo-two-variants-uploaded','public-old-and-new-origin-cors');
 stage='private-inline-file';
 const pdf=Buffer.from('%PDF-1.4\n% connection probe without personal data\n%%EOF\n');
 const file=await uploadRoomFile({...body,fileName:'connection-check.pdf',data:pdf.toString('base64')},actor);
 const id=attachmentId(file.url);ids.add(id);const row=await readyAttachment(file.url,body,actor,'file');
 await matches(process.env.R2_PRIVATE_BUCKET,row.object_key,pdf);checks.push('private-pdf-upload-db-ready-read-hash');
 const unsigned=await originalFetch('https://'+host+'/'+process.env.R2_PRIVATE_BUCKET+'/'+row.object_key,{signal:AbortSignal.timeout(30000)});
 assert([400,401,403].includes(unsigned.status));await unsigned.body?.cancel();checks.push('private-unsigned-access-denied');
 stage='private-photo';
 const photoRef=await uploadRoomPhoto('data:image/png;base64,'+photo.toString('base64'),body,actor);
 ids.add(attachmentId(photoRef));const photoRow=await readyAttachment(photoRef,body,actor,'photo');
 await matches(process.env.R2_PRIVATE_BUCKET,photoRow.object_key,photo);checks.push('private-photo-original-db-ready-read-hash');
 assert.equal(Object.keys(photoRow.variants).length,2);
 for(const variant of Object.values(photoRow.variants)){const r=await signed(process.env.R2_PRIVATE_BUCKET,variant.key);assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,variant.size);}
 checks.push('private-photo-variant-sizes');
 stage='private-presigned-file';
 const large=Buffer.concat([pdf,Buffer.alloc(4*1024*1024,32)]);
 const pending=await uploadRoomFile({...body,fileName:'large-connection-check.pdf',size:large.length},actor);ids.add(attachmentId(pending.url));
 for(const origin of ['https://jesajang-gil.vercel.app','https://edu.scjthomas.kr']){
  const preflight=await originalFetch(pending.put,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'PUT','Access-Control-Request-Headers':'content-type'},signal:AbortSignal.timeout(30000)});
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),origin);
 }
 checks.push('old-and-new-origin-preflight');
 const rejected=await originalFetch(pending.put,{method:'OPTIONS',headers:{Origin:'https://unapproved.invalid','Access-Control-Request-Method':'PUT','Access-Control-Request-Headers':'content-type'},signal:AbortSignal.timeout(30000)});assert.equal(rejected.status,403);checks.push('unapproved-origin-denied');
 const put=await fetch(pending.put,{method:'PUT',headers:{...pending.headers,Origin:'https://edu.scjthomas.kr'},body:large});assert.equal(put.status,200);
 const final=await readyAttachment(pending.url,body,actor,'file');await matches(process.env.R2_PRIVATE_BUCKET,final.object_key,large);
 checks.push('presigned-upload-head-etag-copy-read-hash');
 for(const [name,url] of [['telegram','https://api.telegram.org'],['gemini','https://generativelanguage.googleapis.com']]){
  const r=await originalFetch(url,{method:'HEAD',signal:AbortSignal.timeout(20000)});assert(r.status>=200&&r.status<500);checks.push(name+'-tls-network-only');await r.body?.cancel();
 }
}catch(error){failed=true;console.error(JSON.stringify({ok:false,stage,errorType:error.name,code:error.code||null}));}
finally{
 for(const {bucket,key} of created.values())try{const response=await signed(bucket,key,'DELETE');assert([200,204].includes(response.status));const head=await signed(bucket,key,'HEAD');assert.equal(head.status,404);}catch{cleanupError=true;}
 if(ids.size)try{await run(db().from('room_attachments').delete().in('id',[...ids]).eq('target_id',body.targetId).eq('uploader_nid',actor.nid));}catch{cleanupError=true;}
 try{const after=await run(db().from('room_attachments').select('id').eq('target_id',body.targetId).eq('uploader_nid',actor.nid));assert.deepEqual(after.map(x=>x.id).sort(),before.map(x=>x.id).sort());}catch{cleanupError=true;}
 globalThis.fetch=originalFetch;
 console.log(JSON.stringify({ok:!failed&&!cleanupError,checks,createdObjectCount:created.size,temporaryAttachmentCount:ids.size,cleanupVerified:!cleanupError,productionDatabaseWrites:0,telegramMessagesSent:0,aiRequestsSent:0}));
 if(failed||cleanupError)process.exitCode=1;
}
