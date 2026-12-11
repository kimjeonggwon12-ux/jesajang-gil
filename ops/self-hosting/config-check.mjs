// 운영 설정을 실행하거나 접속하지 않고 검증한다. 원본 값은 출력하지 않는다.
import {parseEnv} from 'node:util';
import {lstatSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readBackupR2Config} from '../../server/lib/r2-backup-storage.js';
import {privatePolicy} from '../../server/lib/private-policy.js';

export const SOURCE_KEYS=Object.freeze([
 'AUTH_SIGNING_KEY','SUPABASE_SERVICE_ROLE_KEY','ATT_BOT_TOKEN','ATT_ADMIN_CHAT',
 'EDU_ATTENDANCE_TEST_CHAT','TEACHERSQUARE_BOT_TOKEN','TEACHERSQUARE_CHAT_ID','GEMINI_API_KEY',
 'TEACHERSQUARE_PRIVATE_POLICY','TEACHERSQUARE_SYSTEM_OWNER_ID','TEACHER_EXPORT_PW',
 'EDU_EXCUSED_EXPORT_NIDS','EDU_MGMT_ENABLED','TEACHERSQUARE_BACKUP_WATCH_KEY_SHA256',
]);
export const RUNTIME_KEYS=['DATABASE_API_URL','DATABASE_API_KEY','TEACHERSQUARE_BACKUP_R2',
 'TEACHERSQUARE_CRON_KEY','APP_URL','NEXT_PUBLIC_APP_BASE_PATH','SCJ_PREPARATION_MODE',
 'R2_ACCOUNT_ID','R2_BUCKET','R2_PUBLIC_BASE','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY',
 'R2_PRIVATE_ACCOUNT_ID','R2_PRIVATE_BUCKET','R2_PRIVATE_ACCESS_KEY_ID','R2_PRIVATE_SECRET_ACCESS_KEY'];
const fail=message=>{throw new Error(message);};

export function validateConfig(input,mode='source'){
 if(!['source','runtime'].includes(mode))fail('검사 모드를 확인하세요.');
 if(!input||typeof input!=='object'||Array.isArray(input))fail('설정 파일 형식을 확인하세요.');
 const names=mode==='source'?SOURCE_KEYS:[...SOURCE_KEYS,...RUNTIME_KEYS];
 const nonempty=new Set(['AUTH_SIGNING_KEY','SUPABASE_SERVICE_ROLE_KEY','TEACHERSQUARE_PRIVATE_POLICY',...RUNTIME_KEYS]);
 const missing=names.filter(name=>typeof input[name]!=='string'||(nonempty.has(name)&&!input[name].trim()));
 if(missing.length)fail('누락된 설정: '+missing.join(', '));
 const values=Object.create(null);
 for(const name of names){
  if(input[name].includes('\0'))fail('설정에 허용하지 않는 문자가 있습니다.');
  values[name]=input[name]; // 따옴표 제거 후 실제 문자열을 유지하며 변수/명령 치환하지 않는다.
 }
 const previousPolicy=process.env.TEACHERSQUARE_PRIVATE_POLICY;
 try{
  // 동기 검사 동안에만 현재 앱의 동일한 정책 검증기를 사용하고 즉시 원복한다.
  process.env.TEACHERSQUARE_PRIVATE_POLICY=values.TEACHERSQUARE_PRIVATE_POLICY;
  privatePolicy();
 }catch{fail('비공개 정책 형식을 확인하세요.');}
 finally{
  if(previousPolicy===undefined)delete process.env.TEACHERSQUARE_PRIVATE_POLICY;
  else process.env.TEACHERSQUARE_PRIVATE_POLICY=previousPolicy;
 }
 if(!/^[a-f0-9]{64}$/.test(values.TEACHERSQUARE_BACKUP_WATCH_KEY_SHA256))fail('감시 키 해시 형식을 확인하세요.');
 if(mode==='runtime'){
  if(values.DATABASE_API_URL!=='https://edu.scjthomas.kr/teachers/_db')fail('현재 운영 DB 접속 대상을 확인하세요.');
  if(values.APP_URL!=='https://edu.scjthomas.kr/teachers'||values.NEXT_PUBLIC_APP_BASE_PATH!=='/teachers')fail('앱 주소와 빌드 경로를 확인하세요.');
  if(values.SCJ_PREPARATION_MODE!=='0')fail('실제 연동용 실행 모드를 확인하세요.');
  if(Object.keys(input).some(k=>/^SCJ_(ISOLATED_REVIEW|REMOTE_REVIEW|REVIEW_|READ_ONLY_)/.test(k)&&input[k]))fail('시험 설정을 실제 연동에 사용할 수 없습니다.');
  try{readBackupR2Config(values.TEACHERSQUARE_BACKUP_R2);}catch{fail('백업 저장소 설정을 확인하세요.');}
  if(values.R2_BUCKET===values.R2_PRIVATE_BUCKET)fail('사진과 비공개 첨부 저장소를 분리해야 합니다.');
  // 자체 서버 시작 코드의 호환 필드도 새 DB를 가리킨다. 기존 암호화 키는 바꾸지 않는다.
  values.SUPABASE_URL=values.DATABASE_API_URL;
 }
 return {values,ignoredCount:Object.keys(input).filter(k=>!names.includes(k)).length};
}

export function readConfig(filename,mode='source'){
 const stat=lstatSync(filename);
 if(!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077)!==0)fail('일반 비공개 파일(권한 600)이 필요합니다.');
 if(stat.size>1024*1024)fail('설정 파일 크기를 확인하세요.');
 const text=readFileSync(filename,'utf8').replace(/^\uFEFF/,'');let parsed;
 try{parsed=path.extname(filename)==='.json'?JSON.parse(text):parseEnv(text);}catch{fail('설정 파일 형식을 확인하세요.');}
 return validateConfig(parsed,mode);
}

export function checkFile(filename,{mode='source',output}={}){
 const result=readConfig(filename,mode);
 if(output){
  const parent=realpathSync(path.dirname(path.resolve(output))),stat=lstatSync(parent);
  const repo=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
  if(parent===repo||parent.startsWith(repo+path.sep))fail('비밀 설정은 Git 저장소 밖에 보관하세요.');
  if((stat.mode&0o077)!==0)fail('출력 폴더는 권한 700이어야 합니다.');
  const target=path.join(parent,path.basename(output));
  // 파일/링크가 이미 있으면 덮지 않는다. 읽어 검증한 뒤에만 새 JSON을 기록한다.
  writeFileSync(target,JSON.stringify(result.values,null,2)+'\n',{mode:0o600,flag:'wx'});
 }
 return {ok:true,mode,keys:Object.keys(result.values),ignoredCount:result.ignoredCount,
  valuesPrinted:false,variableExpansion:false,productionIdentityVerified:false,
  networkCalls:0,outputWritten:Boolean(output),
  derivedKeys:mode==='runtime'?['SUPABASE_URL']:[],
  contentSha256:createHash('sha256').update(JSON.stringify(result.values)).digest('hex')};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2),mode=args.shift(),filename=args.shift();let output;
  if(args.length){if(args.length!==2||args[0]!=='--out')fail('사용법: config-check.mjs source|runtime 파일 [--out 새파일]');output=args[1];}
  if(!filename)fail('설정 파일 경로가 필요합니다.');
  console.log(JSON.stringify(checkFile(filename,{mode,output})));
 }catch(error){
  // 파서/파일 시스템 예외에 입력 내용이나 경로가 섞일 수 있어 외부 오류 원문은 출력하지 않는다.
  const safe=error instanceof Error&&/^(누락된 설정:|검사 모드|설정 파일|일반 비공개|설정에|비공개 정책|감시 키|현재 운영 DB|앱 주소|실제 연동|시험 설정|백업 저장소|사진과 비공개|비밀 설정|출력 폴더|사용법:)/.test(error.message);
  console.error(JSON.stringify({ok:false,error:safe?error.message:'설정 확인에 실패했습니다. 원본과 출력 파일을 보존했습니다.',valuesPrinted:false}));process.exitCode=2;
 }
}
