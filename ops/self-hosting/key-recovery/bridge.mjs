// 임시 이관 후보 전용. 실제 운영 앱에 연결하지 않는다. 원문·요청·오류를 기록하지 않는다.
import {createHash,randomBytes,createCipheriv,createDecipheriv,publicEncrypt,privateDecrypt,createPublicKey,constants,timingSafeEqual} from 'node:crypto';

export const RECOVERY_KEYS=Object.freeze([
 'AUTH_SIGNING_KEY','SUPABASE_SERVICE_ROLE_KEY','ATT_BOT_TOKEN','ATT_ADMIN_CHAT',
 'EDU_ATTENDANCE_TEST_CHAT','TEACHERSQUARE_BOT_TOKEN','TEACHERSQUARE_CHAT_ID','GEMINI_API_KEY',
 'TEACHERSQUARE_PRIVATE_POLICY','TEACHERSQUARE_SYSTEM_OWNER_ID','TEACHER_EXPORT_PW',
 'EDU_EXCUSED_EXPORT_NIDS','EDU_MGMT_ENABLED','TEACHERSQUARE_BACKUP_WATCH_KEY_SHA256',
]);
const PRIVATE_HOSTS=new Set(['jesajang-gil.vercel.app','edu.scjthomas.kr']);
const invalid=()=>{throw Error('이관 봉투를 확인하세요.');};
const sha=value=>createHash('sha256').update(value).digest('hex');
const pubHash=key=>sha(createPublicKey(key).export({type:'spki',format:'der'}));
const metadata=e=>({v:e.v,operationId:e.operationId,projectId:e.projectId,deploymentHost:e.deploymentHost,recipientSha256:e.recipientSha256,createdAt:e.createdAt,expiresAt:e.expiresAt});
const headers={'Cache-Control':'no-store, max-age=0','Pragma':'no-cache','X-Robots-Tag':'noindex, nofollow, noarchive'};
function configValid(c,now){
 return c&&/^[a-f0-9]{32}$/.test(c.operationId)&&/^[a-f0-9]{64}$/.test(c.proofSha256)
  &&typeof c.projectId==='string'&&/^prj_[a-zA-Z0-9]+$/.test(c.projectId)
  &&Number.isSafeInteger(c.createdAt)&&Number.isSafeInteger(c.expiresAt)
  &&c.createdAt<=now+30&&c.expiresAt>now&&c.expiresAt>c.createdAt&&c.expiresAt-c.createdAt<=3600;
}

/** 고정 수신 공개키와 단기 증명값. 요청자가 수신자/반출 항목을 바꿀 수 없다. */
export function createRecoveryHandler(config,{env=process.env,now=()=>Math.floor(Date.now()/1000)}={}){
 return async request=>{
  const deny=()=>new Response(null,{status:404,headers});
  try{
   const time=now(),url=new URL(request.url),host=String(env.VERCEL_URL||'').toLowerCase();
   if(!configValid(config,time)||request.method!=='POST'||request.headers.has('origin')
    ||env.VERCEL_ENV!=='production'||env.VERCEL_PROJECT_ID!==config.projectId
    ||url.protocol!=='https:'||url.port||url.username||url.password||url.hostname!==host||PRIVATE_HOSTS.has(host)||!host.endsWith('.vercel.app')
    ||url.pathname!=='/api/migration-key-recovery'||url.search||url.hash
    ||request.headers.get('content-type')!=='application/json')return deny();
   const reader=request.body?.getReader();if(!reader)return deny();let size=0;const chunks=[];
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512){await reader.cancel();return deny();}chunks.push(Buffer.from(value));}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!=='operationId,proof'
    ||body.operationId!==config.operationId||typeof body.proof!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(body.proof))return deny();
   if(!timingSafeEqual(Buffer.from(sha(body.proof),'hex'),Buffer.from(config.proofSha256,'hex')))return deny();
   const recipient=createPublicKey(config.recipientPublicKey);
   if(recipient.asymmetricKeyType!=='rsa'||recipient.asymmetricKeyDetails.modulusLength<3072)return deny();
   if(['AUTH_SIGNING_KEY','SUPABASE_SERVICE_ROLE_KEY'].some(k=>typeof env[k]!=='string'||!env[k]))return new Response(null,{status:503,headers});
   const values={},missing=[];
   for(const key of RECOVERY_KEYS){if(typeof env[key]==='string')values[key]=env[key];else missing.push(key);}
   const envelope={v:1,operationId:config.operationId,projectId:config.projectId,deploymentHost:host,
    recipientSha256:pubHash(config.recipientPublicKey),createdAt:time,expiresAt:config.expiresAt};
   const aes=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',aes,iv);
   cipher.setAAD(Buffer.from(JSON.stringify(metadata(envelope))));
   const ciphertext=Buffer.concat([cipher.update(JSON.stringify({values,missing}),'utf8'),cipher.final()]);
   envelope.wrappedKey=publicEncrypt({key:recipient,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},aes).toString('base64url');
   envelope.iv=iv.toString('base64url');envelope.tag=cipher.getAuthTag().toString('base64url');envelope.ciphertext=ciphertext.toString('base64url');aes.fill(0);
   return Response.json(envelope,{headers});
  }catch{return deny();}
 };
}

/** 수신 Mac에서만 복호화한다. 다른 후보/작업의 응답, 만료·변조 봉투는 거절한다. */
export function openRecoveryEnvelope(e,privateKey,config,expectedHost,now=Math.floor(Date.now()/1000)){
 try{
  if(!configValid(config,now)||e.v!==1||e.operationId!==config.operationId||e.projectId!==config.projectId
   ||e.deploymentHost!==expectedHost||PRIVATE_HOSTS.has(expectedHost)||!expectedHost.endsWith('.vercel.app')
   ||e.recipientSha256!==pubHash(privateKey)||!Number.isSafeInteger(e.createdAt)||e.createdAt<config.createdAt-30
   ||e.createdAt>now+30||e.expiresAt!==config.expiresAt||e.expiresAt<=now)invalid();
  const aes=privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(e.wrappedKey,'base64url'));
  if(aes.length!==32)invalid();
  const iv=Buffer.from(e.iv,'base64url'),tag=Buffer.from(e.tag,'base64url');if(iv.length!==12||tag.length!==16)invalid();
  const cipher=createDecipheriv('aes-256-gcm',aes,iv);cipher.setAAD(Buffer.from(JSON.stringify(metadata(e))));cipher.setAuthTag(tag);
  const result=JSON.parse(Buffer.concat([cipher.update(Buffer.from(e.ciphertext,'base64url')),cipher.final()]).toString('utf8'));aes.fill(0);
  if(!result||!result.values||!Array.isArray(result.missing)||Object.keys(result.values).some(k=>!RECOVERY_KEYS.includes(k)||typeof result.values[k]!=='string')
   ||result.missing.some(k=>!RECOVERY_KEYS.includes(k))||['AUTH_SIGNING_KEY','SUPABASE_SERVICE_ROLE_KEY'].some(k=>!result.values[k]))invalid();
  return result;
 }catch{throw Error('이관 봉투를 확인하세요.');}
}
