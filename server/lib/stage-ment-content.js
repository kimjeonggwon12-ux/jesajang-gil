import {AwsClient} from 'aws4fetch';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {STAGE_MENT_MANIFEST} from '../content/stage-ment-manifest.js';
import {STAGE_MENT_STEPS} from '../../shared/stage-ment.mjs';
const MAX_PACKED=4*1024*1024,MAX_UNPACKED=12*1024*1024;
const sha=data=>createHash('sha256').update(data).digest('hex');
export function decodeStageMentBook(data,manifest=STAGE_MENT_MANIFEST){
 if(data.byteLength>MAX_PACKED||data.byteLength!==manifest.bytes||sha(data)!==manifest.sha256)throw Error('stage_ment_integrity');
 const raw=gunzipSync(data,{maxOutputLength:MAX_UNPACKED});if(raw.length!==manifest.unpackedBytes)throw Error('stage_ment_size');
 const book=JSON.parse(raw.toString('utf8')),ids=new Set();
 if(book.schema!==1||book.source?.sha256!==manifest.sourceSha256||book.chapters?.length!==8||!Array.isArray(book.manual))throw Error('stage_ment_schema');
 for(const chapter of book.chapters)for(const section of chapter.sections)for(const entry of section.entries){
  if(ids.has(entry.id)||!new RegExp('^'+chapter.id+'-\\d{3}$').test(entry.id)||entry.section!==section.id||entry.stages?.length!==4)throw Error('stage_ment_entry');
  for(let i=0;i<4;i++)if(entry.stages[i].key!==STAGE_MENT_STEPS[i]||!entry.stages[i].paragraphs?.length)throw Error('stage_ment_steps');
  ids.add(entry.id);
 }
 if(ids.size!==manifest.entries||book.stats?.entries!==manifest.entries)throw Error('stage_ment_count');
 return book;
}
async function readObject(){
 if(process.env.SCJ_STAGE_MENT_LOCAL_FILE){
  if(process.env.NODE_ENV==='production')throw Error('stage_ment_local_production');
  const filename=process.env.SCJ_STAGE_MENT_LOCAL_FILE,stat=await lstat(filename);
  if(!path.isAbsolute(filename)||!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077)||stat.size>MAX_PACKED)throw Error('stage_ment_local_file');
  return readFile(filename);
 }
 const account=process.env.R2_PRIVATE_ACCOUNT_ID||process.env.R2_ACCOUNT_ID,bucket=process.env.R2_PRIVATE_BUCKET,key=process.env.R2_PRIVATE_ACCESS_KEY_ID,secret=process.env.R2_PRIVATE_SECRET_ACCESS_KEY;
 if(!account||!bucket||!key||!secret||bucket===process.env.R2_BUCKET)throw Error('stage_ment_storage');
 const client=new AwsClient({accessKeyId:key,secretAccessKey:secret,service:'s3',region:'auto',retries:0});
 const response=await client.fetch(`https://${account}.r2.cloudflarestorage.com/${bucket}/${STAGE_MENT_MANIFEST.objectKey}`,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok||Number(response.headers.get('content-length'))>MAX_PACKED)throw Error('stage_ment_fetch');
 const chunks=[];let size=0;
 for await(const chunk of response.body){size+=chunk.byteLength;if(size>MAX_PACKED)throw Error('stage_ment_large');chunks.push(chunk);}
 return Buffer.concat(chunks);
}
let pending;
export function loadStageMentBook(){
 if(!pending)pending=readObject().then(data=>decodeStageMentBook(data)).catch(error=>{pending=null;throw error;});
 return pending;
}
