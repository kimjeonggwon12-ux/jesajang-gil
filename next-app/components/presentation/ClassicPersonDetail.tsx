'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {activityPeople,type Activity,type Target} from '../../lib/activities';
import {TARGET_FLOW,TARGET_FLOW_SHORT} from '../../lib/target-insights';
import {classicFlowStep,classicStageStyle} from '../../lib/classic-activity.mjs';
import {createReportTools} from '../../lib/activity-report.mjs';
import {maskName} from '../../lib/status-extra';
import ClassicActivityHistory from './ClassicActivityHistory';
import ClassicMasterFeedback from './ClassicMasterFeedback';
import ClassicMovingFeedback from './ClassicMovingFeedback';
import ClassicEnrollmentSummary from './ClassicEnrollmentSummary';
import ActivityList from '../activities/ActivityList';
import LessonPlan from '../activities/LessonPlan';
import {useMember} from '../MemberArea';
import TargetInsights from '../activities/TargetInsights';
import CaseDraft from '../community/CaseDraft';
import CoachConversation from '../connect/CoachConversation';
import {AppToast} from '../Ui';
type Person=ReturnType<typeof activityPeople>[number];
export default function ClassicPersonDetail({person,targets,room,version,onBack,onEdit,onRedo,onTarget,onChanged,onLessonSaved,openLesson,expandedHistory,onToggleHistory}:{person:Person;targets:Target[];room:string;version:number;onBack:()=>void;onEdit:(row:Activity)=>void;onRedo:(row:Activity)=>void;onTarget:()=>void;onChanged:()=>void;onLessonSaved:(targetId:string,count:number)=>void;openLesson:boolean;expandedHistory:number[];onToggleHistory:(id:number)=>void}){
 const {request}=useMember();
 const [cell,setCell]=useState(openLesson?'lesson':''),[busy,setBusy]=useState(false),[caseDraft,setCaseDraft]=useState(false),[coach,setCoach]=useState<string|null>(null);
 const [error,setError]=useState(''),pending=useRef(false),alive=useRef(true);
 const dismissError=useCallback(()=>setError(''),[]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const t=person.target,prof=t?.reportProfile||{},step=classicFlowStep(person.stage,prof.course),latest=person.latest,tools=createReportTools({});
 const lessons=(prof.lessons||[]).map(l=>typeof l==='string'?l:l.title).filter(Boolean),info=[t?.gender,t?.ageGroup,prof.age&&prof.age+'세',prof.faith,prof.recruitType&&'섭외 '+prof.recruitType].filter(Boolean).join(' · ');
 const saveLessonCount=useCallback((count:number)=>{if(t?.targetId)onLessonSaved(t.targetId,count);},[onLessonSaved,t?.targetId]);
 function choose(value:string){if(!busy)setCell(v=>v===value?'':value);}
 async function openRecentActivity(open:(row:Activity)=>void){
  if(!latest||pending.current)return;
  pending.current=true;setBusy(true);setError('');
  try{const {row}=await request<{row:Activity}>('getMyActivity',{id:latest.id});if(alive.current)open(row);}
  catch(error){if(alive.current)setError((error as Error).message);}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 }
 return <div className="er-wrap"><button type="button" className="er-back" disabled={busy} onClick={onBack}>‹ 섭외자 전체</button><div className="er-head"><span className="er-ava lg">{person.name.charAt(0)}</span><div className="er-head-m"><div className="er-head-n">{maskName(person.name)}{person.stage?<span className="er-st" style={classicStageStyle(person.stage)}>{person.stage}{person.stage==='센터수강'&&prof.course?' · '+prof.course:''}</span>:null}</div>{info?<div className="er-head-i">{info}</div>:null}{person.stage==='센터수강'&&tools.rpEnrollLine(prof)?<div className="er-head-i er-enroll">🎓 {tools.rpEnrollLine(prof)}</div>:null}</div></div>
  <AppToast message={error} error onDismiss={dismissError}/>
  <div className="er-gauge"><div className="er-flow full" aria-label={'현재 단계 '+person.stage}>{TARGET_FLOW.map((label,i)=><i key={label} title={label} className={(i>=8?'c ':'')+(i<step?'done':i===step?'now':'')}/>)}</div><div className="er-flow-lb">{TARGET_FLOW_SHORT.map((label,i)=><span key={i} title={TARGET_FLOW[i]} className={(i>=8?'c ':'')+(i<step?'done':i===step?'now':'')}>{label}</span>)}</div>{step>=0?<div className="er-flow-now">지금 <b>{TARGET_FLOW[step]}</b> · {step+1}/{TARGET_FLOW.length}단계{step<TARGET_FLOW.length-1?' · 다음 '+TARGET_FLOW[step+1]:' · 🎉'}</div>:null}</div>
  {latest?<div className="er-head-r"><button type="button" className="er-redo" title="섭외자 정보를 채운 오늘 날짜 새 보고" disabled={busy} onClick={()=>void openRecentActivity(onRedo)}>✏️ 재보고</button>{t?<button className={'er-case-btn'+(['센터소개','센터수강'].includes(person.stage)?' hot':'')} disabled={busy} onClick={()=>setCaseDraft(true)}>✍️ 사례로 남기기</button>:null}</div>:null}
  <div className="er-cells">{t?<button className={'er-act ready'+(cell==='info'?' open':'')} disabled={busy} onClick={()=>choose('info')}><span className="er-act-i">🗂</span><b>정보 기록</b><span>기록하기</span></button>:null}
   <button type="button" className={'er-act '+(person.feedbackCount?'done':'ready')+(cell==='fb'?' open':'')} disabled={busy} onClick={()=>choose('fb')}>
    <span className="er-act-i"><svg className="pf-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
     <path d="M3 21h4.5v-4.5H12V12h4.5V7.5H21"/><path d="M4 10.5l5.5-5.5 2 2L6 12.5H4z"/><path d="M8 6.5l2 2"/>
    </svg></span><b>단계향상</b><span>{person.feedbackCount?`${person.feedbackCount}회 · 받음`:'받기'}</span>
   </button>{t?<>
   <button className={'er-act ready'+(cell==='moving'?' open':'')} disabled={busy} onClick={()=>choose('moving')}><span className="er-act-i">💝</span><b>감동주기</b><span>받기</span></button>
   <button className={'er-act off'+(cell==='hearts'?' open':'')} disabled={busy} onClick={()=>choose('hearts')}><span className="er-act-i">♡</span><b>HEARTS</b><span>상세피드백</span></button>
   <button className={'er-act '+(t.lessonN?'done':'ready')+(cell==='lesson'?' open':'')} disabled={busy} onClick={()=>choose('lesson')} aria-expanded={cell==='lesson'}><span className="er-act-i">📅</span><b>수업 계획표</b><span>{t.lessonN?'계획 보기':'날짜별 작성'}</span></button>
   <button className={'er-act '+(t.goalPlan?'done':'ready')+(cell==='plan'?' open':'')} disabled={busy} onClick={()=>choose('plan')}><span className="er-act-i">🧭</span><b>{t.goalCohort?Number(t.goalCohort.slice(5))+'월 ':''}개강 계획</b><span>{t.goalPlan?'설계 받음':t.goalCohort?'설계받기':'목표 정하기'}</span></button>
   <Link className="er-act ready" prefetch={false} href={'/rooms?target='+encodeURIComponent(t.targetId)} onClick={e=>{if(busy)e.preventDefault();}} aria-disabled={busy}><span className="er-act-i">💬</span><b>피드백방</b><span>초대·중요 정보</span></Link>
  </>:null}</div>
  {cell?<div className="er-open">{cell==='lesson'&&t?<LessonPlan targetId={t.targetId} view="detail" stage={person.stage} request={request} onSaved={saveLessonCount}/>:cell==='moving'&&t?<ClassicMovingFeedback targetId={t.targetId} onBusy={setBusy}/>:t&&['info','hearts','plan'].includes(cell)&&!(cell==='plan'&&person.stage==='센터수강')?<TargetInsights target={t} view={cell as 'info'|'hearts'|'plan'} busy={busy} onBusy={setBusy} onEdit={onTarget} onCoach={setCoach}/>:cell==='plan'&&person.stage==='센터수강'?<ClassicEnrollmentSummary target={t} busy={busy} onEdit={latest?()=>void openRecentActivity(onEdit):undefined}/>:latest&&cell==='fb'?<ClassicActivityHistory kind="fb" name={person.name} latest={latest} targets={targets} room={room} feedbackCount={person.feedbackCount} onChanged={onChanged} onBusy={setBusy}/>:null}</div>:null}
  {t?<ClassicMasterFeedback targetId={t.targetId} feedbackCount={person.feedbackCount} total={person.total} onBusy={setBusy}/>:null}
  {t?<><div className="er-sec">📚 누적 교육 제목 <span>{lessons.length}</span></div><div className="er-ls">{lessons.length?<ol className="er-lessons">{lessons.map((l,i)=><li key={i}>{l}</li>)}</ol>:<div className="er-o-note">아직 없어요. 기록 양식의 &apos;누적 교육 제목&apos;에 적으면 여기에 그대로 보여요.</div>}{latest?<button className="er-ls-edit" disabled={busy} onClick={()=>void openRecentActivity(onEdit)}>✏️ 기록 양식에서 고치기</button>:null}</div></>:null}
  <div className="er-sec">🗂 교육 이력 <span>{person.total}회</span></div><ActivityList targetName={person.name} version={version} onOpen={()=>{}} inlineDetails={{onEdit,expanded:expandedHistory,onToggle:onToggleHistory}}/>
  {t?<details className="classic-person-tools"><summary>대상자 정보·담당자 이력</summary><button className="secondary" disabled={busy} onClick={onTarget}>정보 수정·담당자 일지·삭제</button></details>:null}
  {caseDraft&&t?<CaseDraft targetId={t.targetId} onClose={()=>setCaseDraft(false)}/>:null}{coach!==null?<CoachConversation text={coach} onClose={()=>setCoach(null)}/>:null}
 </div>;
}
