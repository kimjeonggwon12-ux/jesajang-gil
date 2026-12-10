'use client';
import Link from 'next/link';
import {planCoachDraft} from '../../lib/coach-conversation';
import {Fragment,useCallback,useEffect,useRef,useState,type FormEvent,type MouseEventHandler} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,ErrorNote,Loading} from '../Ui';
import {useQuery} from '../../lib/use-query';
import {goalMonths,localDate,type Target} from '../../lib/activities';
import {maskName} from '../../lib/status-extra';
import ClassicFeedbackText from '../presentation/ClassicFeedbackText';
import {checkedFeedbackText,infoCategories,toggleInfoCategory,type SavedFeedback,type TargetInfo,type TargetFile} from '../../lib/target-insights';

const COHORT_FLOW=[
  {label:'친분',stages:['섭외','친분']},
  {label:'만남',stages:['만남1','만남2']},
  {label:'상담',stages:['상담1','상담2']},
  {label:'복음방',stages:['복음방']},
  {label:'센터 소개',stages:['센터소개']},
  {label:'센터 인도',stages:['센터수강']},
];

function Feedback({title,value}:{title:string;value:SavedFeedback|null}){
  return value?<details className="report-preview"><summary>{title} · {value.at}</summary>{value.basis?<p className="muted">{value.basis}</p>:null}<pre>{value.text}</pre></details>:null;
}
function HistoryPager({page,total,onPage}:{page:number;total:number;onPage:(n:number)=>void}){
  return <nav className="pager" aria-label="기록 페이지"><span>{total.toLocaleString()}건 · {page}/{Math.max(1,Math.ceil(total/20))}쪽</span><div><button className="secondary" disabled={page<=1} onClick={()=>onPage(page-1)}>이전 기록</button><button className="secondary" disabled={page*20>=total} onClick={()=>onPage(page+1)}>다음 기록</button></div></nav>;
}

export default function TargetInsights({target,busy,onBusy,onEdit,onCoach,view,fromRoom=false,onOpenHearts,onGoalChange,onPlanSaved}:{view?:'info'|'plan'|'hearts';target:Target;busy:boolean;onBusy:(value:boolean)=>void;onEdit:()=>void;onCoach:(text:string)=>void;fromRoom?:boolean;onOpenHearts?:MouseEventHandler<HTMLAnchorElement>;onGoalChange?:()=>void;onPlanSaved?:()=>void}){
  const {request}=useMember(),pending=useRef(false);
  const heartsHref='/coaching?target='+encodeURIComponent(target.targetId)+(fromRoom?'&from=room':'');
  const info=useQuery<TargetInfo>('getTargetInfo',{targetId:target.targetId});
  const [tab,setTab]=useState<string>(view||'info'),[fileVersion,setFileVersion]=useState(0),[fileOpened,setFileOpened]=useState(!!view&&view!=='info');
  useEffect(()=>{if(view){setTab(view);if(view!=='info')setFileOpened(true);setPage(1);setDeleting(null);}},[view]);
  const file=useQuery<TargetFile>('getTargetFile',{targetId:target.targetId,_revision:fileVersion},fileOpened);
  const [draft,setDraft]=useState(''),[selected,setSelected]=useState(['기타']),[filter,setFilter]=useState(''),[page,setPage]=useState(1),[deleting,setDeleting]=useState<number|null>(null);
  const [running,setRunning]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [planError,setPlanError]=useState('');
  const dismissNotice=useCallback(()=>{setError('');setNotice('');},[]);
  // 생성 결과는 서버가 저장한 응답으로만 바꾼다. 실패해도 이전 결과를 지우지 않는다.
  const [feedback,setFeedback]=useState<SavedFeedback|null>(null),[master,setMaster]=useState<SavedFeedback|null>(null);
  const [goal,setGoal]=useState(target.goalCohort||'');
  const months=[...new Set([...goalMonths(localDate()),...(goal?[goal]:[])])].sort();
  const currentStage=COHORT_FLOW.findIndex(({stages})=>stages.includes(target.stage));
  async function saveGoal(value:string){await perform('목표 저장',async()=>{
    await request('updateTarget',{targetId:target.targetId,goalCohort:value});
    if(value!==goal){setPlan(null);setPlanError('');setFileVersion(v=>v+1);}
    setGoal(value);
    if(fromRoom){
      setNotice(value
        ?`${maskName(target.targetName)}님 — ${Number(value.slice(5))}월 개강 인도 목표로 체크했어요. 이제 AI 센터 인도 계획을 받아 보세요.`
        :'개강 목표를 뺐어요.');
      onGoalChange?.();
    }
  });}
  const [plan,setPlan]=useState<SavedFeedback|null>(target.goalPlan?{text:target.goalPlan,at:target.goalPlanAt,basis:target.goalPlanBasis||''}:null);
  async function perform(label:string,work:()=>Promise<void>,onError=setError){
    if(pending.current||busy)return;
    pending.current=true;onBusy(true);setRunning(label);setError('');setNotice('');
    try{await work();}catch(error){onError(error instanceof Error?error.message:'처리하지 못했어요.');}
    finally{pending.current=false;onBusy(false);setRunning('');}
  }
  function add(event:FormEvent){
    event.preventDefault();
    if(!draft.trim())return;
    void perform('정보 저장',async()=>{
      await request('addTargetInfo',{targetId:target.targetId,cats:selected,text:draft.trim()});
      setDraft('');setFilter('');setPage(1);setNotice('파악 정보를 저장했어요.');info.reload();
    });
  }
  function generate(kind:'info'|'master'|'plan'){
    const action=kind==='info'?'targetInfoFeedback':kind==='master'?'targetMasterFeedback':'planCohortLead';
    void perform(kind==='plan'?'개강 계획 작성':'피드백 작성',async()=>{
      if(kind==='plan')setPlanError('');
      const result=await request<SavedFeedback&{goalPlanAt?:string}>(action,{targetId:target.targetId});
      const saved={text:checkedFeedbackText(result.text),at:result.goalPlanAt||result.at,basis:result.basis};
      if(kind==='info')setFeedback(saved);
      else if(kind==='master')setMaster(saved);
      else{setPlan(saved);setFileVersion(v=>v+1);onPlanSaved?.();}
      if(!fromRoom)setNotice('새 결과를 저장했어요. 아래에서 펼쳐 볼 수 있어요.');
    },fromRoom&&kind==='plan'?setPlanError:setError);
  }
  const items=info.data?.items||[],filtered=items.filter(item=>!filter||infoCategories(item).includes(filter));
  const current=Math.min(page,Math.max(1,Math.ceil(filtered.length/20)));
  const plans=(file.data?.plans||[]).filter(row=>row.text!==plan?.text);
  const planPage=Math.min(page,Math.max(1,Math.ceil(plans.length/20)));
  const visiblePlans=fromRoom?plans:plans.slice((planPage-1)*20,planPage*20);
  const heartsPage=Math.min(page,Math.max(1,Math.ceil((file.data?.hearts.length||0)/20)));
  return <section className={fromRoom?undefined:'target-insights'} style={fromRoom?{display:'contents'}:undefined}>
    {!view?<nav className="tabs" aria-label="대상자 누적 정보">{[['info','파악 정보'],['plan','개강 계획'],['hearts','HEARTS·교관 답변']].map(([value,label])=><button className="secondary" key={value} disabled={busy} aria-pressed={tab===value} onClick={()=>{setTab(value);if(value!=='info')setFileOpened(true);setPage(1);setDeleting(null);}}>{label}</button>)}</nav>:null}
    {running?<Loading>{running} 중이에요. 잠시 기다려 주세요.</Loading>:null}
    {fromRoom?<AppToast message={error||notice} error={!!error} onDismiss={dismissNotice}/>:<><ErrorNote message={error}/>{notice?<p role="status">{notice}</p>:null}</>}
    {tab==='info'?<>
      <ErrorNote message={info.error} retry={info.reload}/>{info.loading?<Loading/>:info.data?<>
        <h3>대화하며 알게 된 정보</h3>
        <form onSubmit={add}>
          <fieldset disabled={busy}><legend>분류 · 여러 개 선택할 수 있어요</legend><div className="toolbar">{info.data.cats.map(cat=><label className="check-label" key={cat}><input type="checkbox" checked={selected.includes(cat)} onChange={()=>setSelected(s=>toggleInfoCategory(s,cat))}/>{cat}</label>)}</div></fieldset>
          <label>파악한 내용<textarea rows={4} maxLength={2000} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)} placeholder="새로 알게 된 것을 남겨 주세요."/></label>
          <button className="primary" disabled={busy||!draft.trim()}>정보 저장</button>
        </form>
        <div className="toolbar"><button className="secondary" disabled={busy||!items.length} onClick={()=>generate('info')}>파악 정보 피드백 받기</button><button className="secondary" disabled={busy} onClick={()=>generate('master')}>누적 종합 피드백 받기</button></div>
        <Feedback title="파악 정보 피드백" value={feedback||info.data.feedback}/><Feedback title="종합 피드백" value={master||info.data.master}/>
        <label>정보 분류 보기<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);setDeleting(null);}}><option value="">전체 ({items.length})</option>{info.data.cats.map(cat=><option key={cat} value={cat}>{cat} ({items.filter(item=>infoCategories(item).includes(cat)).length})</option>)}</select></label>
        <HistoryPager page={current} total={filtered.length} onPage={setPage}/>
        {filtered.slice((current-1)*20,current*20).map(item=><article className="panel" key={item.id}><p className="muted">{infoCategories(item).join(' · ')} · {item.at}</p><p className="pre-wrap">{item.text}</p>{deleting===item.id?<div><p>이 파악 정보를 지울까요?</p><div className="toolbar"><button className="secondary" disabled={busy} onClick={()=>setDeleting(null)}>취소</button><button className="primary danger" disabled={busy} onClick={()=>void perform('정보 삭제',async()=>{await request('deleteTargetInfo',{targetId:target.targetId,id:item.id});setDeleting(null);info.reload();setNotice('파악 정보를 지웠어요.');})}>이 정보 삭제</button></div></div>:<button className="text-button danger" disabled={busy} onClick={()=>setDeleting(item.id)}>정보 지우기</button>}</article>)}
        {!filtered.length?<p className="empty">이 분류에 남긴 정보가 없어요.</p>:null}
      </>:null}
    </>:<>
      <ErrorNote message={file.error} retry={file.reload}/>
      {tab==='plan'?<>
        <div className="er-o-h">몇 월 개강으로 인도할까요?</div><div className="gl-chips">{months.map(month=><button type="button" key={month} className={goal===month?'on':''} disabled={busy} onClick={()=>void saveGoal(month)}>{Number(month.slice(5))}월 개강</button>)}{goal?<button type="button" disabled={busy} onClick={()=>void saveGoal('')}>목표 빼기</button>:null}</div>
        {goal?<><div className="gl-flow" style={{marginTop:12}}>{COHORT_FLOW.map(({label},index)=><Fragment key={label}>
          {index>0?<i aria-hidden="true">›</i>:null}
          <span className={index<currentStage?'done':index===currentStage?'now':''}>{label}</span>
        </Fragment>)}</div><button type="button" className="er-o-main" disabled={busy} onClick={()=>generate('plan')}>{running==='개강 계획 작성'?<><span className="loading loading-spinner loading-xs"/> 기록 전부 모아 설계 중…</>:`🤖 AI ${Number(goal.slice(5))}월 개강 센터 인도 계획 ${plan?'다시 ':''}설계`}</button>
        {planError?<div className="er-o-card" role="alert">⚠️ {planError}</div>:null}
        {plan?<><div className="er-o-h">지금 계획 <span>{plan.at?.slice(0,16)}{plan.basis?' · '+plan.basis:''}</span></div><div className="er-o-card plan"><ClassicFeedbackText text={plan.text}/></div></>:null}
        {file.loading?<Loading/>:plans.length?<><div className="er-o-h">지난 계획 <span>{plans.length}개 · 새것부터</span></div>{visiblePlans.map((row,index)=><details className="er-o-card plan" key={index}><summary>{row.at.slice(0,16)} · {row.input?.split(' · ')[0]}</summary><ClassicFeedbackText text={row.text}/></details>)}{!fromRoom&&plans.length>20?<HistoryPager page={planPage} total={plans.length} onPage={setPage}/>:null}</>:null}
        <div className="gl-guide"><div><span>💬 구체적인 대화·상황 피드백은 <b>HEARTS(AI상담)</b>에서</span><Link href={heartsHref} replace={fromRoom} onClick={onOpenHearts}>HEARTS ›</Link></div><div><span>🧑‍🏫 계획은 꼭 <b>담당 교관님과 상의</b>해서 확정하세요</span><button type="button" disabled={busy} onClick={()=>onCoach(planCoachDraft({...target,goalCohort:goal}))}>교관님께 ›</button></div></div></>:null}
      </>:<>
        <Link className="tr-hearts-go" href={heartsHref} replace={fromRoom} onClick={onOpenHearts}><b>❤️ HEARTS 상담 화면 열기</b><span>대상·단계·MBTI 드롭다운 화면에 이분의 기본 정보와 지금까지 기록이 들어가요. MBTI는 기록으로 추정해서 넣을 수도 있어요.</span><i>열기 ›</i></Link>
        {file.loading?<Loading/>:file.data?.hearts.length?<><div className="er-o-h">HEARTS 상담 기록 <span>{file.data.hearts.length}건 · 새것부터</span></div>{file.data.hearts.slice((heartsPage-1)*20,heartsPage*20).map((row,index)=><details className="er-o-card" key={index} open={index===0}><summary>{row.at.slice(0,10)} · {row.source||'상담'}{row.answer?' · 교관 답 있음':''}</summary><div className="er-o-sit">{row.situation}</div>{row.ai?<ClassicFeedbackText text={row.ai}/>:null}{row.answer?<div className="er-o-ans"><b>🧑‍🏫 {row.handler||'교관'} 답</b><ClassicFeedbackText text={row.answer}/></div>:null}</details>)}{file.data.hearts.length>20?<HistoryPager page={heartsPage} total={file.data.hearts.length} onPage={setPage}/>:null}</>:<div className="er-o-note">아직 이 사람 이야기로 받은 HEARTS 상담이 없어요. 상담 상황에 이름(예: 홍*동)이 들어가면 여기에 쌓여요.</div>}
      </>}

    </>}
  </section>;
}
