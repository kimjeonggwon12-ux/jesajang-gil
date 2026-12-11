// 서버 후보의 실제 데이터 대조 전용. 비활성 상태에서는 기존 실행에 관여하지 않는다.
export const READ_RPC_NAMES=new Set([
 'member_info','roster_counts','roster_member_state','roster_import_state','sensitive_actor_valid',
 'my_activity_overview','my_activity_page','my_activity_card_page','my_activity_detail_page',
 'teacher_report_facts','participation_facts','target_stage_counts','activity_item_counts','target_coaching_page',
 'edu_excused_state','edu_mgmt_scope_state','edu_roster_admin_state','room_access_revision',
]);
export function createReadOnlyReviewFetch(env,transport,record=()=>{}){
 let base;try{base=new URL(env.DATABASE_API_URL);}catch{throw Error('읽기 대조 DB 대상을 확인하세요.');}
 const root=base.pathname.replace(/\/$/,'')+'/rest/v1/';
 if(base.href!=='https://edu.scjthomas.kr/teachers/_db'||!env.DATABASE_API_KEY)throw Error('읽기 대조 DB 대상을 확인하세요.');
 let names;try{names=JSON.parse(env.SCJ_READ_ONLY_RPCS||'[]');}catch{throw Error('읽기 함수 목록을 확인하세요.');}
 if(!Array.isArray(names)||names.some(n=>!READ_RPC_NAMES.has(n)))throw Error('읽기 함수 목록을 확인하세요.');
 const rpcs=new Set(names),r2=new Map();
 for(const [account,bucket] of [[env.R2_ACCOUNT_ID,env.R2_BUCKET],[env.R2_PRIVATE_ACCOUNT_ID,env.R2_PRIVATE_BUCKET]]){
  if(account&&bucket){if(!/^[a-f0-9]{32}$/.test(account)||!/^[a-z0-9][a-z0-9-]+$/.test(bucket))throw Error('읽기 저장소 대상을 확인하세요.');const origin='https://'+account+'.r2.cloudflarestorage.com';if(!r2.has(origin))r2.set(origin,new Set());r2.get(origin).add(bucket);}
 }
 if(env.TEACHERSQUARE_BACKUP_R2){let c;try{c=JSON.parse(env.TEACHERSQUARE_BACKUP_R2);}catch{throw Error('읽기 백업 대상을 확인하세요.');}if(c.bucket!=='teacher-square-server-backups'||!/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(c.endpoint))throw Error('읽기 백업 대상을 확인하세요.');if(!r2.has(c.endpoint))r2.set(c.endpoint,new Set());r2.get(c.endpoint).add(c.bucket);}
 return async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);let service='other',allowed=false,rpc='';
  if(url.protocol==='https:'&&!url.username&&!url.password){
   if(url.origin===base.origin&&url.pathname.startsWith(root)){
    service='database';const relative=url.pathname.slice(root.length);
    if(relative.startsWith('rpc/')){rpc=relative.slice(4);allowed=rpcs.has(rpc)&&['GET','HEAD','POST'].includes(req.method);}
    else allowed=['GET','HEAD'].includes(req.method)&&/^[a-z][a-z0-9_]*$/.test(relative);
   }else if(r2.has(url.origin)){service='r2';allowed=['GET','HEAD'].includes(req.method)&&r2.get(url.origin).has(url.pathname.split('/')[1]);}
   else if(url.hostname==='api.telegram.org'){service='telegram';allowed=req.method==='GET'&&/^\/bot[^/]+\/(getMe|getWebhookInfo)$/.test(url.pathname);}
   else if(url.hostname==='generativelanguage.googleapis.com'){service='gemini';allowed=req.method==='GET'&&/^\/v1beta\/models(?:\/[^/]+)?$/.test(url.pathname);}
  }
  // 주소·헤더·본문에는 키/개인 자료가 있을 수 있으므로 기록하지 않는다.
  record({allowed,service,method:req.method,...(rpc&&READ_RPC_NAMES.has(rpc)?{rpc}:{}),at:new Date().toISOString()});
  if(!allowed)throw Object.assign(Error('읽기 전용 서버 후보에서는 변경·발송을 실행하지 않아요.'),{readOnlyReview:true});
  return transport(req,{redirect:'error'});
 };
}
