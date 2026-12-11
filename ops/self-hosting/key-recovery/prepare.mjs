import {generateKeyPairSync,randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,existsSync,realpathSync,lstatSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openRecoveryEnvelope} from './bridge.mjs';
const repo=realpathSync(fileURLToPath(new URL('../../../',import.meta.url)));
function privateFile(filename){const s=lstatSync(filename);if(!s.isFile()||s.isSymbolicLink()||(s.mode&0o077))throw Error('비공개 일반 파일을 확인하세요.');return readFileSync(filename,'utf8');}
function write(filename,value){writeFileSync(filename,value,{mode:0o600,flag:'wx'});}
function json(filename,value){write(filename,JSON.stringify(value,null,2)+'\n');}
export function prepareRecovery(root,project,now=Math.floor(Date.now()/1000)){
 const parent=realpathSync(path.dirname(path.resolve(root)));root=path.join(parent,path.basename(root));
 if(root===repo||root.startsWith(repo+path.sep)||existsSync(root))throw Error('Git 밖 새 폴더가 필요합니다.');
 if(!/^prj_[A-Za-z0-9]+$/.test(project.projectId)||!/^team_[A-Za-z0-9]+$/.test(project.orgId))throw Error('대상 프로젝트를 확인하세요.');
 mkdirSync(root,{mode:0o700});const receiver=path.join(root,'receiver'),deployment=path.join(root,'deployment');
 mkdirSync(receiver,{mode:0o700});mkdirSync(deployment,{mode:0o700});
 const pair=generateKeyPairSync('rsa',{modulusLength:3072,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 const proof=randomBytes(32).toString('base64url'),config={operationId:randomBytes(16).toString('hex'),projectId:project.projectId,
  proofSha256:createHash('sha256').update(proof).digest('hex'),recipientPublicKey:pair.publicKey,createdAt:now,expiresAt:now+3600};
 write(path.join(receiver,'recipient.private.pem'),pair.privateKey);json(path.join(receiver,'request.private.json'),{operationId:config.operationId,proof});json(path.join(receiver,'public.json'),config);
 const vc=path.join(deployment,'.vercel'),output=path.join(vc,'output'),func=path.join(output,'functions/api/migration-key-recovery.func');
 mkdirSync(func,{recursive:true,mode:0o700});
 json(path.join(vc,'project.json'),{projectId:project.projectId,orgId:project.orgId,projectName:project.projectName});
 json(path.join(output,'config.json'),{version:3,routes:[{src:'^/api/migration-key-recovery$',dest:'/api/migration-key-recovery'}],crons:[]});
 json(path.join(func,'.vc-config.json'),{runtime:'nodejs24.x',handler:'index.mjs',maxDuration:10,launcherType:'Nodejs',shouldAddHelpers:false});
 json(path.join(func,'public.json'),config);
 for(const filename of ['bridge.mjs','node-handler.mjs'])write(path.join(func,filename),readFileSync(new URL('./'+filename,import.meta.url)));
 write(path.join(func,'index.mjs'),"import {readFileSync} from 'node:fs';\nimport {makeNodeHandler} from './node-handler.mjs';\nexport default makeNodeHandler(JSON.parse(readFileSync(new URL('./public.json',import.meta.url),'utf8')));\n");
 // 이 폴더만 업로드 대상이다. 수신 개인키와 증명 원문은 형제 receiver 폴더에만 있다.
 json(path.join(deployment,'package.json'),{private:true,type:'module',engines:{node:'24.x'}});
 json(path.join(deployment,'vercel.json'),{git:{deploymentEnabled:false},regions:['icn1']});
 return {ok:true,operationId:config.operationId,projectId:project.projectId,expiresAt:config.expiresAt,productionChanged:false,valuesPrinted:false};
}
export function receiveRecovery(root,envelopeFile,expectedHost,now=Math.floor(Date.now()/1000)){
 const receiver=path.join(root,'receiver'),config=JSON.parse(privateFile(path.join(receiver,'public.json')));
 const e=JSON.parse(privateFile(envelopeFile)),privateKey=privateFile(path.join(receiver,'recipient.private.pem'));
 const result=openRecoveryEnvelope(e,privateKey,config,expectedHost,now);
 json(path.join(receiver,'recovered-original.private.json'),result.values);
 json(path.join(receiver,'recovery-result.json'),{ok:true,keys:Object.keys(result.values),missing:result.missing,projectId:config.projectId,
  deploymentHost:expectedHost,valuesPrinted:false,productionIdentityVerified:false});
 return {ok:true,keys:Object.keys(result.values),missing:result.missing,valuesPrinted:false,productionIdentityVerified:false};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [mode,root,arg,last,...extra]=process.argv.slice(2);if(extra.length||!root||!arg)throw Error('사용법을 확인하세요.');
  if(mode==='prepare'&&!last)console.log(JSON.stringify(prepareRecovery(root,JSON.parse(readFileSync(arg,'utf8')))));
  else if(mode==='receive'&&last)console.log(JSON.stringify(receiveRecovery(root,arg,last)));
  else throw Error('사용법을 확인하세요.');
 }catch{console.error(JSON.stringify({ok:false,error:'이관 준비/수신 확인에 실패했습니다. 원문은 출력하지 않습니다.',valuesPrinted:false}));process.exitCode=2;}
}
