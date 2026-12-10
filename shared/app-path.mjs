// 기본 운영 주소는 그대로 두고, 별도 빌드에서만 프로그램 경로를 사용한다.
export function normalizeBasePath(value='') {
 if(value==='')return '';
 if(typeof value!=='string'||!/^\/[a-z][a-z0-9-]*(?:\/[a-z][a-z0-9-]*)*$/.test(value))throw Error('프로그램 기준 경로를 확인하세요.');
 return value;
}
export function createAppPaths(value='') {
 const base=normalizeBasePath(value),prefix=base?base+':':'';
 const path=value=>typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')&&base&&value!==base&&!value.startsWith(base+'/')&&!value.startsWith(base+'?')&&!value.startsWith(base+'#')?base+value:value;
 const relative=value=>base&&typeof value==='string'&&(value===base||value.startsWith(base+'/'))?(value.slice(base.length).replace(/\/+$/,'')||'/'):value;
 const key=value=>prefix+value;
 const storage=original=>{
  if(!base)return original;
  const keys=()=>Array.from({length:original.length},(_,i)=>original.key(i)).filter(k=>typeof k==='string'&&k.startsWith(prefix));
  return {get length(){return keys().length;},key:i=>keys()[i]?.slice(prefix.length)??null,
   getItem:k=>original.getItem(key(k)),setItem:(k,v)=>original.setItem(key(k),v),removeItem:k=>original.removeItem(key(k)),clear:()=>{for(const k of keys())original.removeItem(k);}};
 };
 return {base,path,relative,key,storage};
}
export const APP_BASE_PATH=normalizeBasePath(process.env.NEXT_PUBLIC_APP_BASE_PATH||'');
export const {path:appPath,relative:appRelativePath,key:appStorageKey,storage:appStorage}=createAppPaths(APP_BASE_PATH);
