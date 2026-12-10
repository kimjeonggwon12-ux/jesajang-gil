// 자체 호스팅 전용. 기존 Vercel 진입점과 로컬 시험 DB 실행기는 변경하지 않는다.
import http from 'node:http';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {settled} from '../../server/lib/background.js';
import {APP_BASE_PATH,appRelativePath,createAppPaths} from '../../shared/app-path.mjs';
export function preparationRequest(method,url,mode='1',basePath=APP_BASE_PATH) {
 if(!['0','1'].includes(mode))throw Error('준비 모드를 확인하세요.');
 const pathname=createAppPaths(basePath).relative(new URL(url,'http://internal.invalid').pathname);
 return mode==='1'&&(method!=='GET'&&method!=='HEAD'||pathname==='/api'||pathname.startsWith('/api/'));
}
export async function drainServer(server,finish,closeApp,timeoutMs=120000) {
 let timer;
 const expired=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('종료 대기 시간을 초과했습니다.')),timeoutMs);});
 try {
  await Promise.race([(async()=>{await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeIdleConnections?.();});await finish();await closeApp();})(),expired]);
 }finally{clearTimeout(timer);}
}
async function start() {
 const mode=process.env.SCJ_PREPARATION_MODE;
 if(!['0','1'].includes(mode))throw Error('SCJ_PREPARATION_MODE를 명시하세요.');
 const required=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','AUTH_SIGNING_KEY','TEACHERSQUARE_PRIVATE_POLICY'];
 if(mode==='1'&&Object.keys(process.env).some(k=>/SUPABASE|AUTH_SIGNING|TEACHERSQUARE_|TELEGRAM|BOT_TOKEN|GEMINI|OPENAI|R2_|VERCEL/.test(k)&&process.env[k]))throw Error('준비 모드에 운영 연결 비밀값을 넣지 마세요.');
 if(mode==='0'&&required.some(k=>!process.env[k]))throw Error('운영 연결 설정을 확인하세요.');
 const root=fileURLToPath(new URL('../../',import.meta.url)),dir=path.join(root,'next-app');
 const built=JSON.parse(readFileSync(path.join(dir,'.next/required-server-files.json'),'utf8')).config.basePath||'';
 if(built!==APP_BASE_PATH)throw Error('빌드와 실행 경로가 다릅니다.');
 const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('내부 포트를 확인하세요.');
 const host=process.env.SCJ_LISTEN_HOST||'127.0.0.1';if(!['127.0.0.1','0.0.0.0'].includes(host))throw Error('내부 수신 주소를 확인하세요.');
 const next=(await import('../../next-app/node_modules/next/dist/server/next.js')).default;
 const app=next({dev:false,dir,hostname:host,port});await app.prepare();const handle=app.getRequestHandler();let stopping=false;
 const server=http.createServer((req,res)=>{
  const address=new URL(req.url,'http://internal.invalid'),pathname=appRelativePath(address.pathname);
  if(APP_BASE_PATH&&address.pathname===APP_BASE_PATH&&['GET','HEAD'].includes(req.method)){res.writeHead(308,{Location:APP_BASE_PATH+'/'+address.search,'Cache-Control':'no-store'});res.end();return;}
  if(stopping){res.writeHead(503,{'Cache-Control':'no-store'});res.end('Service restarting');return;}
  if(pathname==='/_scj/health'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,application:'teachersquare',preparation:mode==='1',basePath:APP_BASE_PATH}));return;}
  if(preparationRequest(req.method,req.url,mode)){res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:'서버 이전 준비 중입니다. 현재 이 주소에서는 로그인·조회·저장을 처리하지 않습니다.',preparation:true}));return;}
  void handle(req,res);
 });
 server.listen(port,host,()=>console.log(JSON.stringify({ready:true,preparation:mode==='1',basePath:APP_BASE_PATH,port})));
 const stop=async()=>{if(stopping)return;stopping=true;try{await drainServer(server,settled,()=>app.close());process.exitCode=0;}catch(error){console.error(error.message);server.closeAllConnections?.();process.exitCode=1;}finally{process.exit(process.exitCode);}};
 process.once('SIGTERM',stop);process.once('SIGINT',stop);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await start();
