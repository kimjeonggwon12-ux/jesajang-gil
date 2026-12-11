import {randomBytes} from 'node:crypto';
import {APP_BASE_PATH} from '../../../shared/app-path.mjs';
import {LEGACY_ORIGIN,sanitizeHandoff,handoffHtml} from '../../../shared/host-handoff.mjs';
export const runtime='nodejs';
export async function POST(request:Request){
 const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
 if(APP_BASE_PATH!=='/teachers'||request.headers.get('origin')!==LEGACY_ORIGIN||!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return new Response('접근을 확인해 주세요.',{status:403,headers});
 try{const reader=request.body?.getReader();if(!reader)throw Error();let size=0;const parts:Uint8Array[]=[];for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>12*1024*1024){await reader.cancel();return new Response('이전 자료가 너무 커요.',{status:413,headers});}parts.push(r.value);}
 const raw=Buffer.concat(parts),params=new URLSearchParams(raw.toString('utf8')),payload=sanitizeHandoff(JSON.parse(params.get('payload')||'')),nonce=randomBytes(18).toString('base64');
 return new Response(handoffHtml(payload,nonce),{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}});
 }catch{return new Response('이 기기의 이전 자료를 확인해 주세요. 이전 사이트의 자료는 그대로 남아 있어요.',{status:400,headers});}
}
