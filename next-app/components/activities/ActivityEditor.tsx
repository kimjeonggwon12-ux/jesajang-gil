'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useCallback,useId,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {createReportTools,roleShortLabel,ROLE_OPTIONS,activityOptionsForRoles,ACT_CHIP_LABEL,GENDER_OPTIONS,AGE_GROUP_OPTIONS,REACTION_OPTIONS,TARGET_STAGES_FALLBACK} from '../../lib/activity-report.mjs';
import {activityPayload,activitySaveNotice,addLesson,removeLesson,normalizeActivity,selectActivityItem,selectActivityRole,applyTarget,goalMonths,readDrafts,saveActivityDraft,removeActivityDraft,draftForm,type ActivityForm,type ActivitySaveResult,type ReportContext,type ReportField,type Draft,type Target} from '../../lib/activities';
import {reportPhoto} from '../../lib/activity-photo';
import {useRouter} from 'next/navigation';
import {rememberEntry} from '../../lib/entry-handoff';
import {maskName} from '../../lib/status-extra';
import {HEARTS_STAGE_MAP,ageGenderToOrg} from '../../lib/coaching-prompts.mjs';
import {useMember} from '../MemberArea';
import {AppToast,Modal} from '../Ui';
import LegacyActivityFields from './LegacyActivityFields';
import legacyStyles from './LegacyActivityFields.module.css';

const reactionHint='수강생의 깨달음이나 반응을 기록해주세요.';

function Choices({label,values,selected,onSelect,labels,scroll=false,hideLabel=false}:{label:ReactNode;values:string[];selected:string[];onSelect:(value:string)=>void;labels?:(v:string)=>string;scroll?:boolean;hideLabel?:boolean}){return <fieldset className="classic-choices"><legend className={hideLabel?'sr-only':'act-field-label'}>{label}</legend><div className={scroll?'act-chip-scroll':'act-chip-wrap'}>{values.map(value=><button type="button" className={'act-chip-btn'+(selected.includes(value)?' on':'')} aria-pressed={selected.includes(value)} onClick={()=>onSelect(value)} key={value}>{labels?labels(value):(ACT_CHIP_LABEL as Record<string,string>)[value]||value}</button>)}</div></fieldset>;}
export default function ActivityEditor({initial,context,room,onClose,onSaved,inline=false,onLegacyCoach}:{inline?:boolean;initial:ActivityForm;context:ReportContext;room:string;onClose:(form:ActivityForm)=>void;onSaved:(result:ActivitySaveResult)=>void;onLegacyCoach?:()=>void}){
 const {request,query,session}=useMember(),router=useRouter(),[f,setForm]=useState(()=>normalizeActivity(structuredClone(initial),context)),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[photoBusy,setPhotoBusy]=useState(false),[drafts,setDrafts]=useState<Draft[]>(()=>readDrafts(context.memberId));
 const dismissNotice=useCallback(()=>{setNotice('');setError('');},[]),titleId=useId();
 const pending=useRef(false),tools=createReportTools(context),r=f.rp,update=(change:(value:ActivityForm)=>void)=>setForm(previous=>{const value=structuredClone(previous);change(value);return normalizeActivity(value,context);});
 const legacyFields=inline&&!f.editId&&!f.redoFrom&&!f.existingTargetId&&!f.draftId;
 const field=(key:ReportField,label:string,type='text',maxLength?:number,placeholder?:string,hide=false)=><label key={key}><span className={hide?'sr-only':'act-field-label'}>{label}</span><input className="act-input" aria-label={label} type={type} value={r[key]} maxLength={maxLength} inputMode={['age','phone4','eduTotal'].includes(key)?'numeric':undefined} placeholder={placeholder} onChange={event=>update(value=>{value.rp[key]=event.target.value;if(key==='eduTotal')value.rpTotalAuto=false;})} onBlur={key==='age'?()=>update(value=>{const age=tools.rpAgeGroup(value.rp.age);if(age)value.targetAgeGroup=age;}):undefined}/></label>;
 function coach(){
  const parts=[f.targetName.trim()?'대상자: '+maskName(f.targetName):'',f.targetStage?'단계: '+f.targetStage:'',f.todayWork.trim()?'오늘 한 일: '+f.todayWork.trim():'',f.nextWork.trim()?'다음 할 일: '+f.nextWork.trim():''].filter(Boolean);
  const coaching={stage:(HEARTS_STAGE_MAP as Record<string,string>)[f.targetStage]||'',targetGroup:ageGenderToOrg(f.targetAgeGroup,f.targetGender)||'',situationText:parts.join(' / ')};
  if(legacyFields&&onLegacyCoach){
   rememberEntry({coaching},session.token);
   onLegacyCoach();
   return;
  }
  rememberEntry({hints:{memberId:context.memberId,name:context.name,dept:context.dept},chat:null,activity:structuredClone(f),coaching},session.token);
  router.push(legacyFields?'/feedback-room.html':'/coaching?tab=student'+(f.existingTargetId?'&target='+encodeURIComponent(f.existingTargetId):''));
 }
 const options=[...new Set([...activityOptionsForRoles(f.roles),...f.items])],enrolled=tools.rpIsEnrolled(f),auto=tools.rpAutoChecks(f);
 function saveDraft(){
  setError('');
  try{
   const location=saveActivityDraft(context.memberId,f);
   setDrafts(readDrafts(context.memberId));
   update(value=>Object.assign(value,location));
   setNotice('임시 저장했어요 💾 보고방에는 올라가지 않았어요');
  }catch(error){setError((error as Error).message);}
 }
 function selectedDraft(draft:Draft){return f.draftId===draft.id&&f.draftStorageKey===draft.storageKey;}
 function removeDraft(draft:Draft){
  if(!confirm('이 임시 저장을 지울까요?'))return;
  try{
   removeActivityDraft(context.memberId,{draftId:draft.id,draftStorageKey:draft.storageKey});
   setDrafts(readDrafts(context.memberId));
   if(selectedDraft(draft))update(value=>{value.draftId=null;value.draftStorageKey=undefined;});
  }catch(error){setError((error as Error).message);}
 }
 async function photos(files:FileList|null){
  if(!files||photoBusy)return;
  const selected=Array.from(files).slice(0,3-f.photos.length),values:string[]=[];
  if(!selected.length)return;
  setPhotoBusy(true);dismissNotice();
  try{for(const file of selected)values.push(await reportPhoto(file));}
  catch(error){setError((error as Error).message);}
  finally{
   if(values.length)update(form=>{form.photos=[...form.photos,...values].slice(0,3);});
   setPhotoBusy(false);
  }
 }
 async function submit(event:FormEvent){
  event.preventDefault();if(pending.current||photoBusy)return;
  if(!f.roles.length){alert('역할을 하나 이상 선택해주세요.');return;}
  if(!f.activityItem){alert('활동 항목을 선택해주세요.');return;}
  pending.current=true;setBusy(true);setError('');
  try{
   const payload=activityPayload(f,context);
   const {date,roles,activityItem,target,consultTitle,gospelSubject,reaction,reactionNote}=payload;
   const hasReaction=['상담1','상담2','복음방'].includes(activityItem);
   // 이전 활동 기록 양식은 별도의 상세 보고문을 함께 보내지 않는다.
   const body=legacyFields?{date,roles,activityItem,target,consultTitle,gospelSubject,reaction:hasReaction?reaction:'',reactionNote:hasReaction?reactionNote:''}:payload;
   const result=await request<{id?:number;merged?:boolean;reported?:boolean;reposted?:boolean;reportError?:string;repostError?:string;tierNow?:string;tierUpdatePending?:boolean;targetSyncPending?:boolean;restGoal?:number;restCount?:number}>(f.editId?'updateActivity':'submitActivity',body);
   let extra='',warning=!!(result.reportError||result.repostError||result.targetSyncPending);
   if(result.targetSyncPending&&(f.editId||result.merged))extra+=' 섭외자 정보에는 반영하지 못했어요. 활동 기록은 다시 등록할 필요 없어요.';
   if(!f.editId&&!result.merged){
    if(result.tierUpdatePending)extra+=' 등급 반영은 완료하지 못했어요. 활동을 다시 등록하지 않아도 됩니다.';
    else if(result.tierNow)extra+=' 🌱 활동교사로 바뀌었어요!';
    else if(result.restGoal)extra+=` 🌱 활동교사까지 이번 달 ${result.restCount}/${result.restGoal}건`;
   }
   if(!f.editId&&f.draftId){try{removeActivityDraft(context.memberId,f);}catch{extra+=' 기기의 임시 저장은 직접 지워 주세요.';}}
   let goalTargetId:string|undefined;
   let goalError='';
   if(!f.editId&&!result.merged&&!result.targetSyncPending&&!enrolled&&f.goalCohort&&f.targetName.trim()){
    try{
     const list=await query<{rows:Target[]}>('getMyTargets',{includeHistory:false});
     const target=list.rows.find(t=>t.targetName.trim()===f.targetName.trim());
     if(!target)throw Error('대상자를 찾지 못했어요.');
     await request('updateTarget',{targetId:target.targetId,goalCohort:f.goalCohort});
     goalTargetId=target.targetId;
    }catch(error){
     warning=true;
     goalError='기록은 남겼지만 개강 목표 저장에 실패했어요: '+(error instanceof Error?error.message:'다시 시도해 주세요.');
    }
   }
   const previous=context.targets.find(target=>target.targetName.trim()===f.targetName.trim());
   const nextStage=TARGET_STAGES_FALLBACK.indexOf(f.targetStage);
   const stageChange=previous&&!f.editId&&!result.merged&&!result.targetSyncPending&&nextStage>TARGET_STAGES_FALLBACK.indexOf(previous.stage)
    ? {name:previous.targetName,from:previous.stage,to:f.targetStage}:undefined;
   const message=goalError||activitySaveNotice(result,!!f.editId,goalTargetId?f.goalCohort:'')+extra;
   onSaved({message,form:f,goalTargetId,stageChange,warning});
  }catch(error){window.alert(`${f.editId?'수정':'등록'} 중 오류가 발생했습니다: ${(error as Error).message}`);}finally{pending.current=false;setBusy(false);}
 }
 const reportPick=(key:ReportField,label:string,values:string[],custom=false)=><div>
  <Choices label={custom?<>{label} <span className="rp-opt">· 선택</span></>:label} values={values} selected={[r[key]]} onSelect={v=>update(value=>{value.rp[key]=value.rp[key]===v?'':v;})}/>
  {custom?<input className="act-input" aria-label={`${label} 직접 입력`} value={values.includes(r[key])?'':r[key]} placeholder="목록에 없으면 직접 적기" onChange={e=>update(value=>{value.rp[key]=e.target.value;})}/>:null}
 </div>;
 const sameReportDate=!!f.redoFrom&&f.date===f.redoDate;
 const shortDate=(value:string)=>value.slice(5).replace('-','/').replace(/^0/,'');
 const dateInput=(className:string)=><input className={className} aria-label="활동 날짜" type="date" value={f.date} max={context.today} onChange={e=>{const date=e.target.value;update(v=>{v.date=date;});}}/>;
 const reportTier=tools.rpTier(f.activityItem),isEdu=reportTier==='edu',isCenter=reportTier==='center';
 const optional=!isEdu&&!isCenter?<span className="rp-opt"> · 아는 것만</span>:null;
 const title=f.editId?'보고 기록 고치기':inline?'활동 기록':'오늘 활동, 보고해볼까요?';
 if(legacyFields)return <section className={`${legacyStyles.card} legacy-activity-editor`} aria-labelledby={titleId}>
  <div className={legacyStyles.heading}><h2 id={titleId}>{title}</h2></div>
  <LegacyActivityFields form={f} today={context.today} busy={busy} update={update} submit={submit} coach={coach}/>
 </section>;
 const form=<form onSubmit={submit} className="activity-form act-sheet-form"><fieldset disabled={busy||photoBusy} className="classic-form-stack">
  <p className="act-sheet-sub">{f.editId?'고쳐서 저장하면 보고방에 수정본이 올라가요.':'저장하면 보고방 문자 틀 그대로 보고방에 올라가요.'}</p>
  {f.editId?<div className="rp-edit-guide">✍️ <b>지난번에 적은 내용이 그대로 들어 있어요.</b><br/>바꿀 칸만 고치고 맨 아래 <b>[고친 내용 저장 · 재보고]</b>를 누르면, 나머지는 그대로 두고 고친 내용으로 다시 보고돼요.</div>:f.redoFrom?<div className="rp-edit-guide">📅 <b>오늘 날짜로 새로 보고해요.</b> 섭외자 정보는 지난 기록에서 그대로 가져왔어요.<br/>오늘 한 <b>교육 제목</b>을 새로 적으면 횟수가 1회 늘어요. 같은 날 같은 제목으로 다시 올리면 그 보고를 고친 것으로 처리돼 횟수는 그대로예요.</div>:null}
  {!f.editId&&drafts.length?<details className="rp-drafts" open={!f.draftId}><summary>💾 임시 저장 {drafts.length}건 <span>· 눌러서 이어 쓰기</span></summary>{drafts.map(d=><div className={'rp-dr'+(selectedDraft(d)?' on':'')} key={JSON.stringify([d.storageKey,d.id])}><button type="button" className="rp-dr-open" onClick={()=>{setForm(draftForm(d,context));setNotice('임시 저장을 불러왔어요. 다 쓰면 [보고 기록 남기기]로 올려 주세요.');}}><b>{d.name||'이름 없음'}</b><span>{d.item||'활동 미선택'} · {new Date(d.at).toLocaleString('ko-KR')}</span></button><button type="button" className="rp-dr-x" aria-label={`${d.name||'이름 없음'} 임시 저장 지우기`} onClick={()=>removeDraft(d)}>✕</button></div>)}</details>:null}
  {f.redoFrom||f.editId?<div className={'rd-date'+(sameReportDate?' warn':f.editId?' edit':'')}>
   <div className="rd-h">📅 활동한 날짜 <span>{f.editId?'고치는 기록의 날짜':'꼭 확인! 이 날짜가 바뀌어야 활동이 쌓여요'}</span></div>
   <div className="rd-row">{dateInput('rd-inp')}{field('time','활동 시간','text',undefined,'시간 예) 오후 3시',true)}</div>
   {f.editId?<div className="rd-st edit">✏️ 지금은 <b>{shortDate(f.date)} 기록을 고치는 중</b>이에요. 날짜를 바꿔도 횟수는 늘지 않아요.<br/>새 회차는 <b>[✏️ 재보고]</b>로 올려 주세요.</div>:sameReportDate?<div className="rd-st warn">⚠️ <b>지난 보고({shortDate(f.date)})와 같은 날</b>이에요. 제목도 같으면 그 보고를 고친 것으로 처리돼 <b>횟수가 늘지 않아요.</b></div>:<div className="rd-st ok">✅ <b>{shortDate(f.date)} 새 보고</b> — 저장하면 활동 횟수가 <b>1회 늘어요.</b>{f.redoDate?<small> (지난 보고 {shortDate(f.redoDate)})</small>:null}</div>}
  </div>:<div className="act-form-group"><div className="act-step-label">언제 있었던 일인가요?</div><div className="rp-row2">{dateInput('act-input')}{field('time','활동 시간','text',undefined,'시간 예) 오후 3시',true)}</div></div>}
  <div className="act-form-group"><Choices label="어떤 역할로 함께하셨어요? · 여러 개 가능 (협력은 단독)" values={ROLE_OPTIONS} selected={f.roles} labels={roleShortLabel} onSelect={role=>update(value=>selectActivityRole(value,role))}/></div>
  <div className="act-form-group"><div className="act-step-label">어떤 활동을 하셨나요? <span className="rp-opt">· 여러 개 가능</span></div>{f.roles.length?<><Choices label="활동 항목" hideLabel scroll values={options} selected={f.items} onSelect={item=>update(value=>selectActivityItem(value,item))}/><p className="rp-opt">예) 찾기 활동·전단지·좌판 → 섭외·찾기 · 사랑이 피드백 → 피드백 · 동호회(외부·내부) → 동호회 · 내부 복음방 → 식구 복음방 · 센터 관리 → 센터소개·센터수강</p>{f.activityItem?<div className={'rp-tier rp-tier-'+tools.rpTier(f.activityItem)}><b>[{tools.rpTitle(f.activityItem)}]</b> {f.items.length>1?<span className="rp-opt">· {f.items.join(', ')} 중 {f.activityItem} 기준 </span>:null}{(tools.RP_TIER_NOTE as Record<string,string>)[tools.rpTier(f.activityItem)]}</div>:null}</>:<p className="rp-opt">역할을 먼저 골라주시면 보여드릴게요</p>}</div>
  <div className="act-form-group"><div className="act-step-label">✅ 확인 사항{optional}</div><div className="rp-checks">{tools.RP_CHECKS.map(([key,label]:string[],i:number)=><div key={key}><div className="rp-ck"><span>{['①','③','④','⑤'][i]} {label}</span>{['O','X'].map(v=><button type="button" key={v} aria-label={`${label} ${v}`} aria-pressed={r.checks[key]===v} className={'act-chip-btn'+(r.checks[key]===v?' on':'')} onClick={()=>update(form=>{form.rp.checks[key]=form.rp.checks[key]===v?'':v;})}>{v}</button>)}</div>{i===0?<div className="rp-ck"><span>② 단계 여부</span><div className="rp-ck-marks">{tools.RP_STAGE_MARKS.map((v:string)=><button type="button" className={'act-chip-btn'+(r.stageMark===v?' on':'')} aria-pressed={r.stageMark===v} key={v} onClick={()=>update(value=>{value.rp.stageMark=value.rp.stageMark===v?'':v;})}>{v}</button>)}</div></div>:null}</div>)}</div></div>
  {auto?<div className="act-form-group"><div className="act-step-label">자동 체크 <span className="rp-opt">· 앱 기록으로 저절로 표시돼요</span></div><div className="rp-auto">{[['단상 피백',auto.fb?`O · ${auto.fbN}회`:'X',auto.fb],['개강 피백',auto.plan?'O':'X',auto.plan],['개강 목표',auto.goal||'X',!!auto.goal]].map(([l,v,ok])=><span key={String(l)} className={ok?'ok':''}>{l}<b>{v}</b></span>)}</div><p className="rp-opt">X 항목은 저장한 뒤 기록 카드의 관리 흐름에서 바로 할 수 있어요.</p></div>:null}
  <div className="act-form-group"><div className="act-step-label">💞{isEdu||isCenter?'수강생':'섭외자'} 정보</div><div className="classic-field-stack">
   {context.targets.some(t=>!t.completed)?<select className="act-input" aria-label="이전에 만난 분" value={f.existingTargetId} onChange={event=>update(value=>{value.existingTargetId=event.target.value;const target=context.targets.find(t=>t.targetId===event.target.value);if(target)applyTarget(value,target,context);})}><option value="">이전에 만난 분 고르기 (또는 아래에 새로 입력)</option>{context.targets.filter(t=>!t.completed).map(t=><option key={t.targetId} value={t.targetId}>{t.targetName} · {t.stage||'-'}</option>)}</select>:null}
   <label><span className="act-field-label">이름 <span className="rp-opt">· 실명으로 적어요 (내가 쓸 때만 보이고, 다른 화면에선 가려져요)</span></span><input className="act-input" aria-label="대상자 이름" placeholder="예) 홍길동" value={f.targetName} onChange={event=>update(value=>{value.targetName=event.target.value;})}/></label>
   {f.editId&&f.editOrigName&&f.targetName.trim()&&f.targetName.trim()!==f.editOrigName?<p className="rp-rename">이름을 바꾸면 기존 대상자와 다른 기록의 이름도 함께 바뀔 수 있습니다. 같은 이름의 다른 대상자가 있으면 합치지 않습니다.</p>:null}
   <Choices label="성별" values={GENDER_OPTIONS} selected={[f.targetGender]} onSelect={v=>update(value=>{value.targetGender=value.targetGender===v?'':v;})}/><Choices label="연령대" scroll values={AGE_GROUP_OPTIONS} selected={[f.targetAgeGroup]} onSelect={v=>update(value=>{value.targetAgeGroup=value.targetAgeGroup===v?'':v;})}/>
   <div className="rp-row2">{field('age','나이 · 숫자','text',3,'예) 26')}{field('phone4','전화번호 뒷자리 · 선택','text',4,'예) 2249')}</div>
   {reportPick('faith','신앙',tools.RP_FAITH,true)}{reportPick('recruitType','섭외유형',tools.RP_RECRUIT,true)}
   <div className="rp-privacy">🔒 전화 뒷자리·신앙·섭외유형은 <b>앱 안에서만</b> 보관돼요. 텔레그램 보고방에는 빠지고, 이름은 <b>홍○동</b>·나이는 <b>연령대</b>로만 올라가요. 전체 전화번호·주소·주민번호·건강 정보는 적지 마세요.</div>
   {enrolled?<><Choices label="개강 · 몇 월 개강반인가요?" scroll values={['none',...tools.rpEnrollMonths()]} labels={v=>v==='none'?'해당 없음':v+'월'} selected={[r.enroll]} onSelect={v=>update(value=>{value.rp.enroll=value.rp.enroll===v?'':v;})}/><div className="rp-row2">{field('center','수강 센터','text',undefined,'예) 덕진2')}{field('cohortNo','기수','text',12,'예) BEP 4 · 431')}</div>{reportPick('course','수강 과정 · 지금 어디까지',tools.RP_COURSES)}{tools.rpEnrollLine(r)?<div className="rp-enroll-line">🎓 {tools.rpEnrollLine(r)}</div>:null}</>:field('center','목표 센터명','text',undefined,'예) 덕진2 센터')}
   <Choices label="지금 어느 단계인가요?" scroll labels={v=>v} values={TARGET_STAGES_FALLBACK} selected={[f.targetStage]} onSelect={v=>update(value=>{value.targetStage=value.targetStage===v?'':v;})}/>
   {!enrolled?<Choices label="몇 월 개강 센터 인도를 목표로 할까요? · 선택" values={[...new Set([...goalMonths(context.today),...(f.goalCohort?[f.goalCohort]:[])])]} labels={v=>`${Number(v.slice(5))}월 개강`} selected={[f.goalCohort]} onSelect={v=>update(value=>{value.goalCohort=value.goalCohort===v?'':v;})}/>:null}
   <div style={{fontSize:12,color:'var(--dg-text-sub)'}}>앱 목록과 보고방에서는 섭외자 이름을 가려요.</div>
  </div></div>
  <div className="act-form-group"><div className="act-step-label">🤝 함께하는 팀 <span className="rp-opt">· 이름(고유번호), 소통자는 전화번호</span></div><div className="rp-team">{tools.RP_TEAM.map(([key,label,icon]:string[])=><label key={key}><span>{icon}{label}</span><input className="act-input" value={r.team[key]||''} placeholder={key==='comm'?'000(전화번호)':'000(고유번호)'} onChange={event=>update(value=>{value.rp.team[key]=event.target.value;value.rpAuto[key]=false;})}/></label>)}</div></div>
  <div className="act-form-group"><div className="act-step-label">🔸{isEdu?'교육':'활동'} 내용 및 반응</div><div className="classic-field-stack"><div className="rp-row2">{field('eduTotal',isEdu?'교육 총횟수 · 자동':'총횟수','text',3,'예) 4')}{reportPick('eduWeekly','주중횟수',tools.RP_WEEKLY)}</div>
   <label><span className="act-field-label">{isEdu?'교육 제목':'제목 · 오늘 나눈 주제(교육 제목 누적에 쌓여요)'}</span><input className="act-input" value={f.extraTitle} placeholder={isEdu?'예) 영혼을 위한 투자':'예) 자전거 타며 고민 나눔'} onChange={event=>update(value=>{value.extraTitle=event.target.value;})}/></label>
   <label><span className="act-field-label">{isEdu?'1. 교육내용':'1. 오늘 한 일'}</span><textarea className="act-input" value={f.todayWork} placeholder={isEdu?'예) 잘 먹고 잘 살기 위해 투자하듯, 영혼이 잘 되기 위한 투자도 필요하다':'편하게 적어주세요. 짧아도 괜찮아요.'} onChange={event=>update(value=>{value.todayWork=event.target.value;})}/></label>
   <div>
    <Choices label="2. 반응" values={REACTION_OPTIONS} selected={[f.reaction]} onSelect={v=>update(value=>{value.reaction=value.reaction===v?'':v;})}/>
    <div id={titleId+'-reaction-hint'} className="rp-opt" style={{marginTop:10}}>{reactionHint}</div>
    <textarea className="act-input classic-reaction" aria-label="반응 상세" aria-describedby={titleId+'-reaction-hint'} placeholder={reactionHint} style={{marginTop:6}} value={f.reactionNote} onChange={event=>update(value=>{value.reactionNote=event.target.value;})}/>
   </div>
   <label><span className="act-field-label">{isEdu?'차후 교육 주제(계획)':'다음 계획'}</span><textarea className="act-input" value={f.nextWork} placeholder={isEdu?'다음 교육에서 다룰 주제':'다음 만남에서 하고 싶은 것'} onChange={event=>update(value=>{value.nextWork=event.target.value;})}/></label>{field('nextDate',isEdu?'다음 교육 날짜 · 선택':'다음 만남 날짜 · 선택','date')}{field('request','요청사항 · 교관·관리자에게','text',undefined,'없으면 비워 두세요')}
  </div></div>
  <div className="act-form-group"><div className="act-step-label">📚 누적 교육 제목 <span className="rp-opt">· 이 섭외자에게 한 교육을 차례로</span></div><div className="rp-ls">{tools.rpLessonSlots(f).map((slot:{today?:boolean;i?:number},index:number)=>slot.today?<div className="rp-ls-row today" key="today"><span className="rp-ls-n">{index+1}</span><span className="rp-ls-t">{f.extraTitle}</span><em>오늘 · 위 &apos;교육 제목&apos;</em></div>:<div className="rp-ls-row" key={slot.i}><span className="rp-ls-n">{index+1}</span><input className="act-input" placeholder="교육 제목" aria-label={`누적 교육 제목 ${index+1}`} value={String(typeof r.lessons[slot.i!]==='string'?r.lessons[slot.i!]:r.lessons[slot.i!]?.title||'')} onChange={event=>update(value=>{value.rp.lessons[slot.i!]={date:value.rp.lessons[slot.i!]?.date||value.date,title:event.target.value};value.rpLessonsEdited=true;})}/><button type="button" className="rp-ls-x" aria-label={`누적 교육 제목 ${index+1} 삭제`} onClick={()=>update(value=>removeLesson(value,slot.i!))}>✕</button></div>)}<button type="button" className="rp-ls-add" onClick={()=>update(addLesson)}>＋ 제목 추가</button></div><p className="rp-opt">위 &apos;교육 제목&apos;에 적으면 다음 번호로 붙고, [＋ 제목 추가]로 적은 줄은 그다음 번호로 이어져요.</p></div>
  <div className="act-form-group"><div className="act-step-label">🏁 센터보내기 플랜{tools.rpSent(f)?'':' (예정)'}{optional}</div><div className="rp-team">{tools.RP_PLAN.map(([key,label]:string[])=><label key={key}><span>🌱{label}</span><input className="act-input" type="date" value={r.plan[key]||''} onChange={event=>update(value=>{value.rp.plan[key]=event.target.value;})}/></label>)}</div><p className="rp-opt">⬆️ 위 항목 외에 필요한 사항들은 섭외자에 맞게 계획 세우기</p></div>
  <div className="act-form-group"><div className="act-step-label">📷 사진 <span className="rp-opt">· 최대 3장, 보고가 전달되면 새 사진은 묶어서 보내요</span></div><div className="rp-privacy">🔒 <b>섭외자 얼굴·이름표·연락처가 보이는 사진은 올리지 마세요.</b> 교재·장소·교사 사진만. 대화 녹음 파일도 올리지 않아요.</div><div className="rp-photos">{f.photos.map((url,index)=><div className="rp-ph" key={index}><img src={appPath(url)} alt={`보고 사진 ${index+1}`}/><button type="button" className="rp-ph-rm" aria-label={`보고 사진 ${index+1} 빼기`} onClick={()=>update(value=>{value.photos.splice(index,1);})}>✕</button></div>)}{f.photos.length<3?<label className="rp-ph-add">📷 {f.photos.length}/3<input type="file" aria-label="사진 선택" hidden accept="image/*" multiple onChange={event=>{void photos(event.target.files);event.target.value='';}}/></label>:null}</div></div>
  <details className="rp-preview"><summary>📨 보고 문자 미리보기 <span>· 보고방에는 맨 위·맨 아래에 "🙋 보고자 : #{context.name}"이 붙어요</span></summary><pre>{tools.rpReportText(f)}</pre><button type="button" className="act-btn-ghost" onClick={async()=>{try{await navigator.clipboard.writeText(tools.rpReportText(f));setNotice('보고 문자를 복사했어요.');}catch{setError('복사하지 못했어요. 미리보기에서 글을 선택해 주세요.');}}}>보고 문자 복사</button></details>
  <div className={'tg-note'+(f.editId?' edit':'')+(room?'':' off')}>
   <svg className="tg-logo" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#2AABEE"/>
    <path fill="#fff" d="M5.4 11.8l11.6-4.5c.54-.2 1.01.13.83.94l-1.97 9.3c-.15.66-.54.82-1.09.51l-3-2.21-1.45 1.39c-.16.16-.29.29-.6.29l.21-3.05 5.56-5.02c.24-.21-.05-.33-.38-.12l-6.87 4.33-2.96-.93c-.64-.2-.66-.64.13-.95z"/>
   </svg>
   <span>{room?<><b>연결된 보고방 · {room}</b><br/>보고가 전달되면 글 위아래에 보고자 이름이 들어가요. 전달 결과는 저장 후 안내해요.</>:<><b>우리 부서 보고방은 아직 연결 전이에요.</b><br/>기록은 앱에 저장돼요.</>}</span>
  </div>
  <AppToast message={error||notice} error={!!error} onDismiss={dismissNotice}/>{!f.editId?<button type="button" className="rp-draft-save" onClick={saveDraft}>💾 임시 저장 <span>· 보고방에 올리지 않고 이 기기에 저장{f.draftId?' (덮어쓰기)':''}</span></button>:null}
  <div className="act-submit-row"><button className="act-btn-primary" type="submit">{photoBusy?'사진 준비 중…':busy?'저장하는 중…':f.editId?'고친 내용 저장 · 재보고':inline?'등록':'보고 기록 남기기'}</button><button type="button" className="act-btn-ghost" onClick={coach}>{inline?'AI코칭 바로가기 →':'AI 코칭'}</button></div>
 </fieldset></form>;
 return inline?<section className="panel legacy-activity-editor" aria-labelledby={titleId}>
  <div className="section-heading"><h2 id={titleId}>{title}</h2><button type="button" className="secondary" aria-label="활동 등록 닫기" disabled={busy||photoBusy} onClick={()=>onClose(f)}>접기</button></div>
  {form}
 </section>:<Modal title={title} variant="activity" onClose={()=>onClose(f)} busy={busy||photoBusy}>{form}</Modal>;
}
