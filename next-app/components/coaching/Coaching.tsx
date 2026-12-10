'use client';
import {useEffect,useState} from 'react';
import dynamic from 'next/dynamic';
import {useSearchParams} from 'next/navigation';
import {useMember,type CoachingTab} from '../MemberArea';
import ClassicSectionHeader from '../presentation/ClassicSectionHeader';
import ClassicContact from '../presentation/ClassicContact';
import {useQuery} from '../../lib/use-query';
import type {CoachInfo} from '../../lib/coaching';
import {ErrorNote,Loading} from '../Ui';
import StudentCoaching from './StudentCoaching';
import TeacherCoaching from './TeacherCoaching';
import CoachRequests from './CoachRequests';
import CoachInbox from './CoachInbox';
const FeedbackHistory=dynamic(()=>import('./FeedbackHistory'),{loading:()=> <Loading/>});
const LegacyChatList=dynamic(()=>import('../entry/LegacyChatList'),{loading:()=> <Loading/>});
type Tab=CoachingTab|'history'|'chats';
export default function Coaching({legacy=false,initialTab}:{legacy?:boolean;initialTab?:CoachingTab}={}){
 const {view}=useMember(),params=useSearchParams(),mode=params.get('tab');
 const entry:CoachingTab|null=mode==='student'||mode==='requests'||mode==='teacher'||mode==='inbox'?mode:params.has('target')?'student':null;
 const initial=entry||initialTab||view?.coachingTab||'student';
 const coach=useQuery<CoachInfo & {memberId?:string}>('getMyCoach');
 const [tab,setTab]=useState<Tab>(initial),[visited,setVisited]=useState<Tab[]>([initial]),[revision,setRevision]=useState(0);
 function change(next:Tab){
  setTab(next);setVisited(values=>values.includes(next)?values:[...values,next]);
  if(view&&next!=='history'&&next!=='chats')view.coachingTab=next;
 }
 useEffect(()=>{
  if(!entry)return;
  setTab(entry);setVisited(values=>values.includes(entry)?values:[...values,entry]);
 },[entry]);
 const tabs: [Tab,string][] = legacy
  ?[['teacher','AI 셀프 코칭'],['student','내 수강생 코칭'],['history','내 피드백 이력'],['requests','교관에게 요청'],['chats','💬 대화함']]
  :[['teacher','교사 코칭'],['student','수강생 단계향상'],['requests','교관에게 요청']];
 if(coach.data?.isCoach)tabs.push(['inbox','교관 모드']);
 return <section id="sec-ai">{legacy?null:<ClassicSectionHeader title="AI상담"/>}{tab==='inbox'&&coach.data&&!coach.data.isCoach?<p role="status">교관으로 배정된 담당자만 교관 모드를 이용할 수 있어요. 다른 상담 메뉴를 선택해 주세요.</p>:null}<ErrorNote message={coach.error} retry={coach.reload}/><nav className="l2" aria-label="상담 메뉴">{tabs.map(([key,label])=><button key={key} className={tab===key?'on':''} aria-pressed={tab===key} onClick={()=>change(key)}>{label}{key==='inbox'&&<> <svg aria-hidden="true" className="lucide-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" /><circle cx="16.5" cy="7.5" r=".5" fill="currentColor" /></svg></>}</button>)}</nav><ClassicContact part="edu"/><div id="aiBody">{tab==='history'?<FeedbackHistory/>:null}{tab==='chats'?<LegacyChatList/>:null}<div hidden={tab!=='student'}><StudentCoaching onEscalated={()=>setRevision(v=>v+1)}/></div>{visited.includes('teacher')?<div hidden={tab!=='teacher'}><TeacherCoaching onEscalated={()=>setRevision(v=>v+1)}/></div>:null}{visited.includes('requests')?<div hidden={tab!=='requests'}><CoachRequests coach={coach.data} revision={revision} active={tab==='requests'}/></div>:null}{visited.includes('inbox')&&coach.data?.isCoach?<div hidden={tab!=='inbox'}><CoachInbox memberId={coach.data.memberId} active={tab==='inbox'}/></div>:null}</div></section>;}
