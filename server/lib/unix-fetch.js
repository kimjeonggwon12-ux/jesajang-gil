// 자체 서버의 PostgREST를 Unix 소켓으로 호출한다. 기존 HTTP 연결은 그대로 유지한다.
import http from 'node:http';
import path from 'node:path';
export function unixRestFetch(socketPath, origin, {timeoutMs=30000,maxBytes=64*1024*1024}={}) {
 if(!path.isAbsolute(socketPath)||path.normalize(socketPath)!==socketPath||socketPath.includes('\0')||Buffer.byteLength(socketPath)>100)throw Error('DB 소켓 경로를 확인하세요.');
 const expected=new URL(origin).origin;
 return async(input,init)=>{
  const request=new Request(input,init),url=new URL(request.url);
  if(url.origin!==expected||!/^\/rest\/v1(?:\/|$)/.test(url.pathname)||url.username||url.password)throw Error('내부 DB API 경로만 호출할 수 있어요.');
  if(request.signal.aborted)throw request.signal.reason||new DOMException('Aborted','AbortError');
  const body=['GET','HEAD'].includes(request.method)?null:Buffer.from(await request.arrayBuffer());
  if(request.signal.aborted)throw request.signal.reason||new DOMException('Aborted','AbortError');
  const headers=Object.fromEntries(request.headers);headers['accept-encoding']='identity';
  if(body)headers['content-length']=String(body.length);
  return new Promise((resolve,reject)=>{
   let done=false;
   const finish=(error,value)=>{if(done)return;done=true;request.signal.removeEventListener('abort',abort);error?reject(error):resolve(value);};
   const client=http.request({socketPath,path:(url.pathname.slice('/rest/v1'.length)||'/')+url.search,method:request.method,headers},response=>{
    let size=0;const chunks=[];
    response.on('data',chunk=>{size+=chunk.length;if(size>maxBytes){const error=Error('DB 응답 크기 한도를 넘었어요.');finish(error);response.destroy(error);client.destroy(error);return;}chunks.push(chunk);});
    response.on('error',error=>finish(error));
    response.on('end',()=>{
     const status=response.statusCode||500,outputHeaders=new Headers();
     for(const [key,value] of Object.entries(response.headers))if(value!=null&&!['transfer-encoding','connection','keep-alive'].includes(key))outputHeaders.set(key,Array.isArray(value)?value.join(', '):value);
     try{finish(null,new Response([204,205,304].includes(status)||request.method==='HEAD'?null:Buffer.concat(chunks),{status,headers:outputHeaders}));}catch(error){finish(error);}
    });
   });
   const abort=()=>client.destroy(request.signal.reason||new DOMException('Aborted','AbortError'));
   request.signal.addEventListener('abort',abort,{once:true});
   client.setTimeout(timeoutMs,()=>client.destroy(Error('내부 DB 응답 시간이 초과됐어요.')));
   client.on('error',error=>finish(error));
   if(body)client.write(body);client.end();
  });
 };
}
