'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import type {Feedback} from '../../lib/coaching';
import styles from './CoachRequests.module.css';

type Section='pending'|'answered';
type Inbox={pending:Feedback[];answered:Feedback[];regions:string[]};

export default function CoachInbox({active,memberId}:{active:boolean;memberId?:string}){
 const {request,session}=useMember();
 const result=useQuery<Inbox>('getCoachFeedbacks',{},active);
 const [section,setSection]=useState<Section>('pending');
 const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState('');
 const alive=useRef(true),lock=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const list=result.data?.[section]||[];
 async function reply(event:FormEvent<HTMLFormElement>,row:Feedback){
  event.preventDefault();
  const value=drafts[row.receiptNo]?.trim();
  if(lock.current)return;
  if(!value){window.alert('답변을 입력해주세요.');return;}
  lock.current=true;setBusy(row.receiptNo);
  try{
   await request('submitCoachReply',{feedbackId:row.receiptNo,reply:value});
   if(alive.current){
    setDrafts(old=>{const next={...old};delete next[row.receiptNo];return next;});
    result.reload();
   }
  }catch(e){
   if(alive.current){
    const message=e instanceof Error?e.message:'답변을 등록하지 못했어요.';
    if(message.startsWith('이미 답변을 등록한 요청'))result.reload();
    window.alert('오류가 발생했습니다: '+message);
   }
  }finally{lock.current=false;if(alive.current)setBusy('');}
 }
 return <section className={styles.inbox} aria-label="교관 모드">
  <p className={styles.identity}>{session.account.name}님 ({memberId||session.account.memberId}) · 교관 모드</p>
  <div className={styles.segments}>
   <button type="button" aria-pressed={section==='pending'} disabled={!!busy} onClick={()=>setSection('pending')}>미답변 {!!result.data?.pending.length&&<span>{result.data.pending.length}</span>}</button>
   <button type="button" aria-pressed={section==='answered'} disabled={!!busy} onClick={()=>setSection('answered')}>답변완료 ({result.data?.answered.length||0})</button>
  </div>
  <ErrorNote message={result.error} retry={result.reload}/>
  {result.loading?<Loading/>:result.data&&<>
   {list.map(row=><article className={'kko-card '+styles.ticket} key={row.receiptNo}>
    <header><strong>{row.name} <small>({row.region} · {row.tier||'-'})</small></strong><time>{row.submittedAt.slice(0,16)}</time></header>
    <p className={styles.question}>{row.situation}</p>
    {section==='answered'?<p className={styles.replyText}>교관 답변: {row.handlerAnswer}</p>:<form onSubmit={event=>void reply(event,row)}>
     <textarea className="kko-input" aria-label={row.name+' 요청에 대한 답변'} placeholder="답변을 입력해주세요." rows={3} value={drafts[row.receiptNo]||''} disabled={!!busy} onChange={e=>setDrafts(old=>({...old,[row.receiptNo]:e.target.value}))}/>
     <button type="submit" className="kko-btn-main" disabled={!!busy}>{busy===row.receiptNo?'등록 중...':'답변 등록'}</button>
    </form>}
   </article>)}
   {!list.length&&<p className={styles.empty}>{section==='pending'?'미답변 요청이 없습니다.':'답변완료 항목이 없습니다.'}</p>}
  </>}
 </section>;
}
