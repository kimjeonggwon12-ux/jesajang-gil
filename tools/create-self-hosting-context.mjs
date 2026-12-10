// 배포·DB 접속 없음. Git 소스와 검증된 공개 자료만 새 비공개 폴더로 복사한다.
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync,mkdirSync,copyFileSync,writeFileSync,chmodSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import assets from './operating-static-assets.json' with {type:'json'};
const root=fileURLToPath(new URL('../',import.meta.url)),destination=path.resolve(process.argv[2]||'');
assert.equal(process.argv.length,3,'새 컨텍스트 폴더 경로 하나가 필요합니다.');
assert.ok(path.relative(root,destination).startsWith('..'+path.sep),'저장소 밖의 새 폴더를 사용하세요.');
execFileSync('git',['diff','--quiet'],{cwd:root});
const files=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const rows=[];
function verify(file,expected){
 assert.ok(!path.isAbsolute(file)&&!file.split('/').some(p=>!p||p==='.'||p==='..'),'잘못된 경로');
 assert.ok(!/(^|\/)(\.env[^/]*|\.local-[^/]*|\.hosted-[^/]*|\.vercel|node_modules|artifacts|backups)(\/|$)|\.(dump|sql\.gz|tar\.gz|log)$/.test(file),'비공개/생성 파일 금지: '+file);
 const source=path.join(root,file);assert.ok(lstatSync(source).isFile()&&!lstatSync(source).isSymbolicLink(),'일반 파일만 허용: '+file);
 const bytes=readFileSync(source),sha256=createHash('sha256').update(bytes).digest('hex');
 if(expected)assert.ok(bytes.length===expected.bytes&&sha256===expected.sha256,'공개 자료가 기준과 다릅니다: '+file);
 rows.push({path:file,bytes:bytes.length,sha256});
}
for(const file of files)verify(file);
for(const file of assets.files){assert.ok(['교사광장 광고/','bible/','assets/gospel/','assets/guide/'].some(p=>file.path.startsWith(p)));const existing=rows.find(row=>row.path===file.path);if(existing)assert.ok(existing.bytes===file.bytes&&existing.sha256===file.sha256,'공개 자료가 기준과 다릅니다: '+file.path);else verify(file.path,file);}
mkdirSync(destination,{mode:0o700});
for(const file of rows){const target=path.join(destination,file.path);mkdirSync(path.dirname(target),{recursive:true});copyFileSync(path.join(root,file.path),target);}
const runtime=rows.filter(f=>!f.path.startsWith('docs/')&&!f.path.startsWith('tests/')&&!/(^|\/)(AGENTS|CLAUDE)\.md$/.test(f.path));
const runtimeDigest=createHash('sha256').update(JSON.stringify(runtime)).digest('hex');
const proof={baseCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),indexTree:execFileSync('git',['write-tree'],{cwd:root,encoding:'utf8'}).trim(),runtimeDigest,files:rows};
writeFileSync(path.join(destination,'self-hosting-context.json'),JSON.stringify(proof,null,2));
chmodSync(destination,0o700);
console.log(JSON.stringify({destination,files:rows.length,publicAssets:assets.files.length,runtimeDigest,externalCalls:0,databaseChanges:0}));
