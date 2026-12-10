// 격리 검증은 DB 표식도 확인한다. 외부 API·개인정보는 조회하지 않는다.
import http from 'node:http';
const base=process.env.NEXT_PUBLIC_APP_BASE_PATH||'';
if(base&&!/^\/[a-z][a-z0-9-]*(?:\/[a-z][a-z0-9-]*)*$/.test(base))process.exit(1);
try {
 const socketPath=process.env.SCJ_LISTEN_SOCKET;
 const result=socketPath?await new Promise((resolve,reject)=>{
  const req=http.get({socketPath,path:base+'/_scj/health',timeout:4000},res=>{let bytes='';res.on('data',part=>bytes+=part);res.on('end',()=>{try{resolve({ok:res.statusCode===200,body:JSON.parse(bytes)});}catch(error){reject(error);}});});
  req.on('timeout',()=>req.destroy(Error('health timeout')));req.on('error',reject);
 }):await fetch('http://127.0.0.1:3000'+base+'/_scj/health',{signal:AbortSignal.timeout(4000)}).then(async response=>({ok:response.ok,body:await response.json()}));
 const {ok,body}=result;
 process.exit(ok&&body.ok===true&&body.application==='teachersquare'&&body.basePath===base?0:1);
}catch{process.exit(1);}
