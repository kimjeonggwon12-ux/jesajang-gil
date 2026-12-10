'use client';
import {appStorage,appRelativePath} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {useRouter} from 'next/navigation';
import {useRoomQuery,useRoomSession} from './RoomArea';
import {SessionExpired} from '../../lib/api';
import {AppToast,ErrorNote,Loading} from '../Ui';
import RoomMedia from './RoomMedia';
import {mergeRoomMessages,roomUnread,type Room,type RoomMessage} from '../../lib/rooms';
import RoomComposer from './RoomComposer';
import RoomMembers from './RoomMembers';
import RoomRecords from './RoomRecords';
import RoomFeedbackEditor from './RoomFeedbackEditor';
import ClassicActivityHistory from '../presentation/ClassicActivityHistory';
import ClassicEnrollmentSummary from '../presentation/ClassicEnrollmentSummary';
import {MasterFeedbackCard,type MasterFeedbackProps} from '../presentation/ClassicMasterFeedback';
import TargetInsights from '../activities/TargetInsights';
import ActivityEditor from '../activities/ActivityEditor';
import ActivityStageNotice from '../activities/ActivityStageNotice';
import CoachConversation from '../connect/CoachConversation';
import {rememberEntry,type CaseDraftData} from '../../lib/entry-handoff';
import {activityPeople,redoActivity,editActivity,localDate,type Activity,type ActivityForm,type ActivityStageChange,type ActivitySummary,type Target,type ReportContext} from '../../lib/activities';
import {TARGET_FLOW,TARGET_FLOW_SHORT,targetFlowIndex,type TargetFile,type TargetInfo} from '../../lib/target-insights';
import LessonPlan from '../activities/LessonPlan';
import {planWordFor} from '../../../shared/lesson-plan.mjs';
import {useDialogHistory} from '../../lib/use-dialog-history';
import type {DialogAddress} from '../../lib/dialog-history';
const roomAccessDenied='이 피드백방의 담당 범위가 아니거나 초대받지 않았어요.';
export type RoomInitialTab='plans'|'hearts';
type RoomFeedbackTab='moving'|'concept'|'master';
function RoomMasterFeedback({infoRevision,fileRevision,...props}:MasterFeedbackProps&{infoRevision:number;fileRevision:number}){
  const {request}=useRoomSession(),{targetId}=props;
  const info=useRoomQuery<TargetInfo>('getTargetInfo',{targetId,_revision:infoRevision});
  const file=useRoomQuery<TargetFile>('getTargetFile',{targetId,_revision:fileRevision});
  return <MasterFeedbackCard {...props} request={request} info={info} file={file}/>;
}
export default function RoomView({targetId,onClose,inDialog=false,address,onRecordsChanged,initialTab}:{targetId:string;onClose:(message?:string)=>void;inDialog?:boolean;address?:DialogAddress;onRecordsChanged?:()=>void;initialTab?:RoomInitialTab}){
  const {request,session,accessReady}=useRoomSession(),[room,setRoom]=useState<Room|null>(null),[tab,setTab]=useState<string>(initialTab||'lesson'),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[recordOpened,setRecordOpened]=useState(!!initialTab),[hasEntered,setHasEntered]=useState(false);
  const [stageOpened,setStageOpened]=useState(false),[infoOpened,setInfoOpened]=useState(false);
  const [feedbackOpened,setFeedbackOpened]=useState<RoomFeedbackTab[]>([]);
  const [masterInfoRevision,setMasterInfoRevision]=useState(0),[masterFileRevision,setMasterFileRevision]=useState(0);
  const [insightTab,setInsightTab]=useState<RoomInitialTab|null>(initialTab||null);
  const [actionMessageId,setActionMessageId]=useState<number|null>(null);
  const [actionNotice,setActionNotice]=useState<{message:string;error:boolean}|null>(null);
  const dismissActionNotice=useCallback(()=>setActionNotice(null),[]);
  const notify=useCallback((message:string,error=false)=>setActionNotice(message?{message,error}:null),[]);
  useDialogHistory(onClose,busy,inDialog,address);
  const alive=useRef(true),reading=useRef(false),fullPending=useRef(false),writing=useRef(false),current=useRef<Room|null>(null),last=useRef(0),pane=useRef<HTMLDivElement>(null),nearBottom=useRef(true),tabRef=useRef(tab);tabRef.current=tab;
  const call=useCallback(<T,>(action:string,body:Record<string,unknown>={})=>request<T>(action,{...body,targetId}),[request,targetId]);
  const load=useCallback(async(full=false):Promise<void>=>{
    if(!alive.current)return;if(reading.current){if(full)fullPending.current=true;return;}reading.current=true;
    try{let nextFull=full||!current.current;for(let page=0;page<5;page++){
      const data=await call<Room>('getTargetRoom',nextFull?{}:{afterId:last.current});if(!alive.current)return;
      const value=nextFull?data:{...current.current!,...data,messages:mergeRoomMessages(current.current!.messages,data.messages)};
      current.current=value;last.current=value.messages.at(-1)?.id||0;setRoom(value);setHasEntered(true);setError('');
      if(nextFull||data.messages.length<200)break;nextFull=false;
    }}catch(error){
      if(!alive.current)return;
      const message=(error as Error).message;
      const denied=error instanceof SessionExpired||message===roomAccessDenied;
      // 이미 확인한 방의 임시 연결 실패는 작성 상태를 보존하고, 확인된 접근 회수는 열린 자료까지 닫는다.
      if(denied||!current.current){
        setError(message);setRoom(null);current.current=null;last.current=0;
      }
      if(denied){
        setHasEntered(false);setForm(null);setCoachDraft(null);setStageChange(undefined);
        setActionMessageId(null);
        dismissActionNotice();
      }
    }
    finally{reading.current=false;if(alive.current){setLoading(false);if(fullPending.current){fullPending.current=false;queueMicrotask(()=>void load(true));}}}
  },[call,dismissActionNotice]);
  useEffect(()=>{alive.current=true;void load(true);const poll=()=>{if(!document.hidden&&!writing.current)void load();};const timer=setInterval(poll,15000);document.addEventListener('visibilitychange',poll);window.addEventListener('focus',poll);return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',poll);window.removeEventListener('focus',poll);};},[load]);
  const previousTab=useRef(tab);
  useEffect(()=>{
    const body=pane.current;
    if(!body)return;
    if(previousTab.current!==tab){
      previousTab.current=tab;
      setActionMessageId(null);
      nearBottom.current=true;
      if(tab!=='chat')body.scrollTop=0;
    }
    if(tab==='chat'&&nearBottom.current)body.scrollTop=body.scrollHeight;
  },[room?.messages.at(-1)?.id,tab]);
  function setWorking(value:boolean){writing.current=value;setBusy(value);}
  function exit(message?:string){if(alive.current)onClose(message);}
  async function run(work:()=>Promise<void>,reload=true){
    if(writing.current)return;
    setWorking(true);
    dismissActionNotice();
    try{await work();if(alive.current&&reload)await load(true);}
    catch(error){
      if(!alive.current)return;
      const message=(error as Error).message;
      if(error instanceof SessionExpired||message===roomAccessDenied)await load(true);
      else notify(message||'처리하지 못했어요.',true);
    }finally{if(alive.current)setWorking(false);}
  }
  function deleteMessage(id:number){
    if(!window.confirm('이 글을 지울까요?'))return;
    void run(async()=>{
      await call('deleteRoomMessage',{id});
      setActionMessageId(null);
    });
  }
  function toggleMessageActions(id:number){
    setActionMessageId(selected=>selected===id?null:id);
  }
  function pinMessage(row:RoomMessage){
    void run(async()=>{
      await call('pinRoomMessage',{id:row.id,pinned:!row.pinned});
      setActionMessageId(null);
      notify(row.pinned?'고정을 풀었어요.':'📌 고정했어요.');
    });
  }
  async function copyMessage(text:string){
    try{await navigator.clipboard.writeText(text);notify('복사했어요.');}
    catch{notify('글을 선택해 복사해 주세요.',true);}
  }
  function message(row:RoomMessage){
    if(!row.from&&!row.mine)return <div className="tr-sys" key={row.id}><span>{row.text}</span></div>;
    const unread=roomUnread(row,room?.reads||[]);
    const role=room?.members.find(member=>member.key===row.fk)?.role;
    const expanded=!row.deleted&&actionMessageId===row.id;
    return <article className={'tr-msg'+(row.mine?' mine':'')} key={row.id}>
      {!row.mine?<div className="tr-who">{row.from||'알림'}{role==='관리자'?<span className="tr-adm">관리자 피드백</span>:null}</div>:null}
      <div className={'tr-bub'+(row.deleted?' del':row.pinned?' pinned':'')} onClick={row.deleted?undefined:event=>{
        if(event.target instanceof Element&&event.target.closest('button,a'))return;
        toggleMessageActions(row.id);
      }}>
        {row.deleted?'지운 글이에요':<>
          <button type="button" className="sr-only tr-message-menu-trigger" aria-label="메시지 메뉴" aria-expanded={expanded} onClick={()=>toggleMessageActions(row.id)}/>
          {row.pinned?'📌 ':null}
          {row.photo?<RoomMedia targetId={targetId} id={row.id} kind="photo" name="대화사진.jpg" onDownloadError={notify}/>:null}
          {row.file?<RoomMedia targetId={targetId} id={row.id} kind="file" name={row.file.name} size={row.file.size} onDownloadError={notify}/>:null}
          {row.text}
        </>}
      </div>
      <div className="tr-meta">{unread?<span className="tr-unread">{unread} </span>:null}{String(row.at).slice(5,16).replace('-','/')}</div>
      {expanded?<div className="tr-acts">
        <button type="button" disabled={busy} onClick={()=>pinMessage(row)}>{row.pinned?'📌 고정 풀기':'📌 고정'}</button>
        {row.text?<button type="button" onClick={()=>void copyMessage(row.text)}>복사</button>:null}
        {row.mine||room?.isOwner?<button type="button" className="red" disabled={busy} onClick={()=>deleteMessage(row.id)}>지우기</button>:null}
      </div>:null}
    </article>;
  }
  // 12/1(사용자): 넓은 화면은 반으로 — 왼쪽 피드백, 오른쪽 수업 계획표(늘 떠 있음). 폰은 예전처럼 탭.
  const [wide,setWide]=useState(false);
  useEffect(()=>{const mq=window.matchMedia('(min-width:900px)');const on=()=>setWide(mq.matches);on();mq.addEventListener('change',on);return()=>mq.removeEventListener('change',on);},[]);
  const split=wide&&!!room;
  // 12/1(사용자): 가운데 줄을 끌어 폭 조절(이 기기에 기억, 25~70%)
  const [sideW,setSideW]=useState(50),layerRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{try{const v=Number(appStorage(localStorage).getItem('trSideW'));if(v)setSideW(Math.min(70,Math.max(25,v)));}catch{}},[]);
  function dragSplit(e:ReactPointerEvent<HTMLDivElement>){const box=layerRef.current?.getBoundingClientRect();if(!box)return;e.preventDefault();const el=e.currentTarget;el.setPointerCapture(e.pointerId);let w=sideW;
    const move=(ev:PointerEvent)=>{w=Math.min(70,Math.max(25,(box.right-ev.clientX)/box.width*100));setSideW(w);};
    const up=()=>{el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);try{appStorage(localStorage).setItem('trSideW',w.toFixed(1));}catch{}};
    el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);}
  useEffect(()=>{if(split&&tab==='lesson')setTab('chat');},[split,tab]);
  const ownerTargets=useRoomQuery<{rows:Target[]}>('getMyTargets',{includeHistory:false},!!room?.isOwner&&accessReady);
  const ownerSummary=useRoomQuery<ActivitySummary>('getMyActivities',{summary:true,aggregate:true,includeRecent:false},!!room?.isOwner&&accessReady);
  const ownerTarget=ownerTargets.data?.rows.find(t=>t.targetId===targetId);
  const ownerPerson=ownerTarget?activityPeople(ownerSummary.data?.overview,ownerTargets.data?.rows||[]).find(p=>p.target?.targetId===targetId):undefined;
  const latest=ownerPerson?.latest;
  const canWriteCase=!!room?.isOwner&&!!ownerPerson;
  const enrolled=(ownerPerson?.stage||room?.target.stage)==='센터수강';
  const context:ReportContext={memberId:session.account.memberId,name:session.account.name,dept:session.account.dept||'',targets:ownerTargets.data?.rows||[],overview:ownerSummary.data?.overview,today:localDate()};
  const [form,setForm]=useState<ActivityForm|null>(null),[caseBusy,setCaseBusy]=useState(false);
  const [coachDraft,setCoachDraft]=useState<string|null>(null);
  const router=useRouter();
  const [stageChange,setStageChange]=useState<ActivityStageChange>();
  const ready=!!ownerTarget&&!!ownerSummary.data;
  const flow=targetFlowIndex(ownerPerson?.stage||'',ownerTarget?.reportProfile?.course);
  const stageGauge=ownerPerson?<><div className="tr-sec tr-acts-h">진행 단계</div><div className="er-gauge"><div className="er-flow full" aria-label="진행 단계">{TARGET_FLOW.map((label,i)=><i key={label} title={label} className={(i>=8?'c ':'')+(i<flow?'done':i===flow?'now':'')}/>)}</div><div className="er-flow-lb">{TARGET_FLOW_SHORT.map((label,i)=><span key={i} title={TARGET_FLOW[i]} className={i===flow?'now':''}>{label}</span>)}</div>{flow>=0?<div className="er-flow-now">지금 <b>{TARGET_FLOW[flow]}</b> · {flow+1}/{TARGET_FLOW.length}단계{flow<TARGET_FLOW.length-1?' · 다음 '+TARGET_FLOW[flow+1]:''}</div>:null}</div></>:null;
  async function openRecentActivity(mode:'edit'|'redo'){
    if(!latest||!ready||writing.current)return;
    setWorking(true);
    dismissActionNotice();
    try{
      const {row}=await request<{row:Activity}>('getMyActivity',{id:latest.id});
      if(alive.current)setForm(mode==='redo'?redoActivity(row,context):editActivity(row,context));
    }catch(error){if(alive.current)notify((error as Error).message,true);}
    finally{if(alive.current)setWorking(false);}
  }
  function redo(){void openRecentActivity('redo');}
  async function writeCaseDraft(){
    if(!canWriteCase||writing.current)return;
    setCaseBusy(true);
    setWorking(true);
    dismissActionNotice();
    try{
      const draft=await call<CaseDraftData>('writeCaseDraft');
      if(!alive.current)return;
      rememberEntry({caseDraft:draft},session.token);
      router.replace('/community?section=story&compose=case');
    }catch(error){if(alive.current)notify((error as Error).message,true);}
    finally{if(alive.current){setWorking(false);setCaseBusy(false);}}
  }
  const editorTabs=['info','moving','concept','master'];
  const recordTabs=['info','acts','stageFb','moving','plans','hearts','master','concept','history','infoFeedback'];
  const canOpenMaster=!!room?.canEdit||!!(room?.isOwner&&ownerTarget&&ownerPerson);
  const ownActivityTab=!!room?.isOwner&&!!ownerPerson&&['plans','hearts'].includes(tab);
  const showEnrollment=ownActivityTab&&tab==='plans'&&enrolled;
  const handledByOwner=ownActivityTab||!!latest&&tab==='stageFb'||canOpenMaster&&tab==='master';
  function openTab(value:string){
    if(value==='redo'){redo();return;}
    setTab(value);
    if(value==='plans'||value==='hearts')setInsightTab(value);
    if(value==='stageFb')setStageOpened(true);
    if(value==='info')setInfoOpened(true);
    if(value==='moving'||value==='concept'||value==='master'){
      setFeedbackOpened(previous=>previous.includes(value)?previous:[...previous,value]);
    }
    if(recordTabs.includes(value))setRecordOpened(true);
    if(value==='members')void load(true);
  }
  return <div ref={layerRef} className={'tr-layer'+(split?' tr-wide':'')}><AppToast message={actionNotice?.message||''} error={actionNotice?.error} onDismiss={dismissActionNotice}/><div className={split?'tr-main':'tr-main-flat'}><div className="tr-bar"><button type="button" aria-label="닫기" disabled={busy} onClick={()=>exit()}>‹</button><div className="tr-t"><b>💬 {room?.target.name||'피드백방'}</b><small>{room?[room.target.stage,room.target.gender,room.target.ageGroup,`${room.members.length}명`].filter(Boolean).join(' · '):''}</small></div></div><ErrorNote message={error} retry={room?()=>void load(true):undefined}/>{loading?<Loading/>:null}
    {room?<>{split&&room.isOwner&&latest?<button type="button" className="tr-redo" disabled={!ready||busy} onClick={redo}><b>✏️ 재보고</b><span>오늘 날짜로 새로 보고해요 (같은 날·같은 제목이면 횟수 그대로)</span><i>›</i></button>:null}<nav className="tr-tabs" aria-label="방 메뉴">{[...(!split&&room.isOwner&&latest?[['redo','✏️ 재보고']]:[]),['members',`초대 ${room.members.length}`],...(split?[]:[['lesson',`${planWordFor(room.target.stage)}표`]]),['chat','대화'],['info','피드백 기록'],['stageFb','단계향상'],['moving','감동주기'],['concept','컨셉 짜기'],['hearts','HEARTS'],['plans',`${room.target.goalMonth?room.target.goalMonth+'월 ':''}개강`],['master','종합 피드백'],...(canWriteCase?[['case','사례로 남기기']]:[])].map(([value,label])=><button disabled={busy} key={value} className={(tab===value?'on':'')+(value==='hearts'?' hearts':value==='lesson'?' main':value==='redo'?' redo':'')} aria-pressed={tab===value} onClick={()=>openTab(value)}>{label}{['stageFb','moving','concept','hearts','plans','master','case'].includes(value)?<i className="tr-ai">AI</i>:null}</button>)}</nav>
      <div className="tr-body" ref={pane} onScroll={()=>{if(pane.current)nearBottom.current=pane.current.scrollHeight-pane.current.scrollTop-pane.current.clientHeight<100;}}>
       <div hidden={tab!=='chat'}><div role="log" aria-label="대화 내용 목록" aria-live="polite">{room.messages.map(message)}{!room.messages.length?<div className="tr-note">아직 글이 없어요.<br/>이 섭외자에 관한 <b>중요 정보</b>는 여기서 나누세요.{room.isOwner?<><br/>맨 앞 <b>👥 초대</b> 칸에서 함께할 분을 초대할 수 있어요.</>:null}</div>:null}</div></div>
       {room.canEdit&&infoOpened?<div hidden={tab!=='info'}><RoomFeedbackEditor targetId={targetId} kind="info" onChanged={()=>setMasterInfoRevision(revision=>revision+1)}/></div>:null}
       {room.canEdit&&feedbackOpened.filter(kind=>kind!=='master').map(kind=><div key={kind} hidden={tab!==kind}>
         <div className="er-open tr-fn"><RoomFeedbackEditor targetId={targetId} kind={kind} onValidation={message=>notify(message,true)}/></div>
       </div>)}
       {recordOpened?<div hidden={!recordTabs.includes(tab)||(!!room.canEdit&&editorTabs.includes(tab))||!!handledByOwner}><RoomRecords targetId={targetId} isOwner={room.isOwner} view={recordTabs.includes(tab)?tab as 'info'|'acts'|'stageFb'|'moving'|'plans'|'hearts'|'master'|'history'|'infoFeedback':'info'}/></div>:null}
       {room.isOwner&&ownerTarget&&latest&&stageOpened?<div hidden={tab!=='stageFb'}><div className="er-open tr-fn"><ClassicActivityHistory kind="fb" name={ownerTarget.targetName} latest={latest} feedbackCount={ownerPerson?.feedbackCount} targets={context.targets} room={ownerSummary.data?.reportRoom?.title||''} onChanged={()=>ownerSummary.reload()} onBusy={setWorking}/></div></div>:null}
       {canOpenMaster&&feedbackOpened.includes('master')?<div hidden={tab!=='master'}>
         <div className="tr-fn"><RoomMasterFeedback targetId={targetId} total={ownerPerson?.total} feedbackCount={ownerPerson?.feedbackCount??'–'} hasPlan={!!ownerTarget?.goalPlan} onBusy={room.isOwner?setWorking:()=>{}} infoRevision={masterInfoRevision} fileRevision={masterFileRevision}/></div>
       </div>:null}
       {ownerTarget&&showEnrollment?<div className="er-open tr-fn"><ClassicEnrollmentSummary target={ownerTarget} busy={busy} onEdit={latest?()=>void openRecentActivity('edit'):undefined}/></div>:null}
       {room.isOwner&&ownerTarget&&ownerPerson&&insightTab?<div hidden={!ownActivityTab||showEnrollment}>
         <div className="er-open tr-fn">
           <TargetInsights target={ownerTarget} view={insightTab==='plans'?'plan':'hearts'} busy={busy} onBusy={setWorking} onEdit={()=>void openRecentActivity('edit')} onCoach={setCoachDraft} fromRoom onGoalChange={()=>void load(true)} onPlanSaved={()=>setMasterFileRevision(revision=>revision+1)} onOpenHearts={event=>{if(inDialog&&appRelativePath(location.pathname)==='/coaching'){event.preventDefault();exit();}}}/>
         </div>
       </div>:null}
       {tab==='case'&&canWriteCase?<div className="er-open tr-fn"><p className="er-o-note">지금까지의 기록·HEARTS·교관 답으로 AI가 사례 틀(7항목)에 맞춰 초안을 써 드려요. 사례 글쓰기 화면에서 다듬어 올려 주세요.</p><button className="er-o-main red" disabled={busy} onClick={()=>void writeCaseDraft()}>{caseBusy?'모든 기록을 모아 사례 초안 쓰는 중…':'✍️ AI 사례 초안 쓰기'}</button></div>:null}
       {tab==='lesson'?<LessonPlan targetId={targetId} view={room.canEdit?'detail':'room'} stage={room.target.stage} request={request} onSaved={onRecordsChanged}/>:null}{tab==='lesson'?stageGauge:null}


       {tab==='members'?<RoomMembers room={room} busy={busy} request={call} run={run} notify={notify} onExit={exit}/>:null}
      </div>
    </>:null}
    {hasEntered?<div hidden={!room||tab!=='chat'}><RoomComposer request={call} busy={busy||!room} onBusy={setWorking} notify={notify} onSent={async()=>{nearBottom.current=true;await load(true);}}/></div>:null}
    </div>
    {split?<div className="tr-split" role="separator" aria-orientation="vertical" title="끌어서 폭 조절 · 두 번 누르면 반반" onPointerDown={dragSplit} onDoubleClick={()=>{setSideW(50);try{appStorage(localStorage).setItem('trSideW','50');}catch{}}}/>:null}
    {split?<aside className="tr-side" style={{flex:`0 0 ${sideW}%`}} aria-label="계획표"><div className="tr-side-h">📅 {planWordFor(room.target.stage)}표 · 노트<small>왼쪽 피드백을 보면서 날짜를 눌러 그날 계획을 적어요</small></div><LessonPlan targetId={targetId} view={room.canEdit?'detail':'room'} stage={room.target.stage} request={request} onSaved={onRecordsChanged}/>{stageGauge}</aside>:null}
    {form?<ActivityEditor initial={form} context={context} room={ownerSummary.data?.reportRoom?.title||''} onClose={()=>setForm(null)} onSaved={({message,goalTargetId,stageChange,warning})=>{setForm(null);notify(message,!!warning);ownerSummary.reload();ownerTargets.reload();if(goalTargetId===targetId){setTab('plans');setInsightTab('plans');}setStageChange(stageChange);onRecordsChanged?.();void load(true);}}/>:null}
    {stageChange?<ActivityStageNotice change={stageChange} onClose={()=>setStageChange(undefined)}/>:null}
    {coachDraft!==null?<CoachConversation text={coachDraft} onClose={()=>setCoachDraft(null)}/>:null}
  </div>;
}
