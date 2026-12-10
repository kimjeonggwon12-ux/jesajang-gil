// 기존 관리자 백업 계약을 비공개 R2에 연결한다. 사진·첨부·Restic 경로는 접근하지 않는다.
import {AwsClient} from 'aws4fetch';
import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';

const MAX_FILE=64*1024*1024, ROOT='teachersquare/production/app-encrypted/';
const filename=/^backup-\d{8}-\d{6}(?:-(?:\d{3}-)?[a-f0-9-]{36})?\.json\.gz$/;
const reject=(status=503)=>Object.assign(new Error('백업 저장소 요청을 확인하지 못했어요.'),{statusCode:String(status)});
function relative(value){
 if(typeof value!=='string'||!value||value.length>240||!/^[_A-Za-z0-9][A-Za-z0-9_.\/-]*$/.test(value)||value.split('/').some(x=>!x||x==='.'||x==='..'))throw reject(400);
 return value;
}
const xmlText=value=>value.replace(/&(?:amp|lt|gt|quot|apos);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"})[x]);
const tag=(xml,name)=>{const value=xml.match(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>'));return value?xmlText(value[1]):'';};
export function readBackupR2Config(raw){
 let c;try{c=JSON.parse(raw);}catch{throw reject();}
 if(!/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(c.endpoint||'')||c.bucket!=='teacher-square-server-backups'||c.prefix!==ROOT||c.private!==true||![c.accessKeyId,c.secretAccessKey].every(x=>typeof x==='string'&&x.length>=16&&!/\s/.test(x)))throw reject();
 if(!/^[a-f0-9]{64}$/.test(c.encryptionKey||'')||!/^[a-f0-9]{64}$/.test(c.downloadSecret||'')||c.downloadBase!=='https://edu.scjthomas.kr/teachers/_backup/download')throw reject();
 return c;
}
export function createR2BackupStorage(config,{fetch:transport=globalThis.fetch}={}){
 const c=readBackupR2Config(JSON.stringify(config));
 const signer=new AwsClient({accessKeyId:c.accessKeyId,secretAccessKey:c.secretAccessKey,service:'s3',region:'auto',retries:0});
 const url=(name='')=>new URL(c.endpoint+'/'+c.bucket+(name?'/'+c.prefix+relative(name).split('/').map(encodeURIComponent).join('/'):''));
 async function send(target,options={}){
  const signed=await signer.sign(target,{...options});
  return transport(signed,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
 }
 const result=async task=>{try{return {data:await task(),error:null};}catch(e){return {data:null,error:{message:'백업 저장소 요청 실패',statusCode:String(e.statusCode||503)}};}};
 async function check(response){if(!response.ok){void response.body?.cancel().catch(()=>{});throw reject(response.status);}return response;}
 async function list(directory='',options={}){
  if(directory)relative(directory);
  const prefix=c.prefix+(directory?directory+'/':'');let continuation='',items=[];const seen=new Set();
  for(let page=0;page<20;page++){
   const request=url();request.searchParams.set('list-type','2');request.searchParams.set('prefix',prefix);request.searchParams.set('max-keys','1000');
   if(continuation)request.searchParams.set('continuation-token',continuation);
   const response=await check(await send(request)),text=await response.text();
   if(text.length>8*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(text)||!text.includes('<ListBucketResult'))throw reject();
   for(const match of text.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)){
    const key=tag(match[1],'Key'),size=Number(tag(match[1],'Size')),at=tag(match[1],'LastModified');
    if(!key.startsWith(prefix)||!Number.isSafeInteger(size)||size<33||!Number.isFinite(Date.parse(at)))throw reject();
    const name=key.slice(prefix.length);relative(name);
    if(!name.includes('/')&&(!options.search||name.includes(options.search)))items.push({id:key,name,metadata:{size:size-33},created_at:at,updated_at:at});
   }
   if(tag(text,'IsTruncated')!=='true'){
    items.sort((a,b)=>(options.sortBy?.order==='asc'?1:-1)*a.name.localeCompare(b.name));
    const offset=options.offset??0,limit=options.limit??100;
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>1000)throw reject(400);
    return items.slice(offset,offset+limit);
   }
   continuation=tag(text,'NextContinuationToken');if(!continuation||seen.has(continuation))throw reject();seen.add(continuation);
  }
  throw reject();
 }
 const bucket={
  list:(directory,options)=>result(()=>list(directory,options)),
  download:name=>result(async()=>{
   const response=await check(await send(url(name))),size=Number(response.headers.get('content-length'));
   if(!Number.isSafeInteger(size)||size<33||size>MAX_FILE+33){void response.body?.cancel().catch(()=>{});throw reject();}
   const bytes=Buffer.from(await response.arrayBuffer());if(bytes.byteLength!==size||bytes.subarray(0,5).toString()!=='TSBK1')throw reject();
   const decipher=createDecipheriv('aes-256-gcm',Buffer.from(c.encryptionKey,'hex'),bytes.subarray(5,17));decipher.setAuthTag(bytes.subarray(17,33));
   return new Blob([Buffer.concat([decipher.update(bytes.subarray(33)),decipher.final()])]);
  }),
  upload:(name,bytes,options={})=>result(async()=>{
   relative(name);if(options.upsert!==false||!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_FILE)throw reject(400);
   const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(c.encryptionKey,'hex'),nonce),encrypted=Buffer.concat([cipher.update(bytes),cipher.final()]),payload=Buffer.concat([Buffer.from('TSBK1'),nonce,cipher.getAuthTag(),encrypted]);
   const response=await check(await send(url(name),{method:'PUT',body:payload,headers:{'Content-Type':'application/octet-stream','Content-Length':String(payload.length),'Cache-Control':'private, no-store','If-None-Match':'*'}}));
   void response.body?.cancel().catch(()=>{});return {path:name};
  }),
  remove:names=>result(async()=>{
   if(!Array.isArray(names)||!names.length||names.length>100||names.some(name=>!filename.test(name)))throw reject(400);
   for(const name of names){const response=await check(await send(url(name),{method:'DELETE'}));void response.body?.cancel().catch(()=>{});}
   return names.map(name=>({name}));
  }),
  createSignedUrl:(name,seconds,options={})=>result(async()=>{
   if(!filename.test(name)||!Number.isInteger(seconds)||seconds<1||seconds>600)throw reject(400);
   const response=await check(await send(url(name),{method:'HEAD'}));void response.body?.cancel().catch(()=>{});
   const payload=Buffer.from(JSON.stringify({name,exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url'),signature=createHmac('sha256',c.downloadSecret).update(payload).digest('base64url');
   const target=new URL(c.downloadBase);target.searchParams.set('token',payload+'.'+signature);return {signedUrl:target.href};
  }),
 };
 return {storage:{
  getBucket:name=>result(async()=>{if(name!=='backups')throw reject(400);const response=await check(await send(url(),{method:'HEAD'}));void response.body?.cancel().catch(()=>{});return {id:name,public:false};}),
  createBucket:()=>result(async()=>{throw reject(403);}),
  from:name=>{if(name!=='backups')throw reject(400);return bucket;},
 }};
}
