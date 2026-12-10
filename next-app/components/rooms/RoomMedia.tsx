'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useRoomSession} from './RoomArea';

const photoExtensions: Record<string, string> = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};

function FileLabel({name,size,busy}:{name:string;size:number;busy:boolean}){
 const extension=name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase()||'';
 let label=extension.toUpperCase().slice(0,4),color='#6B7280';
 if(extension.startsWith('hw')){label='한글';color='#1F7BD8';}
 else if(extension.startsWith('pp'))color='#D24726';
 else if(extension==='pdf')color='#E5252A';
 const displaySize=size>=1048576?(size/1048576).toFixed(1)+'MB':Math.max(1,Math.round(size/1024))+'KB';
 return <>
   <span className="ic" style={{background:color}}>{label}</span>
   <span className="m"><b>{name}</b>{size>0?<small>{displaySize}</small>:null}</span>
   <span className="dl">{busy?'확인 중…':'받기 ⬇'}</span>
 </>;
}
export default function RoomMedia({targetId,id,kind,name,size=0,onDownloadError}:{targetId:string;id:number;kind:'photo'|'file';name:string;size?:number;onDownloadError:(message:string,error:boolean)=>void}){
 const {session}=useRoomSession(),element=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false),[preview,setPreview]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),alive=useRef(true),downloads=useRef(new Set<string>());
 const load=useCallback(async(variant:string,signal?:AbortSignal)=>{
  const response=await fetch(appPath('/api/room-attachment'),{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({_tk:session.token,targetId,id,kind,variant})});
  if(!response.ok){const data=await response.json();throw Error(data.error||'첨부를 열지 못했어요.');}const encoded=response.headers.get('content-disposition')?.match(/filename\*=UTF-8''([^;]+)/)?.[1];return {blob:await response.blob(),filename:encoded?decodeURIComponent(encoded):name};
 },[session.token,targetId,id,kind,name]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;for(const url of downloads.current)URL.revokeObjectURL(url);downloads.current.clear();};},[]);
 useEffect(()=>{if(kind!=='photo'||!element.current)return;const observer=new IntersectionObserver(rows=>{if(rows.some(r=>r.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'100px'});observer.observe(element.current);return()=>observer.disconnect();},[kind]);
 useEffect(()=>{
  if(kind!=='photo'||!visible)return;const controller=new AbortController();let url='';
  void load('preview',controller.signal).then(({blob})=>{if(controller.signal.aborted)return;url=URL.createObjectURL(blob);setPreview(url);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
 // 같은 세션/방/메시지의 미리보기만 유지한다. 전체 방 새로고침마다 파일을 다시 받지 않는다.
 },[load,kind,visible]);
 async function download(){if(busy)return;setBusy(true);try{const {blob,filename}=await load('original');if(!alive.current)return;const url=URL.createObjectURL(blob);downloads.current.add(url);const a=document.createElement('a');a.href=url;a.download=kind==='photo'?`대화사진.${photoExtensions[blob.type]||'jpg'}`:filename;a.click();setTimeout(()=>{URL.revokeObjectURL(url);downloads.current.delete(url);},60000);}catch(e){if(alive.current)onDownloadError((e as Error).message,true);}finally{if(alive.current)setBusy(false);}}
 return <div ref={element}>
  {kind==='photo'?(preview?<img src={appPath(preview)} alt="대화 사진" decoding="async"/>:<p>사진을 확인하고 있어요.</p>):null}
  <button className={kind==='file'?'tr-file':'text-button'} type="button" disabled={busy} onClick={()=>void download()}>
   {kind==='file'?<FileLabel name={name} size={size} busy={busy}/>:busy?'확인 중…':'사진 원본 받기'}
  </button>
  {error?<p role="alert">{error}</p>:null}
 </div>;
}
