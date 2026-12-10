'use client';
import {useAppPathname as usePathname} from '../../lib/use-app-pathname';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import ClassroomHeader from '../presentation/ClassroomHeader';
import ExcusedSelfCard from '../home/ExcusedSelfCard';
import ClassicTierProgress from '../presentation/ClassicTierProgress';
import ClassicPeople from '../presentation/ClassicPeople';
import ClassicRoomPrompt from '../presentation/ClassicRoomPrompt';
import RoomFeedbackNotice from '../rooms/RoomFeedbackNotice';
import {useNotices} from '../home/NoticeProvider';
import type {RoomRow} from '../../lib/rooms';
import ClassicAttention from '../presentation/ClassicAttention';
import ClassicPersonDetail from '../presentation/ClassicPersonDetail';
import ClassicContact from '../presentation/ClassicContact';
import ActivityAds from '../calendar/ActivityAds';
import {useRouter,useSearchParams} from 'next/navigation';
import {useMember} from '../MemberArea';
import {AppToast,Counts,ErrorNote,Loading,Pager} from '../Ui';
import {useQuery} from '../../lib/use-query';
import {activityPeople,emptyActivity,editActivity,redoActivity,applyTarget,localDate,type Activity,type ActivitySummary,type ActivityForm,type ActivitySaveResult,type ActivityStageChange,type Target,type ReportContext} from '../../lib/activities';
import {TARGET_STAGES_FALLBACK} from '../../lib/activity-report.mjs';
import type {TierStatus} from '../../lib/contracts';
import {maskName} from '../../lib/status-extra';
import {takeEntry} from '../../lib/entry-handoff';
import {afterCurrentDialogCloses} from '../../lib/use-dialog-history';
import ActivityEditor from './ActivityEditor';
import ActivityStageNotice from './ActivityStageNotice';
import SelfCheckMeetings,{useSelfCheckMeetings} from '../attendance/SelfCheckMeetings';
import ActivityList,{ActivityDetail} from './ActivityList';
import TargetEditor from './TargetEditor';
import TargetDetail from './TargetDetail';
import ActivityRoleSummary from './ActivityRoleSummary';
import DeleteActivityPerson,{type ActivityPersonToDelete} from './DeleteActivityPerson';

const ActivityRoomDialog=dynamic(()=>import('../rooms/RoomArea').then(module=>module.OpeningRoomDialog),{loading:()=> <Loading/>});

export default function Activities({legacy=false,onLegacyCoach,readEntryQuery=true}:{legacy?:boolean;onLegacyCoach?:()=>void;readEntryQuery?:boolean}={}){
 const router=useRouter(),pathname=usePathname(),params=useSearchParams();
 // 옛 현황 주소에서 돌아온 나의 교실은 주소만 보존하고 활동 주소의 폼 매개변수는 읽지 않는다.
 const entry=readEntryQuery?params:null;
 const view=entry?.get('view'),requestedTarget=entry?.get('target'),requestedRoom=entry?.get('activityRoom');
 const [deleting,setDeleting]=useState<ActivityPersonToDelete|null>(null);
 const {session,access}=useMember(),[version,setVersion]=useState(0),[tab,setTab]=useState('people'),[name,setName]=useState<string|undefined>(),[filter,setFilter]=useState(''),[stage,setStage]=useState(''),[page,setPage]=useState(1),[notice,setNotice]=useState(''),[legacyHistory,setLegacyHistory]=useState(false);
 const summary=useQuery<ActivitySummary>('getMyActivities',{summary:true,aggregate:true,includeRecent:false,_revision:version}),targets=useQuery<{rows:Target[];stages:string[]}>('getMyTargets',{includeHistory:false,_revision:version}),tier=useQuery<TierStatus>('getMyTierStatus',{_revision:version});
 const selfCheck=useSelfCheckMeetings(view==='attend'||(!legacy&&!!summary.data),view==='attend');
 const {data:notices,error:noticeError}=useNotices();
 const rooms=useQuery<{rows:RoomRow[]}>('listMyRooms',{_revision:version},view!=='attend'&&(!!targets.data?.rows.length||!!noticeError||!!notices?.marks.room));
 const [form,setForm]=useState<ActivityForm|null>(null),[detail,setDetail]=useState<number|null>(null),[targetDetail,setTargetDetail]=useState<string|null>(null),[editingTarget,setEditingTarget]=useState<Target|null|undefined>(undefined);
 const [legacyFormVersion,setLegacyFormVersion]=useState(0);
 const openForm=useCallback((value:ActivityForm)=>{
  setForm(value);
  if(legacy)setLegacyFormVersion(v=>v+1);
 },[legacy]);
 const [roomTarget,setRoomTarget]=useState<string|null>(null);
 const [roomPlan,setRoomPlan]=useState(false);
 const [reportToast,setReportToast]=useState<{message:string;error?:boolean}|null>(null);
 const dismissReportToast=useCallback(()=>setReportToast(null),[]);
 const [stageChange,setStageChange]=useState<ActivityStageChange>();
 const [expandedHistory,setExpandedHistory]=useState<number[]>([]);
 const toggleHistory=useCallback((id:number)=>setExpandedHistory(ids=>ids.includes(id)?ids.filter(value=>value!==id):[...ids,id]),[]);
 const previousForm=useRef<ActivityForm|null>(null);
 const sectionRef=useRef<HTMLElement>(null);
 const resetPersonalHistoryScroll=useRef(false);
 useLayoutEffect(()=>{
  if(!resetPersonalHistoryScroll.current)return;
  resetPersonalHistoryScroll.current=false;
  const workspace=sectionRef.current?.closest<HTMLElement>('main.classic-workspace');
  if(workspace)workspace.scrollTop=0;
 },[name]);
 const openRoom=useCallback((targetId:string,plan=false)=>{setRoomPlan(plan);setRoomTarget(targetId);},[]);
 const onRoomRecordsChanged=useCallback(()=>setVersion(v=>v+1),[]);
 useEffect(()=>{if(requestedRoom)openRoom(requestedRoom,entry?.get('activityRoomTab')==='plans');},[requestedRoom,entry,openRoom]);
 const roomAddress=roomTarget?(()=>{
   const query=new URLSearchParams(params.toString());query.delete('activityRoom');query.delete('activityRoomTab');
   const base=pathname+(query.size?'?'+query.toString():'');query.set('activityRoom',roomTarget);
   if(roomPlan)query.set('activityRoomTab','plans');
   return {base,open:pathname+'?'+query.toString()};
 })():undefined;
 const [openLesson,setOpenLesson]=useState(false),[lessonCounts,setLessonCounts]=useState<Record<string,number>>({});
 const onLessonSaved=useCallback((id:string,count:number)=>setLessonCounts(values=>({...values,[id]:count})),[]);
 function openPerson(person:ReturnType<typeof activityPeople>[number],lesson=false){
  if(person.target){openRoom(person.target.targetId);return;}
  resetPersonalHistoryScroll.current=true;
  setOpenLesson(lesson);setName(person.name);setTab('reports');
 }
 function closePerson(){
  resetPersonalHistoryScroll.current=true;
  setName(undefined);setTab('people');
 }
 const context:ReportContext={memberId:session.account.memberId,name:access.name,dept:tier.data?.dept||'',targets:targets.data?.rows.map(target=>Object.hasOwn(lessonCounts,target.targetId)?{...target,lessonN:lessonCounts[target.targetId]}:target)||[],overview:summary.data?.overview,today:localDate()},ready=!!summary.data&&!!targets.data&&!!tier.data;
 useEffect(()=>{if(ready){const draft=takeEntry('activity',session.token);if(draft)openForm(draft);}},[ready,session.token,openForm]);
 function changed(message=''){setForm(null);setDetail(null);setTargetDetail(null);setEditingTarget(undefined);setDeleting(null);setVersion(v=>v+1);setNotice(message);setPage(1);}
 function record(target?:Target){const f=(!target&&previousForm.current)||emptyActivity(context);if(target)applyTarget(f,target,context);setTargetDetail(null);openForm(f);}
 function resetReport(value:ActivityForm){
  const {date,editId,roles,items,activityItem}=value;
  return {...emptyActivity(context),date:editId?context.today:date,roles,items,activityItem};
 }
 function closeReport(value:ActivityForm){
  previousForm.current=value.editId||value.redoFrom?resetReport(value):value;
  setForm(null);
  if(legacy)setLegacyFormVersion(v=>v+1);
 }
 function reportSaved({message,form,goalTargetId,stageChange,warning}:ActivitySaveResult){
  previousForm.current=resetReport(form);
  if(goalTargetId||stageChange)afterCurrentDialogCloses(()=>{
   if(goalTargetId)openRoom(goalTargetId,true);
   if(stageChange)setStageChange(stageChange);
  });
  changed();
  if(legacy)setLegacyFormVersion(v=>v+1);
  setReportToast({message,error:warning});
 }
 function edit(row:Activity){setDetail(null);openForm(editActivity(row,context));}
 useEffect(()=>{if(entry?.get('new')==='1'&&ready){record();router.replace('/activities',{scroll:false});}else if(entry?.get('newTarget')==='1'&&ready){setEditingTarget(null);router.replace('/activities',{scroll:false});}},[entry,ready,router]);
 useEffect(()=>{if(!requestedTarget||!targets.data||!entry)return;if(targets.data.rows.some(t=>t.targetId===requestedTarget))setTargetDetail(requestedTarget);else setNotice('현재 담당 범위에서 해당 대상자를 찾지 못했어요.');const rest=new URLSearchParams(entry.toString());rest.delete('target');router.replace('/activities'+(rest.size?'?'+rest.toString():''),{scroll:false});},[requestedTarget,targets.data,entry,router]);
 const people=activityPeople(summary.data?.overview,context.targets);
 const visibleTargets=context.targets.filter(t=>(!filter||t.targetName.includes(filter))&&(!stage||t.stage===stage)),targetPages=Math.max(1,Math.ceil(visibleTargets.length/50)),targetPage=Math.min(page,targetPages),selected=context.targets.find(t=>t.targetId===targetDetail);
 if(view==='attend')return <section id="sec-activity"><ClassroomHeader attend/><ClassicContact part="roster"/><SelfCheckMeetings state={selfCheck}/><ExcusedSelfCard/></section>;
 return <section id="sec-activity" ref={sectionRef}>{legacy?<header className="panel">
   <h1>내 활동</h1><p>{access.name} 교사님의 활동을 기록하여 관리하세요.</p>
  </header>:<ClassroomHeader/>}
  <RoomFeedbackNotice rooms={rooms.data?.rows} onOpen={openRoom}/><ClassicContact part="roster"/>
  {notice?<p className="notice" role="status">{notice}</p>:null}
  <AppToast message={reportToast?.message||''} error={reportToast?.error} onDismiss={dismissReportToast}/>
  <ErrorNote message={summary.error} retry={summary.reload}/><ErrorNote message={targets.error} retry={targets.reload}/><ErrorNote message={tier.error} retry={tier.reload}/>{summary.loading||targets.loading||tier.loading?<Loading/>:null}
  {summary.data&&legacy?<div className="er-wrap">
   {tier.data?<ClassicTierProgress tier={tier.data}/>:null}
   {targets.data?<ActivityRoleSummary summary={summary.data} targets={context.targets} stages={targets.data.stages} memberId={session.account.memberId} onTarget={setTargetDetail}/>:null}
   {ready?<ActivityEditor key={legacyFormVersion} inline initial={form||previousForm.current||emptyActivity(context)} context={context} room={summary.data.reportRoom?.title||''} onClose={closeReport} onSaved={reportSaved} onLegacyCoach={onLegacyCoach}/>:null}
   <details open={legacyHistory} onToggle={event=>setLegacyHistory(event.currentTarget.open)}>
    <summary>내 활동 기록</summary>
    {legacyHistory?<ActivityList key={version} version={version} onOpen={setDetail}/>:null}
   </details>
   <section className="panel"><h2>대상자 관리</h2>
    <button className="secondary" type="button" disabled={!ready} onClick={()=>setEditingTarget(null)}>대상자 등록</button>
    <div className="activity-cards">{visibleTargets.slice((targetPage-1)*50,targetPage*50).map(target=><button className="activity-card" key={target.targetId} onClick={()=>setTargetDetail(target.targetId)}>
     <strong>{maskName(target.targetName)}</strong><span>{target.stage}</span>
    </button>)}</div>
    {targetPages>1?<Pager page={targetPage} pages={targetPages} total={visibleTargets.length} onPage={setPage}/>:null}
   </section>
  </div>:null}
  {!legacy&&summary.data?<>
   <SelfCheckMeetings state={selfCheck} onOpenAttendance={()=>router.push('/activities?view=attend')}/>
   <div className="classic-activity-board"><ActivityAds/></div>
   {tier.data?<ClassicTierProgress tier={tier.data}/>:null}
   <ClassicAttention/>
   {!name&&tab==='people'?
   <ClassicPeople roomPrompt={<ClassicRoomPrompt targets={context.targets} rooms={rooms.data?.rows} onOpen={openRoom}/>} people={people} disabled={!ready} onOpen={openPerson} onDelete={person=>setDeleting({name:person.name,total:person.total,stage:person.stage,targetId:person.target?.targetId})}/>
  :name!==undefined&&people.some(p=>p.name===name)?<ClassicPersonDetail key={name} person={people.find(p=>p.name===name)!} targets={context.targets} room={summary.data.reportRoom?.title||''} version={version} openLesson={openLesson} onLessonSaved={onLessonSaved} expandedHistory={expandedHistory} onToggleHistory={toggleHistory} onBack={closePerson} onEdit={edit} onRedo={row=>openForm(redoActivity(row,context))} onTarget={()=>setTargetDetail(people.find(p=>p.name===name)!.target!.targetId)} onChanged={()=>setVersion(v=>v+1)}/>:<div className="er-wrap"><button className="er-back" onClick={()=>setTab('people')}>‹ 섭외자 전체</button><ActivityList key={version} version={version} onOpen={setDetail}/></div>}
  {view==='tools'?<details open className="classic-existing-tools"><summary>활동 기록·대상자 관리</summary>
   {targets.data?<ActivityRoleSummary summary={summary.data} targets={context.targets} stages={targets.data.stages} memberId={session.account.memberId} onTarget={setTargetDetail}/>:null}
   <details><summary>올해 역할별 활동 건수</summary><Counts values={summary.data.roleCounts}/>{Object.entries(summary.data.roleItemCounts).map(([role,counts])=><div key={role}><h3>{role}</h3><Counts values={counts}/></div>)}</details>
   <div className="toolbar"><button className="secondary" onClick={()=>{setName(undefined);setTab('reports');}}>전체 활동 기록</button><button className="secondary" disabled={!ready} onClick={()=>setEditingTarget(null)}>대상자 등록</button></div>
   <label>대상자 검색<input value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);}}/></label><label>대상자 단계<select value={stage} onChange={e=>{setStage(e.target.value);setPage(1);}}><option value="">모든 단계</option>{TARGET_STAGES_FALLBACK.map(s=><option key={s}>{s}</option>)}</select></label>
   <div className="activity-cards">{visibleTargets.slice((targetPage-1)*50,targetPage*50).map(target=><button className="activity-card" key={target.targetId} onClick={()=>setTargetDetail(target.targetId)}><strong>{maskName(target.targetName)}</strong><span>{target.stage} · {target.completed?'관리 완료':'진행 중'}</span><span>다음 만남 {target.nextMeetingDate||'미정'} · 개강 목표 {target.goalCohort||'없음'}</span></button>)}</div>
   <Pager page={targetPage} pages={targetPages} total={visibleTargets.length} onPage={setPage}/>
  </details>:null}</>:null}
  {!legacy?<button type="button" className="act-fab" disabled={!ready} onClick={()=>record()} aria-label="새 등록">✍️ 새 등록</button>:null}
  {deleting?<DeleteActivityPerson person={deleting} onClose={()=>setDeleting(null)} onDeleted={message=>{setName(undefined);setTab('people');changed();setReportToast({message});}}/>:null}
  {!legacy&&form?<ActivityEditor initial={form} context={context} room={summary.data?.reportRoom?.title||''} onClose={closeReport} onSaved={reportSaved}/>:null}
  {detail!==null?<ActivityDetail targetsReady={!!targets.data} targets={context.targets} id={detail} room={summary.data?.reportRoom?.title||''} onClose={()=>setDetail(null)} onEdit={edit} onChanged={()=>setVersion(v=>v+1)}/>:null}
  {editingTarget!==undefined?<TargetEditor target={editingTarget||undefined} onClose={()=>setEditingTarget(undefined)} onSaved={()=>changed('대상자 정보를 저장했어요.')}/>:null}
  {selected?<TargetDetail target={selected} stage={people.find(p=>p.target?.targetId===selected.targetId)?.stage||selected.stage} onClose={()=>{setTargetDetail(null);setVersion(v=>v+1);}} onEdit={()=>{setTargetDetail(null);setEditingTarget(selected);}} onRecord={()=>record(selected)} onDeleted={message=>{setName(undefined);setTab('people');changed(message);}}/>:null}
  {roomTarget?<ActivityRoomDialog key={roomTarget} targetId={roomTarget} initialTab={roomPlan?'plans':undefined} address={roomAddress} onRecordsChanged={onRoomRecordsChanged} onClose={message=>{if(message)setReportToast({message});setRoomTarget(null);setRoomPlan(false);rooms.reload();}}/>:null}
  {stageChange?<ActivityStageNotice change={stageChange} onClose={()=>setStageChange(undefined)}/>:null}
 </section>;
}
