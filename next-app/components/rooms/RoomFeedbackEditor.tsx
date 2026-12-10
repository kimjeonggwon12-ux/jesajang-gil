"use client";
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {useRoomQuery,useRoomSession} from './RoomArea';
import {AppToast,ErrorNote,Loading} from '../Ui';
import styles from './RoomFeedbackEditor.module.css';
type Entry={id?:number;text:string;at:string;basis?:string;cat?:string;cats?:string[]};
type Data={cats:string[];items:Entry[];moving:Entry[];concept:Entry[];master:Entry|null;feedback:Entry|null};
const icons:Record<string,string>={'가족':'👨‍👩‍👧','직장·학업':'💼','관심사·취미':'🎯','고민·필요':'💭','신앙 배경':'⛪','성격·성향':'🙂','수업 반응':'📖','일정·연락':'📅','기타':'📝'};
const examples:Record<string,string>={
 '가족':'예) 남편·고1 아들, 시어머니 모시고 삶',
 '직장·학업':'예) 병원 간호사, 3교대',
 '관심사·취미':'예) 등산, 요즘 캠핑에 관심',
 '고민·필요':'예) 아들 진로 고민이 큼',
 '신앙 배경':'예) 어릴 때 교회 다님, 지금은 무교',
 '성격·성향':'예) 꼼꼼하고 질문이 많음',
 '일정·연락':'예) 화·목 저녁만 가능, 카톡 선호',
};
const categories=(row:Entry)=>row.cats||String(row.cat||'기타').split(',').map(c=>c.trim());
import FeedbackText from '../presentation/ClassicFeedbackText';
export default function RoomFeedbackEditor({targetId,kind,onValidation,onChanged}:{targetId:string;kind:'info'|'moving'|'concept';onValidation?:(message:string)=>void;onChanged?:()=>void}){
 const {request}=useRoomSession(),result=useRoomQuery<Data>('getTargetInfo',{targetId});
 const fieldId=useId();
 const [text,setText]=useState(''),[selected,setSelected]=useState(['가족']),[filter,setFilter]=useState(''),[role,setRole]=useState(''),[roleDetail,setRoleDetail]=useState(''),[skill,setSkill]=useState(''),[part,setPart]=useState(''),[ask,setAsk]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [savedRows,setSavedRows]=useState<Entry[]|null>(null);
 const alive=useRef(true),locked=useRef(false),editor=useRef<HTMLTextAreaElement>(null);
 const transientReadError=!!result.error&&(result.errorStatus===0||(result.errorStatus??0)>=500);
 const rejectedRead=!!result.error&&!transientReadError;
 const dismiss=useCallback(()=>{setError('');setNotice('');},[]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(rejectedRead)setSavedRows(null);},[rejectedRead]);
 function reload(){
  if(rejectedRead)setSavedRows(null);
  result.reload();
 }
 async function run(action:string,body:Record<string,unknown>={}){
  if(locked.current)return;locked.current=true;setBusy(true);setError('');setNotice('');
  try{
   const saved=await request<Entry>(action,{targetId,...body});
   if(alive.current){
    if(action==='addTargetInfo'){setText('');setNotice('기록했어요');}
    if(action==='addTargetInfo'||action==='deleteTargetInfo')onChanged?.();
    if(kind!=='info')setSavedRows(previous=>[saved,...(result.data?.[kind]??previous??[])]);
    result.reload();
   }
  }
  catch(e){if(alive.current)setError((e as Error).message);}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 }
 const data=result.data,rows=kind==='info'?data?.items:data?.[kind]??(result.loading||transientReadError?savedRows:undefined);
 const cats=data?.cats||[],count=(cat:string)=>data?.items.filter(x=>categories(x).includes(cat)).length||0;
 const feedback=(row:Entry,label:string,open=false,index=0)=><details className="er-o-card" key={row.id??`${row.at}:${index}`} open={open||undefined}><summary>{label?`${label} · `:null}{row.at.slice(5,16).replace('-','/')}{row.basis?<i>{label?' · ':' '}{row.basis}</i>:null}</summary><FeedbackText text={row.text}/></details>;
 const readWarning=kind!=='info'&&transientReadError&&savedRows?'결과는 저장했지만 목록을 다시 불러오지 못했어요. '+result.error:result.error;
 return <section className={kind==='info'?'classic-room-records':styles.contents}><ErrorNote message={readWarning} retry={reload}/><AppToast message={error||notice} error={!!error} onDismiss={dismiss}/>{result.loading&&!savedRows?<Loading/>:null}
 {kind==='info'?<>
  <div className="er-o-h">피드백 기록 <span>{data?.items.length||0}건 · 많이 기록할수록 AI가 이 사람을 더 잘 알아요</span></div>
  <form className="ei-new" onSubmit={e=>{e.preventDefault();const content=text.trim();if(!content){setNotice('');setError('내용을 적어 주세요.');return;}void run('addTargetInfo',{text:content,cats:selected});}}>
   <div className="ei-cats-h">분류 <span>· 여러 개 함께 골라도 돼요</span></div>
   <div className="ei-cats">{cats.map(cat=><button type="button" key={cat} disabled={busy} aria-pressed={selected.includes(cat)} className={'ei-cat'+(selected.includes(cat)?' on':'')} onClick={()=>{setSelected(old=>old.includes(cat)?old.length>1?old.filter(c=>c!==cat):old:[...old,cat]);editor.current?.focus();}}>{icons[cat]||'📝'} {cat}</button>)}</div>
   <textarea ref={editor} aria-label="피드백 기록" className="ei-text" disabled={busy} maxLength={2000} rows={3} placeholder={examples[selected.at(-1)||'']||'새로 알게 된 것을 적어 주세요'} value={text} onChange={e=>setText(e.target.value)}/>
   <button className="er-o-main" disabled={busy}>{busy?'저장 중…':'＋ '+selected.join('·')+' 피드백 기록하기'}</button>
  </form>
  <button className="ei-ai" disabled={busy||!data?.items.length} onClick={()=>void run('targetInfoFeedback')}>{busy?'모은 정보 읽는 중…':`🤖 모은 정보 ${data?.items.length||0}건으로 AI 피드백 ${data?.feedback?'다시 ':''}받기`}</button>
  {data?.feedback?feedback(data.feedback,'🤖 AI 피드백',true):null}
  {data?.items.length?<div className="ei-filter"><button className={!filter?'on':''} onClick={()=>setFilter('')}>전체 {data.items.length}</button>{cats.filter(count).map(cat=><button key={cat} className={filter===cat?'on':''} onClick={()=>setFilter(cat)}>{icons[cat]} {cat} {count(cat)}</button>)}</div>:null}
  {data&&!data.items.length?<p className="er-o-note">아직 적은 정보가 없어요. 대화하며 알게 된 가족·직장·관심사·고민 등을 한 줄씩 남겨 보세요. 개수 제한은 없어요.</p>:null}
  <div className="ei-list">{rows?.filter(row=>!filter||categories(row).includes(filter)).map((row,index)=><article className="ei-item" key={row.id??index}><span className="ei-ic">{icons[categories(row)[0]]||'📝'}</span><div className="ei-body"><div className="ei-meta">{categories(row).map(cat=><b className="ei-tag" key={cat}>{cat}</b>)} · {row.at.slice(5,10).replace('-','/')}</div><div className="ei-tx">{row.text}</div></div>{row.id?<button className="ei-x" aria-label="지우기" disabled={busy} onClick={()=>{if(window.confirm('이 정보를 지울까요?'))void run('deleteTargetInfo',{id:row.id});}}>✕</button>:null}</article>)}</div>
 </>:<>
  {kind==='concept'?<form className={styles.concept} noValidate onSubmit={e=>{
   e.preventDefault();
   const notify=onValidation??setError;
   if(!role){notify('컨셉이 필요한 분의 역할(인도자·교사·섬김이·협력자)을 먼저 골라 주세요.');return;}
   if(role==='협력자'&&!roleDetail.trim()){notify('협력자의 구체적인 역할을 적어 주세요.');return;}
   if(!part.trim()){notify('전도 멤버 안에서의 역할을 적어 주세요.');return;}
   void run('targetConceptFeedback',{role,roleDetail:role==='협력자'?roleDetail:'',skill,part,ask});
  }}>
   <div className="er-o-note" style={{marginTop:0}}>컨셉이 필요한 분의 <b>역할·기능·전도 멤버 안에서의 역할</b>을 적으면, 이 섭외자에 대해 지금까지 쌓인 모든 기록(피드백 기록·활동·수업 반응·HEARTS·교관 답)과 합쳐 <b>섭외자에게 딱 맞는 맞춤 컨셉</b>을 짜 드려요.</div>
   <div className={styles.fields}>
    <span className={styles.roleLabel} id={fieldId+'-role'}>컨셉이 필요한 분의 역할</span>
    <div className={'gl-chips '+styles.roles} role="group" aria-labelledby={fieldId+'-role'}>{['인도자','교사','섬김이','협력자'].map(v=><button type="button" className={role===v?'on':''} key={v} disabled={busy} aria-pressed={role===v} onClick={()=>setRole(current=>current===v?'':v)}>{v}</button>)}</div>
    {role==='협력자'?<><label htmlFor={fieldId+'-detail'}>협력자의 구체적인 역할 <small>필수</small></label><textarea id={fieldId+'-detail'} className="ei-text" required disabled={busy} maxLength={200} rows={2} placeholder="예: 건강 상담해 주는 간호사 언니, 진로 고민 들어 주는 회사 선배, 성경 질문에 답해 주는 신학생" value={roleDetail} onChange={e=>setRoleDetail(e.target.value)}/></>:null}
    <label htmlFor={fieldId+'-skill'}>그분의 기능·특기 <small>직업·전공·재능·경험</small></label><textarea id={fieldId+'-skill'} className="ei-text" disabled={busy} maxLength={300} rows={2} placeholder="예: 간호사 10년, 상담 공부, 피아노 반주" value={skill} onChange={e=>setSkill(e.target.value)}/>
    <label htmlFor={fieldId+'-part'}>전도 멤버 안에서의 역할 <small>섭외자에게 어떤 사람으로 보이는지</small></label><textarea id={fieldId+'-part'} className="ei-text" required disabled={busy} maxLength={300} rows={2} placeholder="예: 인도자의 대학 선배, 고민 들어 주는 언니 역할" value={part} onChange={e=>setPart(e.target.value)}/>
    <label htmlFor={fieldId+'-ask'}>덧붙일 요청 <small>선택</small></label><textarea id={fieldId+'-ask'} className="ei-text" disabled={busy} maxLength={500} rows={2} placeholder="예: 다음 주 카페 만남에서 처음 소개될 예정" value={ask} onChange={e=>setAsk(e.target.value)}/>
   </div>
   <button className="er-o-main" disabled={busy}>{busy?<><span className="loading loading-spinner loading-xs" aria-hidden="true"/> 모든 기록을 모아 맞춤 컨셉 짜는 중… (30초쯤)</>:'🎨 '+(role||'이분')+' 맞춤 컨셉 짜기'}</button>
  </form>:<button type="button" className="er-o-main" disabled={busy} onClick={()=>void run('targetMovingFeedback')}>{busy?<><span className="loading loading-spinner loading-xs" aria-hidden="true"/> 기록 전부 모아 읽는 중… (30초쯤)</>:rows?.length?'🔄 지금까지 쌓인 기록으로 다시 받기':'💝 감동주기 방법 받기'}</button>}
  {kind==='moving'&&data&&!rows?.length?<div className="er-o-note">정보 기록(수업 반응 포함)·활동 기록·HEARTS·교관 답을 전부 모아, 이분이 &quot;나를 알아주는구나&quot; 하고 마음이 열리는 맞춤 방법을 알려 드려요.</div>:null}
  {!!rows?.length?<div className="er-o-h">{kind==='concept'?'받은 컨셉':'받은 감동주기 방법'} <span>{rows.length}회 · 새것부터</span></div>:null}
  {rows?.map((row,index)=>feedback(row,'',index===0,index))}
 </>}
 </section>;
}
