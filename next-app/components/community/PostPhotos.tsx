'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useEffect,useRef,useState,type PointerEvent,type ReactNode} from 'react';
import {ErrorNote,Modal} from '../Ui';
import {plazaPhoto} from '../../lib/community-photo';
import {mosaicRect} from '../../lib/community';
import {imageSource} from '../../lib/activity-photo';

function Mosaic({source,onClose,onDone}:{source:string;onClose:()=>void;onDone:(value:string)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),history=useRef<ImageData[]>([]),start=useRef<{x:number;y:number;clientX:number;clientY:number}|null>(null);
 const [ready,setReady]=useState(false),[count,setCount]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selection,setSelection]=useState<{left:number;top:number;width:number;height:number}|null>(null);
 useEffect(()=>{let active=true;const img=new Image();if(/^https?:/.test(source))img.crossOrigin='anonymous';img.onload=()=>{if(!active)return;const cv=canvas.current,ctx=cv?.getContext('2d');if(!cv||!ctx){setError('사진을 처리하지 못했어요.');return;}cv.width=img.width;cv.height=img.height;ctx.drawImage(img,0,0);setReady(true);};img.onerror=()=>{if(active)setError('사진을 읽지 못했어요.');};img.src=source;return()=>{active=false;};},[source]);
 function point(event:PointerEvent<HTMLCanvasElement>){const cv=event.currentTarget,r=cv.getBoundingClientRect();return{x:(event.clientX-r.left)*cv.width/r.width,y:(event.clientY-r.top)*cv.height/r.height,clientX:event.clientX,clientY:event.clientY};}
 function finish(event:PointerEvent<HTMLCanvasElement>){const s=start.current;start.current=null;setSelection(null);if(!s||busy)return;const cv=event.currentTarget,ctx=cv.getContext('2d');if(!ctx)return;const p=point(event),r=mosaicRect(cv.width,cv.height,s,p,Math.hypot(s.clientX-p.clientX,s.clientY-p.clientY)<12);if(r.w<2||r.h<2)return;
  try{const snapshot=ctx.getImageData(0,0,cv.width,cv.height),tiny=document.createElement('canvas'),small=tiny.getContext('2d');if(!small)throw Error('사진을 처리하지 못했어요.');const block=Math.max(8,Math.round(Math.max(cv.width,cv.height)/45));tiny.width=Math.ceil(r.w/block);tiny.height=Math.ceil(r.h/block);small.drawImage(cv,r.x,r.y,r.w,r.h,0,0,tiny.width,tiny.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(tiny,0,0,tiny.width,tiny.height,r.x,r.y,r.w,r.h);ctx.imageSmoothingEnabled=true;history.current.push(snapshot);setCount(history.current.length);}catch{setError('이 사진은 모자이크를 처리하지 못했어요. 기기에서 사진을 다시 선택해 주세요.');}
 }
 async function done(){if(!count){onClose();return;}setBusy(true);setError('');try{onDone(await plazaPhoto(canvas.current!.toDataURL('image/jpeg',.9)));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <Modal title="모자이크" closeLabel="취소" onClose={onClose} busy={busy}>
  <p>가릴 얼굴을 <b>손가락으로 드래그</b>해 네모로 감싸거나, <b>톡 누르세요</b>.</p>
  <ErrorNote message={error}/>
  <div className="mosaic-frame">
   <canvas ref={canvas} aria-label="모자이크할 사진" onPointerDown={e=>{if(!ready||busy)return;e.currentTarget.setPointerCapture(e.pointerId);start.current=point(e);}} onPointerMove={e=>{const s=start.current;if(!s)return;const r=e.currentTarget.getBoundingClientRect();setSelection({left:Math.min(s.clientX,e.clientX)-r.left,top:Math.min(s.clientY,e.clientY)-r.top,width:Math.abs(s.clientX-e.clientX),height:Math.abs(s.clientY-e.clientY)});}} onPointerUp={finish} onPointerCancel={()=>{start.current=null;setSelection(null);}}/>
   {selection?<span className="mosaic-selection" style={selection}/>:null}
  </div>
  <p aria-live="polite">모자이크 {count}곳</p>
  <div className="toolbar">
   <button type="button" className="secondary" disabled={!count||busy} onClick={()=>{const last=history.current.pop();if(last)canvas.current?.getContext('2d')?.putImageData(last,0,0);setCount(history.current.length);}}>↶ 되돌리기</button>
   <button type="button" className="primary" disabled={!ready||busy} onClick={done}>{busy?'처리 중…':'완료'}</button>
  </div>
 </Modal>;
}

export default function PostPhotos({photos,onChange,disabled=false,onBusy,maxPhotos=4,admin=false,onMosaicApplied,photoHint}:{photos:string[];onChange:(photos:string[])=>void;disabled?:boolean;onBusy:(busy:boolean)=>void;maxPhotos?:number;admin?:boolean;onMosaicApplied?:()=>void;photoHint?:ReactNode}){
 const [busy,setBusy]=useState(false),pending=useRef(false),[error,setError]=useState(''),[mosaic,setMosaic]=useState<number|null>(null);
 async function files(list:FileList|null,replace?:number){if(!list?.length||pending.current)return;pending.current=true;setBusy(true);onBusy(true);setError('');const next=[...photos];try{for(const file of Array.from(list).slice(0,replace===undefined?maxPhotos-next.length:1)){const photo=await plazaPhoto(file);if(replace===undefined)next.push(photo);else next[replace]=photo;onChange([...next]);}}catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);onBusy(false);}}
 function startMosaic(index:number){setMosaic(index);onBusy(true);}
 function removePhoto(index:number){if(!admin||window.confirm('이 사진을 지울까요?'))onChange(photos.filter((_,n)=>n!==index));}
 return <section className="post-photos">
  {admin?<>
   <div className="pz-f-hint">사진을 누르면 크게 열려 <b>얼굴·이름·전화번호</b> 등을 드래그해 모자이크할 수 있어요. 여러 번 해도 돼요.</div>
   <div className="pz-ap-list">{photos.length?photos.map((photo,i)=><div className="pz-ap-item" key={i}>
    <button type="button" className="classic-admin-photo-preview" aria-label={`사진 ${i+1} 모자이크`} disabled={disabled||busy} onClick={()=>startMosaic(i)}><img src={appPath(imageSource(photo))} alt="" loading="lazy"/></button>
    <div className="pz-ap-btns">
     <button type="button" disabled={disabled||busy} onClick={()=>startMosaic(i)}>🔲 모자이크</button>
     <label className="classic-admin-photo-replace">🔄 교체<input className="sr-only" type="file" accept="image/*" aria-label={`사진 ${i+1} 교체`} disabled={disabled||busy} onChange={e=>{void files(e.currentTarget.files,i);e.currentTarget.value='';}}/></label>
     {i>0?<button type="button" disabled={disabled||busy} onClick={()=>onChange([photo,...photos.slice(0,i),...photos.slice(i+1)])}>⭐ 대표로</button>:null}
     <button type="button" className="danger" disabled={disabled||busy} onClick={()=>removePhoto(i)}>🗑️ 삭제</button>
    </div>
   </div>):<div className="pz-empty">사진이 없어요.</div>}</div>
   {photos.length<maxPhotos?<label className="pz-f-add classic-admin-photo-add">📷 사진 추가 ({photos.length}/{maxPhotos})<input className="sr-only" aria-label="사진 추가" type="file" accept="image/*" multiple disabled={disabled||busy} onChange={e=>{void files(e.currentTarget.files);e.currentTarget.value='';}}/></label>:null}
  </>:<>
  <div className="pz-f-lbl">사진 <small>(최대 {maxPhotos}장)</small></div>
  {photoHint??<p className="pz-f-hint">사진 아래 <b>[모자이크]</b>를 누르면 원하는 사람 얼굴만 가릴 수 있어요.</p>}
  <div className="pz-f-photos">{photos.map((photo,i)=><div className="pz-f-ph" key={i}>
    <label className="classic-photo-replace">
      <img src={appPath(imageSource(photo))} alt={`첨부 사진 ${i+1}`} loading="lazy"/>
      <input className="sr-only" type="file" accept="image/*" aria-label={`사진 ${i+1} 바꾸기`} disabled={disabled||busy} onChange={e=>{
        void files(e.currentTarget.files,i);e.currentTarget.value='';
      }}/>
    </label>
    <button type="button" disabled={disabled||busy} aria-label={`사진 ${i+1} 삭제`} onClick={()=>removePhoto(i)}>✕</button>
    <button type="button" className="pz-f-mz" disabled={disabled||busy} aria-label={`사진 ${i+1} 모자이크`} onClick={()=>startMosaic(i)}>모자이크</button>
  </div>)}{photos.length<maxPhotos?<label className="pz-f-add"><span aria-hidden="true">📷</span>{photos.length}/{maxPhotos}
    <input className="sr-only" aria-label="사진 추가" type="file" accept="image/*" multiple disabled={disabled||busy} onChange={e=>{void files(e.currentTarget.files);e.currentTarget.value='';}}/>
  </label>:null}</div></>}
  {busy?<p role="status">사진을 준비하고 있어요.</p>:null}<ErrorNote message={error}/>
  {mosaic!==null?<Mosaic source={photos[mosaic]} onClose={()=>{setMosaic(null);onBusy(false);}} onDone={value=>{
   onMosaicApplied?.();
   onChange(photos.map((p,i)=>i===mosaic?value:p));
   setMosaic(null);onBusy(false);
  }}/>:null}
 </section>;
}
