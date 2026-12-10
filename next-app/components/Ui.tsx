'use client';
import {appPath} from '../../shared/app-path.mjs';
import {useEffect,useId,useRef,type ReactNode} from 'react';
import {useDialogHistory,useRootHistory} from '../lib/use-dialog-history';
import type {DialogAddress} from '../lib/dialog-history';
export function ExitNotice({token}:{token:string}){const message=useRootHistory(token);return message?<p className="exit-notice" role="status">{message}</p>:null;}
export function AppToast({message,error=false,onDismiss}:{message:string;error?:boolean;onDismiss:()=>void}){
 useEffect(()=>{
  if(!message)return;
  const timeout=window.setTimeout(onDismiss,2600);
  return ()=>window.clearTimeout(timeout);
 },[message,onDismiss]);
 return message?<div className="classic-app-toast" data-error={error} role={error?'alert':'status'}>{message}</div>:null;
}
export function ErrorNote({message,retry}:{message:string;retry?:()=>void}){return message?<p role="alert" className="error">{message} {retry?<button className="text-button" onClick={retry}>다시 불러오기</button>:null}</p>:null;}
export function Loading({children='불러오는 중이에요.'}:{children?:ReactNode}){return <p className="loading-card" role="status">{children}</p>;}
export function ImageZoom({src,onClose}:{src:string;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useDialogHistory(onClose);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
  return <dialog ref={ref} className="cn-lightbox classic-image-zoom" aria-label="확대 사진" onClick={onClose} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}><img src={appPath(src)} alt="확대 사진" decoding="async"/><button type="button" className="sr-only" onClick={onClose}>사진 닫기</button></dialog>;
}
export function Pager({page,pages,total,loading,onPage}:{page:number;pages:number;total:number;loading?:boolean;onPage:(page:number)=>void}) {
  return <nav className="pager" aria-label="페이지"><span>전체 {total.toLocaleString()}명 · {page} / {pages}쪽</span><div><button className="secondary" disabled={loading||page<=1} onClick={()=>onPage(page-1)}>이전</button><button className="secondary" disabled={loading||page>=pages} onClick={()=>onPage(page+1)}>다음</button></div></nav>;
}
export function Modal({title,children,onClose,busy=false,address,variant,headingAction,plazaClose,focusContent=false,sheetTitleId,videoTitleId,closeLabel='닫기'}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean;address?:DialogAddress;variant?:'activity'|'tier'|'growth'|'sheet'|'plaza'|'plaza-detail'|'install-qr'|'contact'|'video';headingAction?:ReactNode;plazaClose?:{label:string;action:()=>void};focusContent?:boolean;sheetTitleId?:string;videoTitleId?:string;closeLabel?:string}) {
  const ref=useRef<HTMLDialogElement>(null),titleId=useId();
  useDialogHistory(onClose,busy,true,address);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();if(focusContent)dialog?.focus();return()=>dialog?.close();},[focusContent]);
  const sheet=variant==='sheet';
  const providedTitleId=sheet?sheetTitleId:variant==='video'?videoTitleId:undefined;
  const contactBackdropDown=useRef(false);
  return <dialog ref={ref} id={variant==='growth'?'growthModal':undefined} tabIndex={focusContent?-1:undefined} className={'modal'+(variant?' classic-modal classic-modal-'+variant:'')+(variant==='install-qr'?' pz-qr-ov':'')} aria-labelledby={providedTitleId||titleId} onPointerDown={variant==='contact'?event=>{
    const box=event.currentTarget.getBoundingClientRect();
    contactBackdropDown.current=event.target===event.currentTarget&&(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom);
  }:undefined} onCancel={event=>{event.preventDefault();event.stopPropagation();if(!busy)onClose();}} onClick={event=>{
    if(variant==='install-qr' && !busy && event.target instanceof Element && !event.target.closest('details, button, a')){
      onClose();
      return;
    }
    if((!sheet&&variant!=='contact')||busy||event.target!==event.currentTarget)return;
    if(variant==='contact'&&!contactBackdropDown.current)return;
    const box=event.currentTarget.getBoundingClientRect();
    if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)onClose();
  }}>{variant==='activity'||sheet?<button type="button" className="classic-sheet-back" disabled={busy} onClick={onClose}>‹ 뒤로</button>:null} {variant==='install-qr'?<>
    <button type="button" className="pz-qr-ov-x" aria-label="닫기" disabled={busy} onClick={onClose}>✕</button>
    <h2 id={titleId} className="pz-qr-ov-t">{title}</h2>
  </>:variant==='plaza'||variant==='plaza-detail'?<div className="pz-ov-bar">
    {variant==='plaza-detail'?<button type="button" aria-label="뒤로" disabled={busy} onClick={onClose}>‹</button>:<button type="button" disabled={busy} onClick={plazaClose?.action||onClose}>{plazaClose?.label||'닫기'}</button>}
    <h2 id={titleId} className="t">{title}</h2>
    {headingAction}
  </div>:variant==='growth'?<h3 id={titleId} className="classic-growth-heading">{title}</h3>:providedTitleId?null:sheet||variant==='contact'||variant==='video'?<h2 id={titleId} className="sr-only">{title}</h2>:<div className="modal-heading"><h2 id={titleId}>{title}</h2><button type="button" className="secondary" aria-label={closeLabel} disabled={busy} onClick={onClose}>{variant==='activity'?<span aria-hidden="true">×</span>:closeLabel}</button></div>}{children}</dialog>;
}
export function Counts({values}:{values:Record<string,number>}){return <dl className="counts">{Object.entries(values).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value.toLocaleString()}</dd></div>)}</dl>;}
