import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,lstatSync,chmodSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {SOURCE_KEYS,checkFile,validateConfig} from '../ops/self-hosting/config-check.mjs';
const cli=fileURLToPath(new URL('../ops/self-hosting/config-check.mjs',import.meta.url));
function fixture(){return Object.fromEntries(SOURCE_KEYS.map(k=>[k,k==='TEACHERSQUARE_PRIVATE_POLICY'?JSON.stringify({educationCreatorNids:['99000001'],hiddenAuthorNids:[],dailyBreadChatId:'-100990001'}):k==='TEACHERSQUARE_BACKUP_WATCH_KEY_SHA256'?'a'.repeat(64):'fictional-'+k]));}
function workspace(run){const d=mkdtempSync(path.join(tmpdir(),'teacher-host-config-'));try{return run(d);}finally{rmSync(d,{recursive:true,force:true});}}
function save(d,value=fixture(),name='source.json'){const p=path.join(d,name);writeFileSync(p,JSON.stringify(value),{mode:0o600});return p;}
test('운영 원본의 달러·해시·따옴표·여러 줄 값을 치환 없이 가져오고 제어용 변수는 제외한다',()=>workspace(d=>{
 const input=fixture();input.AUTH_SIGNING_KEY='fictional-$OTHER-#-\\-"';input.TEACHERSQUARE_PRIVATE_POLICY=JSON.stringify({...JSON.parse(input.TEACHERSQUARE_PRIVATE_POLICY),message:'가상 값 $OTHER # 유지'},null,2);
 input.EDU_EXCUSED_EXPORT_NIDS=''; // 현재 값이 비어 있으면 임의 대상을 추가하지 않는다.
 const text=Object.entries(input).map(([k,v])=>`${k}='${v}'`).join('\n')+'\nNODE_OPTIONS=--require=untrusted\nSUPABASE_URL=https://retired.invalid';
 const source=path.join(d,'source.env');writeFileSync(source,'\uFEFF'+text,{mode:0o600});const out=path.join(d,'imported.json');
 const result=checkFile(source,{output:out});assert.deepEqual(JSON.parse(readFileSync(out,'utf8')),input);assert.equal(result.ignoredCount,2);assert.equal(result.productionIdentityVerified,false);assert.equal(lstatSync(out).mode&0o777,0o600);
 const got=spawnSync(process.execPath,[cli,'source',source],{encoding:'utf8'});assert.equal(got.status,0);assert(!got.stdout.includes(input.AUTH_SIGNING_KEY));assert(!got.stderr.includes(input.AUTH_SIGNING_KEY));
}));
test('누락·공개 권한·심볼릭 링크·기존 출력 파일은 거절하고 원본 및 기존 출력을 유지한다',()=>workspace(d=>{
 const source=save(d),out=path.join(d,'out.json');writeFileSync(out,'KEEP',{mode:0o600});assert.throws(()=>checkFile(source,{output:out}));assert.equal(readFileSync(out,'utf8'),'KEEP');
 chmodSync(source,0o644);assert.throws(()=>checkFile(source));chmodSync(source,0o600);const link=path.join(d,'link.json');symlinkSync(source,link);assert.throws(()=>checkFile(link));
 const missing=fixture();delete missing.AUTH_SIGNING_KEY;const file=save(d,missing,'missing.json');const result=spawnSync(process.execPath,[cli,'source',file],{encoding:'utf8'});assert.equal(result.status,2);assert(result.stderr.includes('AUTH_SIGNING_KEY'));assert.equal(readFileSync(source,'utf8'),JSON.stringify(fixture()));
}));
test('새 서버 대상·경로·모드·R2를 확인하고 시험 설정이나 폐기된 DB로의 연결은 거절한다',()=>{
 const r2={endpoint:'https://'+'b'.repeat(32)+'.r2.cloudflarestorage.com',bucket:'teacher-square-server-backups',prefix:'teachersquare/production/app-encrypted/',private:true,accessKeyId:'fictional-access-key',secretAccessKey:'fictional-secret-key',encryptionKey:'a'.repeat(64),downloadSecret:'c'.repeat(64),downloadBase:'https://edu.scjthomas.kr/teachers/_backup/download'};
 const input={...fixture(),DATABASE_API_URL:'https://edu.scjthomas.kr/teachers/_db',DATABASE_API_KEY:'fictional-db-key',TEACHERSQUARE_BACKUP_R2:JSON.stringify(r2),TEACHERSQUARE_CRON_KEY:'fictional-cron-key',APP_URL:'https://edu.scjthomas.kr/teachers',NEXT_PUBLIC_APP_BASE_PATH:'/teachers',SCJ_PREPARATION_MODE:'0',R2_ACCOUNT_ID:'b'.repeat(32),R2_BUCKET:'fictional-images',R2_PUBLIC_BASE:'https://files.example.test',R2_ACCESS_KEY_ID:'fictional-image-access',R2_SECRET_ACCESS_KEY:'fictional-image-secret',R2_PRIVATE_ACCOUNT_ID:'b'.repeat(32),R2_PRIVATE_BUCKET:'fictional-private',R2_PRIVATE_ACCESS_KEY_ID:'fictional-private-access',R2_PRIVATE_SECRET_ACCESS_KEY:'fictional-private-secret'};
 assert.equal(validateConfig(input,'runtime').ignoredCount,0);
 assert.equal(validateConfig(input,'runtime').values.SUPABASE_URL,input.DATABASE_API_URL);
 for(const change of [{DATABASE_API_URL:'https://retired.supabase.co'},{APP_URL:'https://other.invalid'},{NEXT_PUBLIC_APP_BASE_PATH:''},{SCJ_PREPARATION_MODE:'1'},{SCJ_ISOLATED_REVIEW:'1'},{SCJ_READ_ONLY_REVIEW:'1'},{SCJ_REVIEW_RUN_ID:'a'.repeat(32)},{TEACHERSQUARE_BACKUP_R2:'{}'},{TEACHERSQUARE_PRIVATE_POLICY:'{}'},{R2_PRIVATE_BUCKET:input.R2_BUCKET},{R2_SECRET_ACCESS_KEY:''}])assert.throws(()=>validateConfig({...input,...change},'runtime'));
});
