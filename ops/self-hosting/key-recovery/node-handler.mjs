import {Readable} from 'node:stream';
import {createRecoveryHandler} from './bridge.mjs';
export function makeNodeHandler(config,dependencies){
 const handler=createRecoveryHandler(config,dependencies);
 return async(req,res)=>{
  try{
   const init={method:req.method,headers:req.headers};
   if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
   const request=new Request(new URL(req.url,'https://'+String(req.headers.host||'')),init);
   const response=await handler(request);res.statusCode=response.status;
   for(const [name,value] of response.headers)res.setHeader(name,value);
   res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.statusCode=404;res.setHeader('Cache-Control','no-store');res.end();}
 };
}
