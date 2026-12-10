'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {Fragment,useEffect,useRef,useState,type FormEvent} from 'react';
import {useQuery} from '../../lib/use-query';
import {maskName} from '../../lib/status-extra';
import {imageSource} from '../../lib/activity-photo';
import {activityFeedbackPayload,checkedFeedbackText} from '../../lib/target-insights';
import type {Activity,ActivityCard,ActivityPage,Target} from '../../lib/activities';
import {useMember} from '../MemberArea';
import {ErrorNote,ImageZoom,Loading,Modal} from '../Ui';
export function ActivityDetail({id,targets,targetsReady,onClose,onEdit,onChanged,room}:{id:number;targets:Target[];targetsReady:boolean;onClose:()=>void;onEdit:(row:Activity)=>void;onChanged:()=>void;room:string}){
 const detail=useQuery<{row:Activity}>('getMyActivity',{id}),{request}=useMember(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const row=detail.data?.row,pending=useRef(false);
 async function feedback(){if(pending.current||!row||!targetsReady)return;pending.current=true;setBusy(true);setError('');setNotice('');try{const result=await request<{text:string}>('getActivityFeedback',activityFeedbackPayload(row,targets,maskName(row.targetName)));checkedFeedbackText(result.text);setNotice('단계 향상 피드백을 저장했어요.');detail.reload();onChanged();}catch(error){setError((error as Error).message);}finally{pending.current=false;setBusy(false);}}
 async function post(){if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await request('postActivityReport',{id});setNotice('보고방에 올렸어요.');detail.reload();onChanged();}catch(error){setError((error as Error).message);}finally{pending.current=false;setBusy(false);}}
 const content=<><ErrorNote message={detail.error} retry={detail.reload}/>{detail.loading?<Loading/>:row?<><div className="section-heading"><h3>{maskName(row.targetName)||'이름 없는 활동'} · {row.activities.join(', ')}</h3><button className="secondary" disabled={busy} onClick={()=>onEdit(row)}>기록 고치기</button></div><p>{row.submittedAt} · {row.roles.join(' · ')} · {row.targetStage}</p>{row.editedAt?<p className="muted">수정 {row.editedAt}</p>:null}<dl className="report-content">{[['교육 제목',row.report?.lesson||row.gospelSubject||row.consultTitle],['오늘 한 일',row.todayWork],['반응',[row.reaction,row.reactionNote].filter(Boolean).join(' · ')],['다음 계획',row.nextWork],['요청사항',row.report?.request||row.note]].map(([label,value])=>value?<div key={label}><dt>{label}</dt><dd>{value}</dd></div>:null)}</dl><div className="report-photos">{(row.report?.photos||[]).map((url,i)=><a href={appPath(url)} key={url+i} target="_blank" rel="noreferrer"><img src={appPath(imageSource(url,960))} alt={`보고 사진 ${i+1} · 원본 보기`} loading="lazy" decoding="async" onError={event=>{if(!event.currentTarget.dataset.original){event.currentTarget.dataset.original='true';event.currentTarget.src=url;}}}/></a>)}</div>{row.reportText?<details className="report-preview"><summary>보고 문자 보기</summary><pre>{row.reportText}</pre><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(row.reportText);setNotice('보고 문자를 복사했어요.');}catch{setError('복사하지 못했어요. 글을 선택해 주세요.');}}}>보고 문자 복사</button></details>:null}<button className="secondary" disabled={busy||!targetsReady} onClick={feedback}>{busy?'처리 중…':row.aiFeedback?'단계 향상 피드백 다시 받기':'단계 향상 피드백 받기'}</button>{row.aiFeedback?<details className="report-preview"><summary>저장된 단계 향상 피드백 · {row.aiFeedbackAt}</summary><pre>{row.aiFeedback}</pre></details>:null}<p className="muted">{row.tgPosts.some(p=>p.kind==='post')?'보고방에 올린 기록입니다. 고치면 수정본이 다시 올라갑니다.':'보고방에 전달한 기록이 없습니다.'}</p>{room&&row.reportText&&!row.tgPosts.some(p=>p.kind==='post')?<button className="secondary" disabled={busy} onClick={post}>{busy?'올리는 중…':'보고방에 다시 올리기'}</button>:null}<ErrorNote message={error}/>{notice?<p role="status">{notice}</p>:null}</>:null}</>;
 return <Modal title="활동 기록" onClose={onClose} busy={busy}>{content}</Modal>;
}
function InlineActivityDetail({id,onEdit}:{id:number;onEdit:(row:Activity)=>void}){
 const query=useQuery<{row:Activity}>('getMyActivity',{id});
 const [photo,setPhoto]=useState('');
 const row=query.data?.row;
 return <div className="er-more">
  <ErrorNote message={query.error} retry={query.reload}/>
  {query.loading?<Loading/>:row?<>
   {row.todayWork?<div><b>내용</b>{row.todayWork}</div>:null}
   {row.reaction||row.reactionNote?<div><b>반응</b>{[row.reaction,row.reactionNote].filter(Boolean).join(' — ')}</div>:null}
   {row.nextWork?<div><b>다음 계획</b>{row.nextWork}{row.report?.nextDate?` (${row.report.nextDate.slice(5).replace('-','/')})`:''}</div>:null}
   {row.roles.length?<div><b>역할</b>{row.roles.join('·')}</div>:null}
   {row.report?.photos?.length?<div className="er-ph">{row.report.photos.map((src,index)=><button className="er-zoom" key={src+index} type="button" onClick={()=>setPhoto(src)} aria-label={`보고 사진 ${index+1} 확대`}><img src={appPath(imageSource(src,960))} alt="보고 사진" loading="lazy" decoding="async" onError={event=>{if(!event.currentTarget.dataset.original){event.currentTarget.dataset.original='true';event.currentTarget.src=src;}}}/></button>)}</div>:null}
   {row.reportText?<details className="rp-preview"><summary>▤ 보고 문자 보기</summary><pre>{row.reportText}</pre></details>:null}
   <button className="er-edit" type="button" onClick={()=>onEdit(row)}>✏️ 이 기록 고치기</button>
  </>:null}
  {photo?<ImageZoom src={photo} onClose={()=>setPhoto('')}/>:null}
 </div>;
}
export default function ActivityList({targetName,version,onOpen,inlineDetails}:{inlineDetails?:{onEdit:(row:Activity)=>void;expanded:number[];onToggle:(id:number)=>void};targetName?:string;version:number;onOpen:(id:number)=>void}){
 const [input,setInput]=useState(''),[query,setQuery]=useState(''),[limit,setLimit]=useState(20),[feedbackOnly,setFeedbackOnly]=useState(false),[pagination,setPagination]=useState<{page:number;through?:number}>({page:1});
 const page=useQuery<ActivityPage<ActivityCard>>('getMyActivityPage',{...pagination,limit,query,...(targetName!==undefined?{targetName}:{}),withSequence:true,cards:true,...(inlineDetails?{reportStatus:true}:{}),feedbackOnly,_revision:version});
 const [composing,setComposing]=useState(false);
 const inline=!!inlineDetails;
 useEffect(()=>{
  if(!inline||composing||input.trim()===query)return;
  const timer=setTimeout(()=>{setQuery(input.trim());setPagination({page:1});},300);
  return ()=>clearTimeout(timer);
 },[inline,composing,input,query]);
 function search(event:FormEvent){event.preventDefault();setQuery(input.trim());setPagination({page:1});}
 const pager=page.data?<nav className="pager" aria-label="활동 기록 페이지"><span>전체 {page.data.total.toLocaleString()}건 · {page.data.page}/{page.data.pages}쪽</span><div><button className="secondary" disabled={page.loading||page.data.page<=1} onClick={()=>setPagination({page:page.data!.page-1,through:page.data!.through})}>이전</button><button className="secondary" disabled={page.loading||page.data.page>=page.data.pages} onClick={()=>setPagination({page:page.data!.page+1,through:page.data!.through})}>다음</button></div></nav>:null;
 const historyControls=<div className="classic-inline-history-controls">
  <input className="act-input activity-list-query" aria-label="활동 기록 검색" placeholder="이름·날짜·활동·보고 내용 검색" maxLength={120} value={input} onChange={event=>setInput(event.target.value)} onCompositionStart={()=>setComposing(true)} onCompositionEnd={event=>{setInput(event.currentTarget.value);setComposing(false);}}/>
  <nav aria-label="활동 기록 페이지">
   <button className="secondary" type="button" disabled={page.loading||!page.data||page.data.page<=1} onClick={()=>setPagination({page:page.data!.page-1,through:page.data!.through})}>이전</button>
   <span>{page.loading?'불러오는 중…':page.data?`검색 ${page.data.total}건 · ${page.data.page} / ${page.data.pages}쪽`:''}</span>
   <button className="secondary" type="button" disabled={page.loading||!page.data||page.data.page>=page.data.pages} onClick={()=>setPagination({page:page.data!.page+1,through:page.data!.through})}>다음</button>
  </nav>
 </div>;
 return <section className={inlineDetails?'classic-activity-history':'panel'}><h2 className={inlineDetails?'sr-only':undefined}>{targetName?`${maskName(targetName)}님의 활동 기록`:'활동 기록 목록'}</h2>{inline?historyControls:<details className="classic-history-search"><summary>기록 검색·필터</summary><form className="filter-grid" onSubmit={search}><label>활동 기록 검색<input value={input} maxLength={120} onChange={e=>setInput(e.target.value)} placeholder="이름·활동·본문"/></label><div><button className="primary">검색</button></div><label>표시 개수<select value={limit} onChange={e=>{setLimit(Number(e.target.value));setPagination({page:1});}}><option value="20">20건</option><option value="50">50건</option></select></label><label className="check-label"><input type="checkbox" checked={feedbackOnly} onChange={e=>{setFeedbackOnly(e.target.checked);setPagination({page:1});}}/>피드백 있는 기록만</label></form></details>}<ErrorNote message={page.error} retry={page.reload}/>{page.loading?<Loading/>:<>{!inline?pager:null}{inlineDetails?<div className="er-table"><div className="er-tr er-th"><span>회차</span><span>날짜</span><span>활동</span><span>제목 · 내용</span><span>보고</span></div>{page.data?.rows.map(row=><Fragment key={row.id}><button type="button" className={'er-tr'+(inlineDetails.expanded.includes(row.id)?' open':'')} aria-expanded={inlineDetails.expanded.includes(row.id)} onClick={()=>inlineDetails.onToggle(row.id)}><span className="er-no">{row.sequence}</span><span>{row.submittedAt.slice(5,10).replace('-','/')}</span><span>{row.activities.map(item=><em key={item}>{item}</em>)}</span><span className="er-tt">{row.reportTitle?<b>{row.reportTitle}</b>:null}{row.reportExcerpt??row.preview}{row.photoCount?<i> 📷{row.photoCount}</i>:null}</span><i className={'er-tg'+(row.reported?' ok':'')}>{row.reported?'보고':'미보고'}</i></button>{inlineDetails.expanded.includes(row.id)?<InlineActivityDetail id={row.id} onEdit={inlineDetails.onEdit}/>:null}</Fragment>)}</div>:<div className="activity-cards">{page.data?.rows.map(row=><button className="activity-card" onClick={()=>onOpen(row.id)} key={row.id}><span>{row.submittedAt||'날짜 미등록'} · {row.roles.join(' · ')}</span><strong>{maskName(row.targetName)||'이름 없는 활동'} · {row.activities.join(', ')}</strong><span>{row.preview||'기록 보기'}</span><small>{row.sequence?`누적 ${row.sequence}회 · `:''}{row.targetStage}{row.hasAiFeedback?' · 피드백 있음':''}</small></button>)}</div>}{page.data&&!page.data.rows.length?<p className="empty">조건에 맞는 기록이 없어요.</p>:null}{!inlineDetails?pager:null}</>}</section>;
}
