'use client';
import dynamic from 'next/dynamic';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {takeEntry} from '../../lib/entry-handoff';
import {useMember} from '../MemberArea';
import {Loading} from '../Ui';
import {useQuery} from '../../lib/use-query';
import type {Target} from '../../lib/activities';
import {maskName} from '../../lib/status-extra';
import {fromDossier,initialStudent,studentRequest,resultText,type Dossier,type StudentForm} from '../../lib/coaching';
import {getSagunjaOptions,getMbtiOptions,DISC_OPTIONS,ENNEAGRAM_OPTIONS,TARGET_OPTIONS,STAGE_OPTIONS,COURSE_TYPE_OPTIONS,STATUS_OPTIONS,extractHeartsTypes} from '../../lib/coaching-prompts.mjs';
import ResultPanel,{type CoachingResult} from './ResultPanel';
const ReturnRoom=dynamic(()=>import('../rooms/RoomArea').then(module=>module.OpeningRoomDialog),{loading:()=> <Loading/>});
export default function StudentCoaching({onEscalated}:{onEscalated:()=>void}){
 const {request,query,session}=useMember(),targets=useQuery<{rows:Target[]}>('getMyTargets'),[form,setForm]=useState(initialStudent),[targetId,setTargetId]=useState(''),[person,setPerson]=useState<Dossier|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<CoachingResult|null>(null),alive=useRef(true),lock=useRef(false),formRef=useRef(form),incoming=useRef(false),autoRun=useRef(true),initialTarget=useRef(''),roomEntry=useRef(false),[mbtiNote,setMbtiNote]=useState(''),[roomOpen,setRoomOpen]=useState(false),[generationError,setGenerationError]=useState<{mode:'script'|'analyze';message:string}|null>(null);
 const targetsRef=useRef(targets.data?.rows);targetsRef.current=targets.data?.rows;
 const rosterNotice=targets.data?.rows.length?'이름을 고르면 지금까지 기록을 모두 모아 HEARTS를 돌려요':
  targets.loading?'내 섭외자 불러오는 중…':targets.error?'명단을 불러오지 못했어요.':'아직 등록된 섭외자가 없어요 (활동 기록을 남기면 생겨요)';
 formRef.current=form;
 function changeTarget(value:string){
  setTargetId(value);
  if(!value)setForm(current=>({...current,linkedTypes:[],situationText:''}));
 }
 useEffect(()=>{alive.current=true;const draft=takeEntry('coaching',session.token);if(draft)incoming.current=true;if(draft)setForm(f=>({...f,stage:STAGE_OPTIONS.includes(draft.stage)?draft.stage:f.stage,targetGroup:TARGET_OPTIONS.includes(draft.targetGroup)?draft.targetGroup:f.targetGroup,situationText:draft.situationText}));const params=new URLSearchParams(location.search),id=params.get('target')||'';roomEntry.current=params.get('from')==='room';initialTarget.current=id;autoRun.current=!id;setTargetId(id);return()=>{alive.current=false;};},[]);
 async function generate(snapshot:StudentForm,dossier:Dossier|null){
  if(lock.current)return;
  if(!snapshot.situationText.trim()){
   window.alert('멘티의 상황을 입력해주세요.');return;
  }
  if(!snapshot.targetGroup){
   window.alert('대상을 선택해주세요.');return;
  }
  if(snapshot.subMode==='script'&&!snapshot.stage){
   window.alert('진행 단계를 선택해주세요.');return;
  }
  lock.current=true;setBusy(true);setError('');setGenerationError(null);setResult(null);
  try{
   const response=await request<{coachText:string;receiptNo:string}>('aiCoach',studentRequest(snapshot,dossier));
   const text=resultText(response.coachText);
   if(alive.current){
    setResult({text,situation:snapshot.situationText,receiptNo:response.receiptNo,
     ...(snapshot.subMode==='analyze'?{slideContext:{targetGroup:snapshot.targetGroup,stage:snapshot.stage}}:{})});
    if(snapshot.subMode==='analyze'){
     const types=extractHeartsTypes(text);
     if(types.length)setForm(f=>({...f,linkedTypes:types}));
    }
   }
  }catch(failure){
   if(alive.current)setGenerationError({mode:snapshot.subMode,
    message:'오류가 발생했습니다: '+(failure instanceof Error?failure.message:'상담을 만들지 못했어요.')});
  }finally{
   lock.current=false;
   if(alive.current)setBusy(false);
  }
 }
 useEffect(()=>{let active=true;setPerson(null);setResult(null);setGenerationError(null);setError('');if(!targetId){setLoading(false);return()=>{active=false;};}setLoading(true);query<Dossier>('heartsDossier',{targetId}).then(d=>{if(!active)return;const next=fromDossier(formRef.current,d);if(incoming.current&&formRef.current.situationText.trim())next.situationText=formRef.current.situationText;incoming.current=false;const mine=targetsRef.current?.find(t=>t.targetId===targetId),profile=mine?.reportProfile||{},t=d.target;
 if(roomEntry.current&&initialTarget.current===targetId){
   const goal=t.goalCohort?`${Number(t.goalCohort.slice(5))}월 개강`:'';
   next.situationText=`대상자: ${maskName(t.name)} / 단계: ${t.stage||'섭외'} / 목표: ${goal} 센터 인도`;
 }
 const basic=[t.gender||mine?.gender,t.ageGroup||mine?.ageGroup,profile.age&&profile.age+'세',profile.faith&&'신앙 '+profile.faith,profile.recruitType&&'섭외 '+profile.recruitType,('job' in profile&&typeof profile.job==='string'?profile.job:''),profile.center&&'센터 '+profile.center,profile.course&&'과정 '+profile.course].filter(Boolean).join(' · ');
 if(basic&&!next.situationText.includes('기본 정보:'))next.situationText=next.situationText.includes('\n')?next.situationText.replace('\n','\n기본 정보: '+basic+'\n'):next.situationText+'\n기본 정보: '+basic;
 const mbti=(JSON.stringify(profile)+' '+d.context).match(/\b([EI][NS][TF][JP])\b/);setMbtiNote('');if(mbti){const option=getMbtiOptions(next.targetGroup).find((value:string)=>value.startsWith(mbti[1]));if(option){next.selMbti=option;setMbtiNote('기록에 적힌 MBTI('+mbti[1]+')를 넣었어요.');}}
 const runNow=autoRun.current;autoRun.current=true;initialTarget.current='';setPerson(d);setForm(next);setLoading(false);if(runNow&&next.targetGroup&&next.stage)void generate(next,d);}).catch(e=>{if(active){setError(e.message);setLoading(false);}});return()=>{active=false;};},[targetId,query]);
 async function guessMbti(){if(!person||busy||loading)return;setLoading(true);setMbtiNote('');try{const prompt='아래는 한 사람(섭외자)에 대해 교사가 남긴 누적 기록입니다. 말투·행동·관심사·반응을 근거로 가장 가까운 MBTI 하나를 추정하세요.\n반드시 첫 줄은 "MBTI: XXXX"(네 글자), 둘째 줄은 "근거: " 뒤에 한두 문장. 기록이 부족해도 가장 가까운 것 하나를 고르세요.\n\n'+person.context+'\n\n상황: '+form.situationText;const result=await request<{candidates?:{content?:{parts?:{text?:string}[]}}[]}>('generateContent',{model:'gemini-3-flash-preview',payload:{contents:[{role:'user',parts:[{text:prompt}]}],systemInstruction:{parts:[{text:'당신은 성격 유형을 조심스럽게 추정하는 상담가입니다. 단정하지 말고 추정임을 전제로 답합니다.'}]}}});const text=(result.candidates?.[0]?.content?.parts||[]).map(part=>part.text||'').join(''),match=text.toUpperCase().match(/\b([EI][NS][TF][JP])\b/);if(!match)throw Error('MBTI를 고르지 못했어요. 다시 눌러 주세요.');const option=getMbtiOptions(form.targetGroup).find((value:string)=>value.startsWith(match[1]));if(option)setForm(f=>({...f,selMbti:option}));const reason=(text.match(/근거\s*[:：]\s*(.+)/)||[])[1]||'';setMbtiNote('AI 추정: '+match[1]+(reason?' — '+reason.trim().slice(0,140):'')+' (추정이라 틀릴 수 있어요. 다르면 직접 바꿔 주세요)');}catch(e){setMbtiNote('⚠️ '+(e as Error).message);}finally{setLoading(false);}}
 function field(key:keyof StudentForm,label:string,options:string[]){const value=String(form[key]);const icons:Record<string,ReactNode>={targetGroup:'👤',stage:'📈',courseType:'🌱',studentStatus:'🚦',selMbti:'🧠',selEnneagram:'🔆',selDisc:<svg className="lucide-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 21v-6"/><path d="M12 21V3"/><path d="M19 21V9"/></svg>,selSagunja:'🎋'};return <span className="classic-coach-field"><span aria-hidden="true">{icons[key]}</span><select className={'classic-coach-select'+(value?' has-value':'')} aria-label={label} value={value} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}><option value="">{label}</option>{value&&!options.includes(value)?<option>{value}</option>:null}{options.map(o=><option key={o}>{o}</option>)}</select><i aria-hidden="true">⌄</i></span>;}
 return <><div className="classic-student-coach"><p className="classic-coach-identity">{session.account.name}님 ({session.account.memberId}) · 내 수강생/멘티 코칭</p><div className="classic-coach-mode"><button type="button" aria-pressed={form.subMode==='analyze'} onClick={()=>{setForm(f=>({...f,subMode:'analyze'}));setResult(null);setGenerationError(null);}}>🔍 심리 상담</button><button type="button" aria-pressed={form.subMode==='script'} onClick={()=>{setForm(f=>({...f,subMode:'script'}));setResult(null);setGenerationError(null);}}>✎ 단계 향상</button></div>
 <fieldset className="kko-card classic-dossier-picker" disabled={busy||loading}>
  <h3 className="classic-dossier-heading">👥 섭외자·수강생 불러오기{targetId?<span>{person?<button type="button" onClick={()=>setRoomOpen(true)}>‹ 피드백방으로</button>:null}<button type="button" onClick={()=>changeTarget('')}>✕ 해제</button></span>:null}</h3>
  <select aria-label="섭외자·수강생 불러오기" value={targetId} onChange={event=>changeTarget(event.target.value)}>
   <option value="">{rosterNotice}</option>
   {targetId&&!(targets.data?.rows||[]).some(t=>t.targetId===targetId)?<option value={targetId}>선택한 대상</option>:null}
   {(targets.data?.rows||[]).map(t=><option key={t.targetId} value={t.targetId}>{t.targetName} · {t.stage||'섭외'}</option>)}
  </select>
  {targets.error?<button type="button" onClick={targets.reload}>명단 다시 불러오기</button>:null}
  {loading&&!person?<p className="classic-dossier-state" role="status">지금까지의 기록을 모으는 중…</p>:person?<div className="classic-dossier-context"><b>📚 {person.target.name} · {person.target.stage||'섭외'} — 누적 기록 전부 연동</b><div>{person.basis}</div><p>아래 상황에 오늘 있었던 일을 더 적으면 누적 기록과 함께 반영돼요. 이 상담도 이 사람 기록에 쌓여요.</p><details><summary>HEARTS에 같이 보내는 기록 보기</summary><pre>{person.context}</pre></details></div>:error?<p className="classic-dossier-state" data-error="true" role="alert">⚠️ {error}</p>:null}
 </fieldset>
 <form onSubmit={e=>{e.preventDefault();void generate(form,person);}}><fieldset disabled={busy||loading} className="classic-coach-stack">
  <section className="kko-card kko-card-in"><h3>⚙️ 멘티 기본 설정</h3><div className="classic-coach-grid">{field('targetGroup','대상 선택',TARGET_OPTIONS)}{field('stage','진행 단계',STAGE_OPTIONS)}{form.stage==='수강생'?<>{field('courseType','수강 단계',COURSE_TYPE_OPTIONS)}{field('studentStatus','수강 상태(신호등)',STATUS_OPTIONS)}</>:null}</div></section>
  <section className="kko-card kko-card-in"><h3>🧩 멘티 유형</h3><div className="classic-linked-types">🌿 {form.linkedTypes.length?form.linkedTypes.map((t,i)=><button type="button" className="secondary" key={t} onClick={()=>setForm(f=>({...f,linkedTypes:f.linkedTypes.filter((_,n)=>n!==i)}))}>{t} ×</button>):'심리 상담 결과가 자동으로 연동됩니다'}</div><div className="classic-coach-grid">{field('selMbti','MBTI',getMbtiOptions(form.targetGroup))}{field('selEnneagram','에니어그램',ENNEAGRAM_OPTIONS)}{field('selDisc','DISC',DISC_OPTIONS)}{field('selSagunja','사군자',getSagunjaOptions(form.targetGroup))}</div>{person?<button className="classic-mbti-guess" type="button" disabled={busy||loading} onClick={()=>void guessMbti()}>🤖 기록으로 MBTI 추정해서 넣기</button>:null}{mbtiNote?<p className="classic-mbti-note">{mbtiNote}</p>:null}</section>
  <section className="kko-card kko-card-in"><h3 className="classic-coach-situation-heading"><span><svg className="lucide-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/></svg></span>현재 상황 및 고민</h3><textarea className="kko-input" aria-label="현재 상황 및 고민" rows={5} value={form.situationText} onChange={e=>setForm(f=>({...f,situationText:e.target.value}))} placeholder={form.subMode==='analyze'?'멘티의 발언/고민을 있는 그대로 적어주세요.':'멘티의 현재 상황과 고민을 입력해주세요.'}/></section>
  <div className="classic-coach-launch"><button type="submit" className="classic-coach-generate" aria-label={form.subMode==='analyze'?'심리 상담 받기':'단계 향상 코칭 받기'} disabled={!!targetId&&!person}>{busy?'…':<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">{form.subMode==='analyze'?<><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></>:<path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>}</svg>}</button><span>{busy?(form.subMode==='analyze'?'심층 분석 진행 중...':'맞춤 대본 작성 중...'):form.subMode==='analyze'?'ANALYZE':'GENERATE'}</span></div>{busy?<p className="classic-coach-busy-hint" role="status">AI가 몰리면 최대 몇 초 정도 자동으로 다시 시도해요. 잠시만 기다려주세요...</p>:null}
 </fieldset></form></div>
 {generationError?<section className="classic-coach-result" aria-label="상담 결과" role="alert">
  <div className="kko-card kko-card-in classic-coach-result-card">
   <h3 className="classic-coach-result-title">{generationError.mode==='analyze'?'✦ 심리 분석 리포트':'✎ 단계별 맞춤 대본'}</h3>
   <div className="classic-coach-result-body">{generationError.message}</div>
  </div>
 </section>:null}{roomOpen&&targetId?<ReturnRoom targetId={targetId} initialTab="hearts" onClose={()=>setRoomOpen(false)}/>:null}{result?<ResultPanel key={result.receiptNo} result={result} followUp onEscalated={onEscalated}/>:null}</>;
}
