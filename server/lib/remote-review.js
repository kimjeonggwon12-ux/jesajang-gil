// Vercel 시험 후보 전용. 운영에서 활성화하지 않는다.
import {AccessError} from './request-context.js';
import {normId} from './util.js';

export const remoteReview=(env=process.env)=>env.SCJ_REMOTE_REVIEW==='1';
export function reviewBackupBucket(env=process.env){
 if(!remoteReview(env))return 'backups';
 if(!/^[a-f0-9]{32}$/.test(env.SCJ_REVIEW_RUN_ID||'')||env.SCJ_REVIEW_BACKUP_BUCKET!=='review-db-'+env.SCJ_REVIEW_RUN_ID)throw Error('시험 백업 보관함 설정을 확인하세요.');
 return env.SCJ_REVIEW_BACKUP_BUCKET;
}
export function validateRemoteReview(env=process.env){
 if(env.VERCEL_ENV!=='preview'||env.SCJ_ISOLATED_REVIEW||env.DATABASE_API_SOCKET||env.DATABASE_API_URL!=='https://edu.scjthomas.kr/teachers/_db'||!env.DATABASE_API_KEY)throw Error('시험 후보의 DB 연결 범위를 확인하세요.');
 const bucket=reviewBackupBucket(env),members=String(env.SCJ_REVIEW_MEMBER_IDS||'').split(',');
 if(members.length!==7||new Set(members).size!==7||members.some(id=>!/^99\d{11}$/.test(id))||!members.includes(env.TEACHERSQUARE_SYSTEM_OWNER_ID))throw Error('가상 검증 계정만 지정하세요.');
 const legacy=new URL(env.SUPABASE_URL);
 if(legacy.protocol!=='https:'||!legacy.hostname.endsWith('.supabase.co')||legacy.pathname!=='/'||legacy.search||legacy.hash||legacy.username||legacy.password||!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('기존 Storage 연결 설정을 확인하세요.');
 for(const [key,value] of Object.entries(env))if(value){
  if(/R2_|GEMINI|OPENAI/.test(key))throw Error('시험 후보에 실제 외부 연동 설정을 넣지 마세요.');
  if(/BOT_TOKEN/.test(key)&&!value.startsWith('scj-review-'))throw Error('시험용 봇 값만 사용할 수 있어요.');
 }
 return {bucket,members:new Set(members),legacy:legacy.origin,database:env.DATABASE_API_URL,runId:env.SCJ_REVIEW_RUN_ID};
}
export function remoteReviewFetch(original,config,record=()=>{}){
 let mock;const prefix=config.database+'/rest/v1/';
 return async(input,init)=>{
  const request=new Request(input,init),url=new URL(request.url);
  if(request.url.startsWith(prefix)&&url.origin===new URL(config.database).origin)return original(request,{redirect:'error'});
  if(url.origin===config.legacy){
   const root='/storage/v1/',path=url.pathname;
   const prefixes=['bucket/','object/','object/list/','object/sign/','object/authenticated/'];
   const permitted=prefixes.some(p=>path===root+p+config.bucket||path.startsWith(root+p+config.bucket+'/'));
   if(permitted)return original(request,{redirect:'error'});
   if(path===root+'bucket'&&request.method==='POST'){
    const data=await request.clone().json();
    if(data.id===config.bucket&&data.public===false)return original(request,{redirect:'error'});
   }
  }
  if(url.hostname==='api.telegram.org'&&url.pathname.startsWith('/botscj-review-')){
   mock??=(await import('./isolated-review.js')).reviewFetch(record);return mock(request);
  }
  record({kind:'blocked',delivered:false});throw Error('시험 후보의 운영 DB·기존 백업·실제 외부 발송은 차단됩니다.');
 };
}

let ready,installed=false;
export async function ensureRemoteReview(){
 if(!remoteReview())return;
 if(!ready)ready=(async()=>{
  const config=validateRemoteReview();
  if(!installed){
   globalThis.fetch=remoteReviewFetch(globalThis.fetch,config,event=>console.info(JSON.stringify({event:'remote_review_egress',...event})));
   installed=true;
  }
  const [{db,run},{checkReviewProbe}]=await Promise.all([import('./db.js'),import('./isolated-review.js')]);
  checkReviewProbe(await run(db().rpc('scj_review_probe')),config.runId);
 })().catch(error=>{ready=null;throw error;});
 await ready;
}
export function requireReviewMember(nid){
 if(remoteReview()&&nid&&!String(process.env.SCJ_REVIEW_MEMBER_IDS||'').split(',').includes(normId(nid)))throw new AccessError('이 후보는 가상 검증 계정만 사용할 수 있어요.');
}
