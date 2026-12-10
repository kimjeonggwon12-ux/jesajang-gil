'use client';
import {useEffect,useId,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {rememberEntry} from '../../lib/entry-handoff';
import {useQuery} from '../../lib/use-query';
import {deliverCoachSummary,type CoachChoice} from '../../lib/coach-conversation';
import {loadSession} from '../../lib/session';
import {useDialogHistory} from '../../lib/use-dialog-history';
import {useMember} from '../MemberArea';
import styles from './CoachConversation.module.css';

export default function CoachConversation({text,onClose}:{text:string;onClose:()=>void}){
 const router=useRouter(),{session,request}=useMember(),opening=useRef(false);
 const dialog=useRef<HTMLDialogElement>(null),titleId=useId();
 const result=useQuery<{rows:CoachChoice[]}>('getCoachList',{});
 useDialogHistory(onClose);
 useEffect(()=>{
  const element=dialog.current;
  element?.showModal();
  return ()=>element?.close();
 },[]);
 function open(coach:CoachChoice){
  if(opening.current)return;
  opening.current=true;
  const delivery=deliverCoachSummary(session.account.memberId,coach.coachId,text,async()=>{
   if(loadSession()?.token!==session.token)throw Error('로그인 정보를 다시 확인해 주세요.');
   await request('sendMessage',{toId:coach.coachId,message:text});
  });
  rememberEntry({chat:{id:coach.coachId,name:coach.name,delivery}},session.token);
  router.push('/connect');
 }
 return <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onCancel={event=>{
  event.preventDefault();
  event.stopPropagation();
  onClose();
 }} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
  <div className={styles.panel}>
   <h2 id={titleId} className={styles.title}>🧑‍🏫 교관님께 피드백 요청</h2>
   <p className={styles.description}>교관을 선택하면 채팅방이 열리고, 아래 정보가 자동 전달돼요.</p>
   <div className={styles.summary}>{text}</div>
   <div className={styles.list}>
    {result.error?<div role="alert" className={styles.error}>{result.error} <button type="button" className={styles.retry} onClick={result.reload}>다시 불러오기</button></div>:null}
    {result.loading?<div role="status" aria-label="교관을 확인하고 있어요." className={styles.message}><span className={styles.spinner} aria-hidden="true"/></div>:null}
    {result.data?.rows.map(coach=><button type="button" className={styles.choice} key={coach.coachId} onClick={()=>open(coach)}>
     <span className={styles.badge}>{coach.dept}{coach.region?` ${coach.region}`:''}</span><span className={styles.name}>{coach.name}</span>
    </button>)}
    {result.data&&!result.data.rows.length?<div className={styles.message}>등록된 교관이 없습니다.</div>:null}
   </div>
   <div className={styles.actions}><button type="button" className={styles.close} onClick={onClose}>닫기</button></div>
  </div>
 </dialog>;
}
