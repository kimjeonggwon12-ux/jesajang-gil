'use client';
import {useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import type {CoachInfo,Feedback} from '../../lib/coaching';
import {useNoticeOpened} from '../home/NoticeProvider';
import styles from './CoachRequests.module.css';
export function FeedbackPager({page,total,onPage}:{page:number;total:number;onPage:(page:number)=>void}){const pages=Math.max(1,Math.ceil(total/20));return <nav className="pager" aria-label="상담 페이지"><span>전체 {total.toLocaleString()}건 · {page}/{pages}쪽</span><div><button className="secondary" disabled={page<=1} onClick={()=>onPage(1)}>처음</button><button className="secondary" disabled={page<=1} onClick={()=>onPage(page-1)}>이전</button><button className="secondary" disabled={page>=pages} onClick={()=>onPage(page+1)}>다음</button><button className="secondary" disabled={page>=pages} onClick={()=>onPage(pages)}>마지막</button></div></nav>;}
function chatTime(value:string){
 const match=/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(value||'');
 return match?`${match[2]}-${match[3]} ${match[4]}:${match[5]}`:value?.slice(0,16);
}
export default function CoachRequests({coach,revision,active=true}:{coach:(CoachInfo & {memberId?:string})|null;revision:number;active?:boolean}){
 const {request,session}=useMember();
 const result=useQuery<{rows:Feedback[]}>('getMyCoachRequests',{},active);
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alive=useRef(true),lock=useRef(false),seen=useRef(revision),log=useRef<HTMLDivElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(seen.current!==revision){seen.current=revision;result.reload();}},[revision,result.reload]);
 useNoticeOpened('coach',active&&!!result.data&&!result.error);
 const rows=result.data?.rows||[];
 useEffect(()=>{
  if(active&&log.current)log.current.scrollTop=log.current.scrollHeight;
 },[active,result.data]);
 async function send(){
  const content=text.trim();
  if(lock.current)return;
  if(!content){window.alert('내용을 입력해주세요.');return;}
  lock.current=true;setBusy(true);setError('');
  try{
   await request('requestCoach',{content});
   if(alive.current){setText('');result.reload();}
  }catch(e){if(alive.current)setError(e instanceof Error?`오류가 발생했습니다: ${e.message}`:'요청을 보내지 못했어요.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <section className={styles.requests} aria-labelledby="coach-request-log-heading">
  <h2 id="coach-request-log-heading" className="sr-only">내 요청과 답변</h2>
  <p className={styles.hint}>{session.account.name}님 ({coach?.memberId||session.account.memberId})</p>
  <p className={styles.hint}>등록 시 {coach?.region?<strong>{coach.region} 담당 교관</strong>:'내 지역 교관'}에게 전달됩니다.</p>
  <ErrorNote message={result.error} retry={result.reload}/>
  <div ref={log} className={styles.log} role="log" aria-label="교관에게 보낸 요청과 답변">
   {result.loading?<Loading/>:!rows.length&&!result.error?<p className={styles.empty}>아직 등록한 요청이 없습니다.<br/>아래에 메시지를 보내 교관님께 요청해보세요.</p>:null}
   {rows.map(row=><article key={row.receiptNo}>
    <div className={styles.request}>
     <div className={styles.mine}>{row.situation}</div>
     {row.submittedAt?<time className={styles.time} dateTime={row.submittedAt}>{chatTime(row.submittedAt)}</time>:null}
    </div>
    <div className={styles.reply}>
     <span aria-hidden="true" className={styles.avatar}>🧑‍🏫</span>
     <div>
      <div className={styles.answer}>{row.handlerAnswer||'답변 대기 중...'}</div>
      {row.handlerAnswer&&row.answeredAt?<time className={styles.time} dateTime={row.answeredAt}>{chatTime(row.answeredAt)}</time>:null}
     </div>
    </div>
   </article>)}
  </div>
  <ErrorNote message={error}/>
  <form className={styles.compose} onSubmit={event=>{event.preventDefault();void send();}}>
   <textarea aria-label="교관님께 전달할 내용" placeholder="교관님께 전달할 내용을 입력하세요" rows={1} value={text} disabled={busy} onChange={event=>setText(event.target.value)}/>
   <button type="submit" aria-label="전송" title="전송" disabled={busy}>{busy?'…':'➤'}</button>
  </form>
 </section>;
}
