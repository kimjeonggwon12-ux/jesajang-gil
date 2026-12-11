// 격리 복원 DB 검증 전용. 운영에서는 활성화하지 않는다.
import {networkInterfaces} from 'node:os';
import {appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CRON_ACTIONS} from './auth.js';
export const isolatedReview=()=>process.env.SCJ_ISOLATED_REVIEW==='1';
export const reviewActionBlocked=action=>(isolatedReview()||process.env.SCJ_REMOTE_REVIEW==='1')&&CRON_ACTIONS.has(action);
export function validateReviewEnvironment(env=process.env,interfaces=networkInterfaces(),platform=process.platform){
 if(platform!=='linux'||Object.values(interfaces).flat().some(address=>address&&!address.internal))throw Error('외부 네트워크가 없는 Linux 검증 컨테이너가 필요해요.');
 if(env.SUPABASE_URL!=='http://postgrest.internal'||env.DATABASE_API_SOCKET!=='/run/data-api/postgrest.sock'||!/^[a-f0-9]{32}$/.test(env.SCJ_REVIEW_RUN_ID||''))throw Error('격리 DB 연결 설정을 확인하세요.');
 // 암호화/초대용 원본 키와 시험 DB JWT를 분리하되 동일한 지정 Unix 소켓만 쓴다.
 if(Boolean(env.DATABASE_API_URL)!==Boolean(env.DATABASE_API_KEY)||(env.DATABASE_API_URL&&env.DATABASE_API_URL!=='http://postgrest.internal'))throw Error('격리 검증에 별도 원격 DB 접속 설정을 넣지 마세요.');
 for(const [key,value] of Object.entries(env))if(value){
  if(/R2_|GEMINI|OPENAI|VERCEL/.test(key))throw Error('검증 컨테이너에 운영 외부 연동 설정을 넣지 마세요.');
  if(/BOT_TOKEN/.test(key)&&!value.startsWith('scj-review-'))throw Error('검증 전용 봇 값만 사용할 수 있어요.');
 }
}
export function checkReviewProbe(value,runId){
 if(!value||value.isolated!==true||value.runId!==runId||!/^teachers_app_verify_[a-z0-9_]+$/.test(value.database||''))throw Error('격리 복원 DB 표식을 확인하지 못했어요.');
 return value;
}
export function reviewFetch(record){
 let sequence=800000000;
 const allowed=new Set(['sendMessage','sendPhoto','sendDocument','sendMediaGroup','editMessageText','editMessageCaption','deleteMessage','answerCallbackQuery']);
 return async(input,init)=>{
  const request=new Request(input,init),url=new URL(request.url),method=url.pathname.split('/').at(-1);
  const telegram=url.protocol==='https:'&&url.hostname==='api.telegram.org'&&allowed.has(method);
  const bytes=Buffer.from(await request.arrayBuffer());
  record({at:new Date().toISOString(),kind:telegram?'telegram-mock':'blocked',operation:telegram?method:'external',payloadSha256:createHash('sha256').update(bytes).digest('hex'),delivered:false});
  if(!telegram)throw Error('격리 검증에서 외부 통신은 차단됩니다.');
  const make=()=>({message_id:++sequence,date:Math.floor(Date.now()/1000),chat:{id:-990001},isolatedReview:true});
  return new Response(JSON.stringify({ok:true,result:method==='sendMediaGroup'?[make()]:make(),isolatedReview:true,delivered:false}),{headers:{'Content-Type':'application/json'}});
 };
}
export function installReviewFetch(){
 const file=process.env.SCJ_REVIEW_EGRESS_LOG;
 if(file!=='/run/review/egress.jsonl')throw Error('검증 전용 기록 위치를 확인하세요.');
 globalThis.fetch=reviewFetch(event=>appendFileSync(file,JSON.stringify(event)+'\n',{mode:0o600}));
}
