// Git에 넣지 않는 공개 자료만 고정 운영 주소에서 받는다. DB/API/개인 화면은 조회하지 않는다.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import manifest from './operating-static-assets.json' with {type:'json'};
const root=fileURLToPath(new URL('../',import.meta.url));
let downloaded=0,preserved=0;
for(const entry of manifest.files){
 if(!['교사광장 광고/','bible/','assets/gospel/','assets/guide/'].some(p=>entry.path.startsWith(p))||entry.path.split('/').some(p=>!p||p==='.'||p==='..')||entry.path.includes('\\')||!/^[a-f0-9]{64}$/.test(entry.sha256))throw Error('자료 목록의 경로를 확인하세요.');
 const target=path.join(root,entry.path);let bytes;
 try{bytes=await readFile(target);}catch(error){if(error.code!=='ENOENT')throw error;}
 if(bytes){if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('기존 파일이 기준과 달라 덮어쓰지 않습니다: '+entry.path);preserved++;continue;}
 const url=(process.env.OPERATING_ASSETS_BASE_URL||'https://edu.scjthomas.kr/teachers')+'/'+entry.path.split('/').map(encodeURIComponent).join('/');
 const response=await fetch(url,{redirect:'error'});if(!response.ok)throw Error('자료 조회 실패: '+entry.path);
 bytes=Buffer.from(await response.arrayBuffer());if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('운영 자료가 고정 기준과 다릅니다: '+entry.path);
 await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes,{flag:'wx'});downloaded++;
}
console.log(JSON.stringify({downloaded,preserved,total:manifest.files.length,databaseChanges:0}));
