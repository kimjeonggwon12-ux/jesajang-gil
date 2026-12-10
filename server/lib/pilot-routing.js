import {AccessError} from './request-context.js';
export const PILOT_COOKIE='ts_route_session';
export const OWNER_VIEW_COOKIE='ts_pilot_owner_view';
export const commonPath=()=>true;
export const cookieToken=()=>'';
export async function routeForToken(token,headers,requestedView){
 if(requestedView!==undefined&&!['A','B'].includes(requestedView))throw new AccessError('화면을 확인해 주세요.',400);
 return {site:'B',enabled:true,canManage:false,retired:true};
}
// 이미 열린 A의 입력은 기존 dirty 확인 뒤 이동. 업무 로그인 표·PIN·초안은 보존.
export async function pilotSession(request){
 const headers={'Cache-Control':'private, no-store','Content-Type':'application/json'};
 if(request.method!=='POST')return Response.json({error:'지원하지 않는 요청이에요.'},{status:405,headers});
 const url=new URL(request.url);url.host=request.headers.get('host')||url.host;
 const origin=request.headers.get('origin');
 if((origin&&origin!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')return Response.json({error:'같은 사이트에서 요청해 주세요.'},{status:403,headers});
 try{
  const text=await request.text();if(text.length>4096)return Response.json({error:'요청이 너무 큽니다.'},{status:413,headers});
  const body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body))throw Error('body');
  const state=await routeForToken('',request.headers,body.ownerView);
  const output=new Headers(headers),secure=url.protocol==='https:'?'; Secure':'';
  for(const key of [PILOT_COOKIE,OWNER_VIEW_COOKIE])output.append('Set-Cookie',key+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'+secure);
  return Response.json(state,{headers:output});
 }catch{return Response.json({error:'접속 정보를 확인해 주세요.'},{status:400,headers});}
}
