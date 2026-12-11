'use client';
import {useEffect,useRef,useState,type ReactNode,type CSSProperties} from 'react';
import {useMember} from '../MemberArea';
import {esc} from '../../lib/learning-content.mjs';
export default function ProtectedLibrary({children,watermarkEnabled=true}:{children:ReactNode;watermarkEnabled?:boolean}){
 const {session}=useMember(),[watermark,setWatermark]=useState(''),root=useRef<HTMLDivElement>(null);
 const name=session.account.name,memberId=session.account.memberId;
 useEffect(()=>{
  const who=name||'교사광장',id=memberId.replace(/[^0-9]/g,'').slice(-5),day=new Date(Date.now()+9*3600e3).toISOString().slice(0,10).replace(/-/g,'.');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="368" height="240"><g transform="rotate(-24 184 120)" fill="#111" fill-opacity="0.11" font-family="Malgun Gothic, sans-serif" font-weight="700" text-anchor="middle"><text x="184" y="115" font-size="17">${esc(who)} ${esc(id)}</text><text x="184" y="137" font-size="12">교사광장 · ${day}</text></g></svg>`;
  setWatermark(watermarkEnabled?`url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`:'');
  const field=(t:EventTarget|null)=>t instanceof Element&&!!t.closest('input,textarea,[contenteditable="true"]');
  const prevent=(event:Event)=>{if(root.current?.contains(event.target as Node)&&!field(event.target))event.preventDefault();};
  const keyboard=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&['c','x','p','s','a'].includes(event.key.toLowerCase())&&root.current?.contains(document.activeElement)&&!field(event.target))event.preventDefault();};
  const events=['copy','cut','contextmenu','dragstart','selectstart'];
  events.forEach(type=>document.addEventListener(type,prevent,true));document.addEventListener('keydown',keyboard,true);
  // 최신 A의 12/9 기준: 창 전환/화면 캡처 시 흐림은 사용하지 않는다. 인쇄 차단은 CSS로 유지한다.
  return()=>{events.forEach(type=>document.removeEventListener(type,prevent,true));document.removeEventListener('keydown',keyboard,true);};
 },[name,memberId,watermarkEnabled]);
 return <div ref={root} className="learning-protected" style={{'--library-watermark':watermarkEnabled?watermark:'none'} as CSSProperties}>{children}</div>;
}
