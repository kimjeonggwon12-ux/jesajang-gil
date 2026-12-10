'use client';
import {useAppPathname as usePathname} from '../../lib/use-app-pathname';
import {appStorage} from '../../../shared/app-path.mjs';
import {useEffect,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import ClassicSectionHeader from './ClassicSectionHeader';
import {STATUS_TOOLS_PATH} from '../../lib/classic-navigation.mjs';
import {useQuery} from '../../lib/use-query';
import type {EmAccess} from '../../lib/edu-mgmt';
const tabs=[['opening','개강피드백','/admin?view=opening'],['activity','활동 현황','/admin?view=activity'],['teachers','교사 현황','/admin/required-education'],['events','행사일정','/calendar?tab=manage'],['attendance','교육QR','/admin/attendance'],['eduReport','공무결석현황','/admin/edu-report'],['rooms','도우미연결','/admin/reports?tab=rooms&view=helper']];
// 원본 HTML의 탭 이름만 저장한다. 회원과 보고 자료는 저장하지 않는다.
const storedTabs:Record<string,string>={opening:'openfb',activity:'dist',teachers:'edu',events:'calAdmin',attendance:'attend',eduReport:'eduReport',rooms:'rooms'};
function AdminLanding({children,accessPending,showEducationReport}:{children:ReactNode;accessPending:boolean;showEducationReport:boolean}){
 const router=useRouter(),[ready,setReady]=useState(false);
 useEffect(()=>{
   let saved='';
   try{saved=appStorage(sessionStorage).getItem('adm_sub')||'';}catch{}
   if(saved==='eduReport'&&accessPending)return;
   const tab=tabs.find(([key])=>storedTabs[key]===saved);
   if(tab&&tab[0]!=='opening'&&(tab[0]!=='eduReport'||showEducationReport))router.replace(tab[2]);
   else setReady(true);
 },[accessPending,showEducationReport,router]);
 return ready?children:<p role="status">관리자 화면을 여는 중이에요.</p>;
}
export default function ClassicAdminFrame({children,isAdmin}:{children:ReactNode;isAdmin:boolean}){
 const em=useQuery<EmAccess>('eduMgmtAccess',{},isAdmin);
 return <ClassicAdminLayout isAdmin={isAdmin} accessPending={em.loading} showEducationReport={!!(em.data?.enabled&&em.data.visible)}>{children}</ClassicAdminLayout>;
}
export function ClassicAdminLayout({children,isAdmin,showEducationReport,accessPending=false}:{children:ReactNode;isAdmin:boolean;accessPending?:boolean;showCourses?:boolean;showEducationReport:boolean}){
 const path=usePathname(),params=useSearchParams(),shown=tabs.filter(([id])=>(id!=='eduReport'||showEducationReport));
 const key=path==='/admin'?(params.get('view')==='activity'?'activity':'opening'):path==='/status'||path===STATUS_TOOLS_PATH?'activity':path.startsWith('/admin/required-education')||path.startsWith('/admin/roster')||path==='/members'?'teachers':path==='/admin/attendance'?'attendance':path==='/admin/edu-report'?'eduReport':path==='/calendar'&&['manage','report','ads'].includes(params.get('tab')||'')?'events':path==='/rooms'&&params.get('view')==='opening'?'opening':path==='/admin/reports'?'rooms':path==='/admin/education'?'education':path.startsWith('/admin')?'other':'';
 const landing=path==='/admin'&&!params.get('view');
 useEffect(()=>{
   if(isAdmin&&!landing&&storedTabs[key]&&(key!=='eduReport'||showEducationReport)){
     try{appStorage(sessionStorage).setItem('adm_sub',storedTabs[key]);}catch{}
   }
 },[key,isAdmin,landing,showEducationReport]);
 if(!isAdmin||!key)return children;
 return <section id="sec-admin"><ClassicSectionHeader title="관리자"/><nav id="admin-subtabs" className="kko-tabs l2 fit" aria-label="관리자 업무">{shown.map(([id,label,href])=><Link prefetch={false} key={id} href={href} className={'kko-tab'+(key===id?' kko-tab-active on':'')} aria-current={key===id?'page':undefined}>{label}</Link>)}</nav><div className="classic-admin-content">{landing?<AdminLanding accessPending={accessPending} showEducationReport={showEducationReport}>{children}</AdminLanding>:children}</div></section>;
}
