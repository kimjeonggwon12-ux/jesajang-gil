'use client';
import {useRef} from 'react';
import {ClassicAccountActions} from './ClassicIdentity';
import ClassicIcon from './ClassicIcon';
import {DesktopPlazaSearch} from './ClassicNavigation';

export default function ClassicPlazaHeader({title,search,onSearch,onSubmit}:{title:string;search?:string;onSearch?:(text:string)=>void;onSubmit?:()=>void}){
 const mobileSearch=useRef<HTMLInputElement>(null);
 function searchForm(className:string,mobile=false){
  return <form className={className} onSubmit={e=>{e.preventDefault();e.currentTarget.querySelector('input')?.blur();onSubmit?.();}}>
   <input ref={mobile?mobileSearch:undefined} aria-label="게시글 검색" type="search" placeholder="검색" maxLength={40} value={search||''} onChange={e=>onSearch?.(e.target.value)}/>
   <button aria-label="검색" type={mobile?'button':'submit'} onPointerDown={mobile?event=>{
    if(event.button!==0)return;
    // 버튼의 기본 포커스로 검색창이 먼저 펼쳐지면 포인터가 버튼을 벗어날 수 있다.
    event.preventDefault();
    mobileSearch.current?.focus();
   }:undefined} onClick={mobile?()=>mobileSearch.current?.focus():undefined}>
    <svg className="lucide-i" style={{width:18,height:18,color:'#868B94'}} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
     <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
    </svg>
   </button>
  </form>;
 }
 return <div className="pz-appbar"><div className="pz-appbar-row">
  <div className="pz-logo"><span className="room-ic"><ClassicIcon name={title==='사례'?'story':title==='함께'?'join':'calendar'}/></span><span>{title}</span></div>
  {onSearch?<>{searchForm('pz-search',true)}<DesktopPlazaSearch>{searchForm('classic-desktop-search')}</DesktopPlazaSearch></>:null}
  <div className="pz-appbar-actions"><ClassicAccountActions/></div>
 </div></div>;
}
