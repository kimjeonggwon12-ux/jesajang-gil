'use client';

import {Suspense,useEffect,useState} from 'react';
import RequiredEducationAdmin from '../../../../components/education/RequiredEducationAdmin';
import TeacherOverview from '../../../../components/education/TeacherOverview';
import rosterStyles from '../../../../components/education/TeacherOverview.module.css';
import RosterAdmin from '../../../../components/roster/RosterAdmin';
import {useMember} from '../../../../components/MemberArea';

export default function Page(){
 const {access}=useMember();
 const [opened,setOpened]=useState(false);
 const [tab,setTab]=useState({current:'overview',completionOpened:false});
 const openCompletion=()=>setTab({current:'completion',completionOpened:true});

 useEffect(()=>{
  const query=new URLSearchParams(location.search);
  if(query.get('view')==='completion')openCompletion();
  if(query.get('tab')==='data')setOpened(true);
 },[]);

 if(!access.isAdmin)return <RequiredEducationAdmin/>;

 return <>
   <details className="edu-roster-box" open={opened} onToggle={event=>setOpened(event.currentTarget.open)}>
    <summary>📋 교사명단 <small>찾기·고치기·추가·엑셀 반영</small></summary>
    {opened&&<Suspense fallback={<p role="status">명단을 여는 중이에요.</p>}><RosterAdmin/></Suspense>}
   </details>
  <div className={`teacher-admin-workspace ${rosterStyles.workspace}`}>
   <nav className={rosterStyles.tabs} aria-label="교사 관리 보기">
   <button type="button" aria-pressed={tab.current==='overview'} onClick={()=>setTab(current=>({...current,current:'overview'}))}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 20v-5m8 5V4m8 16V9"/></svg>
    전체 현황
   </button>
   <button type="button" aria-pressed={tab.current==='completion'} onClick={openCompletion}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h3v18H5V4h3m1 7h.01M9 16h.01M13 11h3m-3 5h3"/></svg>
    이수 관리
   </button>
  </nav>
   {tab.current==='overview' && <TeacherOverview/>}
   {tab.completionOpened && <div hidden={tab.current!=='completion'}><RequiredEducationAdmin/></div>}
  </div>
 </>;
}
