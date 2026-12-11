// 요청 본문·URL·쿼리·IP·계정·헤더를 수집하지 않고 지연/실패와 분당 합계만 남긴다.
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
const METHODS=new Set(['GET','POST','HEAD','OPTIONS','PUT','PATCH','DELETE']);
export function requestCategory(pathname){
 if(pathname==='/api'||pathname.startsWith('/api/'))return 'api';
 if(pathname==='/_scj/health')return 'health';
 if(pathname.startsWith('/_next/')||/\.(?:css|js|png|jpg|jpeg|svg|webp|woff2?|ico|mp4|pdf)$/i.test(pathname))return 'static';
 return 'page';
}
export function createRequestMetrics({write=value=>console.log(JSON.stringify(value)),clock=()=>performance.now(),wall=()=>Date.now(),loop=monitorEventLoopDelay({resolution:50}),intervalMs=60000}={}){
 const buckets=new Map();let active=0,closed=false;
 loop.enable();
 const output=value=>{try{write(value);}catch{/* 진단 기록 실패가 업무 응답을 바꾸지 않는다. */}};
 function track(req,res,pathname){
  const route=requestCategory(pathname),method=METHODS.has(req.method)?req.method:'OTHER',started=clock();active++;
  let ended=false;
  const done=outcome=>{
   if(ended)return;ended=true;active--;
   const ms=Math.max(0,Math.round(clock()-started)),status=Number.isInteger(res.statusCode)&&res.statusCode>=100&&res.statusCode<600?res.statusCode:0,key=route+':'+method;
   let b=buckets.get(key);if(!b)buckets.set(key,b={route,method,count:0,aborted:0,maxMs:0,statuses:{}});
   b.count++;b.aborted+=outcome==='aborted'?1:0;b.maxMs=Math.max(b.maxMs,ms);b.statuses[status]=(b.statuses[status]||0)+1;
   if(outcome==='aborted'||status>=500||ms>=2000)output({event:'http_request_attention',at:new Date(wall()).toISOString(),route,method,status,outcome,ms});
  };
  res.once('finish',()=>done('completed'));res.once('close',()=>done('aborted'));
 }
 function flush(){
  const loopMaxMs=Number.isFinite(loop.max)?Math.round(loop.max/1e6):0;
  if(buckets.size||active||loopMaxMs>=2000)output({event:'http_request_summary',at:new Date(wall()).toISOString(),active,eventLoopMaxMs:loopMaxMs,rows:[...buckets.values()]});
  buckets.clear();loop.reset();
 }
 const timer=setInterval(flush,intervalMs);timer.unref();
 return {track,flush,close(){if(closed)return;closed=true;clearInterval(timer);flush();loop.disable();}};
}
