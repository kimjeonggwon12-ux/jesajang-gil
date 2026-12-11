// 호스트 변경 때만 사용하는 기기 자료 전달. 서버 업무 행은 만들거나 고치지 않는다.
export const LEGACY_ORIGIN='https://jesajang-gil.vercel.app';
export const HOST_TARGET='https://edu.scjthomas.kr/teachers';
export const MAX_HANDOFF_BYTES=8*1024*1024;
export function localHandoffKey(key){return /^(pd_tk_v1|podo_member|podo_pin|gs_prog|nw_seen_gospel|nw_seen_gbguide|ts_join_seen_v1|ts_tier_start_v1|trSideW|pz_etc|pz_fold)$/.test(key)||/^ts_rp_drafts_[0-9 -]{1,60}$/.test(key)||/^att_guest:[a-zA-Z0-9_-]{1,80}$/.test(key)||/^ts_(?:gospel|guide|tier)[a-z0-9_:-]{0,100}$/i.test(key);}
export function sessionHandoffKey(key){return /^(pd_in|pd_visit|adm_sub|xm_snow|tr_fb_seen)$/.test(key)||/^ts-coach-summary:[a-f0-9]{64}$/.test(key);}
export function handoffPath(value){
 if(typeof value!=='string'||value.length>4096||!value.startsWith('/')||value.startsWith('//')||/[\\\r\n\0]/.test(value))throw Error('이동할 화면을 확인해 주세요.');
 const u=new URL(value,'https://handoff.invalid');if(u.origin!=='https://handoff.invalid'||u.pathname.startsWith('/host-')||u.pathname.startsWith('/api'))return '/activities';
 return u.pathname+u.search+u.hash;
}
export function sanitizeHandoff(value){
 if(!value||value.version!==1||!Array.isArray(value.local)||!Array.isArray(value.session)||value.local.length>1000||value.session.length>1000)throw Error('이 기기의 이전 자료를 확인해 주세요.');
 const clean=(rows,accept)=>{const seen=new Set();return rows.map(row=>{if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||typeof row[1]!=='string'||!accept(row[0])||seen.has(row[0]))throw Error('허용된 기기 자료만 옮길 수 있어요.');seen.add(row[0]);if(row[0]==='podo_pin'){let pin;try{pin=JSON.parse(row[1]);}catch{}if(!pin||typeof pin.id!=='string'||typeof pin.ver!=='string'||Object.keys(pin).some(k=>!['id','ver'].includes(k)))throw Error('PIN 입력 보조 정보를 확인해 주세요.');}return row;});};
 const out={version:1,path:handoffPath(value.path),local:clean(value.local,localHandoffKey),session:clean(value.session,sessionHandoffKey)};
 if(new TextEncoder().encode(JSON.stringify(out)).length>MAX_HANDOFF_BYTES)throw Error('이 기기의 이전 자료가 너무 커요.');return out;
}
export function collectHostHandoff(storage,tab,path){
 const collect=(source,accept)=>{const rows=[];for(let i=0;i<source.length;i++){const k=source.key(i);if(k&&accept(k)){const v=source.getItem(k);if(v!==null){if(k==='podo_pin'){try{const p=JSON.parse(v);if(!p||typeof p.id!=='string'||typeof p.ver!=='string')continue;rows.push([k,JSON.stringify({id:p.id,ver:p.ver})]);}catch{continue;}}else rows.push([k,v]);}}}return rows;};
 return sanitizeHandoff({version:1,path,local:collect(storage,localHandoffKey),session:collect(tab,sessionHandoffKey)});
}
export function applyHostHandoff(payload,local,session,prefix='/teachers:'){
 // 자기 실행에 필요한 외부 함수/전역을 사용하지 않는다. 같은 코드를 실제 첫 출처 HTML에서도 실행한다.
 const changes=[],auth=new Set(['pd_tk_v1','podo_member','podo_pin']),hasSession=!!local.getItem(prefix+'pd_tk_v1');
 const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return(h>>>0).toString(16);};
 const put=(store,key,value)=>{const before=store.getItem(key);if(before===value)return;changes.push({store,key,before});store.setItem(key,value);};
 try{
  for(const [key,value]of payload.local){const k=prefix+key,before=local.getItem(k);if(auth.has(key)){if(!hasSession)put(local,k,value);continue;}
   if(before===null){put(local,k,value);continue;}if(before===value)continue;
   if(key.startsWith('ts_rp_drafts_')){const a=JSON.parse(before),b=JSON.parse(value);if(!Array.isArray(a)||!Array.isArray(b))throw Error('임시 저장을 확인해 주세요.');const rows=[...a];for(const item of b){if(!item||typeof item.id!=='string')throw Error('임시 저장을 확인해 주세요.');const same=rows.find(x=>x?.id===item.id);if(!same)rows.push(item);else if(JSON.stringify(same)!==JSON.stringify(item)){const id='host-'+item.id+'-'+hash(JSON.stringify(item));if(!rows.some(x=>x?.id===id))rows.push({...item,id});}}put(local,k,JSON.stringify(rows));}
   else if(key==='gs_prog'){const a=JSON.parse(value),b=JSON.parse(before);if(a&&b&&!Array.isArray(a)&&!Array.isArray(b)&&typeof a==='object'&&typeof b==='object')put(local,k,JSON.stringify({...a,...b}));}
  }
  for(const [key,value]of payload.session)if(session.getItem(prefix+key)===null)put(session,prefix+key,value);
  return {changed:changes.length};
 }catch(error){for(const {store,key,before}of changes.reverse())try{before===null?store.removeItem(key):store.setItem(key,before);}catch{}throw error;}
}
export function startHostHandoff(win,target=HOST_TARGET){
 const payload=collectHostHandoff(win.localStorage,win.sessionStorage,win.location.pathname+win.location.search+win.location.hash);
 // 기존 페이지의 same-origin 정책은 교차 출처 폼의 Origin을 null로 만든다.
 // 이 이동에서만 출처(경로/검색 제외)를 보내 엄격한 수신 출처 검사를 유지한다.
 const policy=win.document.createElement('meta');policy.name='referrer';policy.content='strict-origin-when-cross-origin';win.document.head.append(policy);
 const form=win.document.createElement('form');form.method='POST';form.action=target+'/host-handoff/';
 const input=win.document.createElement('input');input.type='hidden';input.name='payload';input.value=JSON.stringify(payload);form.append(input);win.document.body.append(form);form.submit();
 // 원래 출처의 세션·임시저장은 지우지 않는다. 뒤로 가기/실패에도 보관된다.
}
export function handoffHtml(payload,nonce){
 const json=JSON.stringify(payload).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const destination='/teachers'+payload.path;
 return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>교사광장</title><style>body{font-family:system-ui,sans-serif;margin:15vh auto;max-width:36em;padding:24px;color:#214039}button{padding:12px 20px}</style><h1>교사광장으로 이동하고 있어요</h1><p id="message">이 기기의 로그인 정보와 임시 저장을 이어받고 있어요.</p><button id="retry" hidden>다시 확인</button><script nonce="${nonce}">const data=${json};const apply=${applyHostHandoff.toString()};function go(){try{apply(data,localStorage,sessionStorage);location.replace(${JSON.stringify(destination)});}catch{document.getElementById('message').textContent='이 기기의 저장 공간을 확인해 주세요. 이전 사이트의 로그인 정보와 임시 저장은 그대로 남아 있어요.';document.getElementById('retry').hidden=false;}}document.getElementById('retry').onclick=go;go();</script></html>`;
}
