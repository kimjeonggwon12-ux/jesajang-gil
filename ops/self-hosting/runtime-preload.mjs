// JSON의 원문을 쉘/줄 단위 환경 파일 변환 없이 Node 시작 전에 넣는다.
import {readFileSync,lstatSync,appendFileSync} from 'node:fs';
import path from 'node:path';
import {SOURCE_KEYS,RUNTIME_KEYS} from './config-check.mjs';
import {createReadOnlyReviewFetch} from './read-only-review.mjs';
const allowed=new Set([...SOURCE_KEYS,...RUNTIME_KEYS,'SUPABASE_URL','DATABASE_API_SOCKET','SCJ_LISTEN_SOCKET','SCJ_LISTEN_HOST','PORT',
 'SCJ_ISOLATED_REVIEW','SCJ_REVIEW_RUN_ID','SCJ_REVIEW_EGRESS_LOG','SCJ_READ_ONLY_REVIEW','SCJ_READ_ONLY_REVIEW_LOG','SCJ_READ_ONLY_RPCS']);
export function loadRuntimeSettings(filename,env=process.env){
 const s=lstatSync(filename);if(!path.isAbsolute(filename)||!s.isFile()||s.isSymbolicLink()||(s.mode&0o077)||s.size>128*1024)throw Error('실행 설정의 비공개 일반 파일을 확인하세요.');
 let values;try{values=JSON.parse(readFileSync(filename,'utf8').replace(/^\uFEFF/,''));}catch{throw Error('실행 설정 JSON을 확인하세요.');}
 if(!values||typeof values!=='object'||Array.isArray(values)||Object.entries(values).some(([k,v])=>!allowed.has(k)||typeof v!=='string'||v.includes('\0')))throw Error('허용된 실행 설정을 확인하세요.');
 for(const [k,v] of Object.entries(values))env[k]=v;
 return Object.keys(values);
}
if(process.env.SCJ_RUNTIME_CONFIG){
 loadRuntimeSettings(process.env.SCJ_RUNTIME_CONFIG);
 if(process.env.SCJ_READ_ONLY_REVIEW==='1'){
  if(process.env.SCJ_PREPARATION_MODE!=='0'||process.env.SCJ_ISOLATED_REVIEW||process.env.SCJ_READ_ONLY_REVIEW_LOG!=='/run/review/readonly-fetch.jsonl')throw Error('읽기 대조 실행 범위를 확인하세요.');
  globalThis.fetch=createReadOnlyReviewFetch(process.env,globalThis.fetch,event=>appendFileSync('/run/review/readonly-fetch.jsonl',JSON.stringify(event)+'\n',{mode:0o600}));
 }
}
