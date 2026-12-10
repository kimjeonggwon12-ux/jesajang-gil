'use client';
import {useAppPathname as usePathname} from '../../lib/use-app-pathname';
import {appStorage} from '../../../shared/app-path.mjs';
import Link from 'next/link';
import {ClassicAccountLink,ClassicTierBadge} from './ClassicIdentity';
import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useSearchParams} from 'next/navigation';
import {classicMenuTab,classicNav,classicSection} from '../../lib/classic-navigation.mjs';
import {useGospelGuideNew} from '../../lib/gospel-guide-news';
import {useNotices} from '../home/NoticeProvider';
import {ClassicInstallButton} from './ClassicDeviceButtons';
import ClassicIcon,{type ClassicIconName} from './ClassicIcon';
const MobileMenuTarget = createContext<HTMLDivElement|null>(null);
type RegisterMenuSlot=(node:HTMLDivElement|null)=>void|(()=>void);
const SetMobileMenuTarget = createContext<RegisterMenuSlot|null>(null);
const PlazaSearchTarget = createContext<HTMLDivElement|null>(null);
const SetPlazaSearchTarget = createContext<((node:HTMLDivElement|null)=>void)|null>(null);

export function MobileMenuPlacement({children}:{children:ReactNode}){
 const [slots,setSlots]=useState<HTMLDivElement[]>([]);
 const [plazaSearchTarget,setPlazaSearchTarget]=useState<HTMLDivElement|null>(null);
 const register=useCallback<RegisterMenuSlot>(node=>{
   if(!node)return;
   setSlots(previous=>[...previous,node]);
   return ()=>setSlots(previous=>previous.filter(slot=>slot!==node));
 },[]);
 const target=slots.at(-1)??null;
 return <SetMobileMenuTarget.Provider value={register}><MobileMenuTarget.Provider value={target}>
  <SetPlazaSearchTarget.Provider value={setPlazaSearchTarget}><PlazaSearchTarget.Provider value={plazaSearchTarget}>{children}</PlazaSearchTarget.Provider></SetPlazaSearchTarget.Provider>
 </MobileMenuTarget.Provider></SetMobileMenuTarget.Provider>;
}
export function MobileMenuSlot({className}:{className:string}){
 const setTarget=useContext(SetMobileMenuTarget);
 return <div ref={setTarget} className={className}/>;
}
export function DesktopPlazaSearch({children}:{children:ReactNode}){
 const target=useContext(PlazaSearchTarget);
 return target?createPortal(children,target):null;
}
export default function ClassicNavigation({name,tier,isAdmin,logout}:{name:string;tier?:string;isAdmin:boolean;logout:()=>void}){
 const notice=useNotices(),counts=notice.counts,index=notice.data;
 const guideNew=useGospelGuideNew();
 const path=usePathname(),search=useSearchParams(),section=classicSection(path,search.toString());
 const active=classicMenuTab(section==='admin'&&!isAdmin&&['/rooms','/status'].includes(path)?'activity':section);
 const items=classicNav(isAdmin),plaza=['calendar','story'].includes(active),title=items.find(i=>i.id===active)?.label||'교사광장';
 const [joinSeen,setJoinSeen]=useState(true);
 useEffect(()=>{
   try{
     if(section==='join')appStorage(localStorage).setItem('ts_join_seen_v1','1');
     setJoinSeen(!!appStorage(localStorage).getItem('ts_join_seen_v1'));
   }catch{}
 },[section]);
 const newInTab:Record<string,boolean>={
   calendar:!!counts?.board,
   story:!!counts?.story,
   join:!joinSeen||!!counts?.etc,
   connect:!!(index?.connect.total||counts?.find||counts?.helps),
   activity:!!index?.marks.room,
   textbook:!!counts?.library,
 };
 const showBadge=(id:string)=>id!==active&&newInTab[id];
 const target=useContext(MobileMenuTarget);
 const setPlazaSearchTarget=useContext(SetPlazaSearchTarget);
 const mobileMenu=<nav id="bottomTabBar" aria-label="모바일 주 메뉴">{items.map(item=><Link prefetch={false} key={item.id} href={item.href} className={'tab'+(active===item.id?' tab-active':'')} aria-label={item.id==='textbook'?'교재와 영상':item.label} aria-current={active===item.id?'page':undefined}><span className="tab-icon"><ClassicIcon name={item.id as ClassicIconName}/>{showBadge(item.id)?<small className="classic-nav-badge mobile">N</small>:null}{item.id==='calendar'&&guideNew?<b className="classic-nav-guide-new">NEW</b>:null}</span><span className="tab-label">{item.label}</span></Link>)}</nav>;
 return <><header className="dk-nav"><div className="dk-nav-in"><Link href="/calendar" prefetch={false} className="dk-logo">{plaza?<><span className="room-ic"><ClassicIcon name={active as ClassicIconName}/></span>{title}</>:<><i>✦</i>교사광장</>}</Link><nav className="pz-gnb" aria-label="주 메뉴">{items.map(item=><Link key={item.id} prefetch={false} href={item.href} className={active===item.id?'on':''} aria-current={active===item.id?'page':undefined}>{item.label}{showBadge(item.id)?<small className="classic-nav-badge">N</small>:null}</Link>)}</nav>{plaza?<div ref={setPlazaSearchTarget} className={active==='calendar'?'classic-desktop-search':undefined} style={active==='calendar'?{visibility:'hidden'}:{display:'contents'}}/>:null}<ClassicInstallButton/><button className="classic-home" title="홈으로 (처음부터 다시)" aria-label="홈으로 (처음부터 다시)" onClick={logout}><ClassicIcon name="home"/></button><ClassicAccountLink className="dk-acc"><span className="classic-account-label"><b>{name}</b><ClassicTierBadge tier={tier}/></span><ClassicIcon name="account"/></ClassicAccountLink></div></header>
 {target?createPortal(mobileMenu,target):mobileMenu}</>;
}
