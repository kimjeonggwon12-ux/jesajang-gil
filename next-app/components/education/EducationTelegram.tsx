'use client';
import {useEffect,useState} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote,Loading} from '../Ui';
import {useQuery} from '../../lib/use-query';
import type {EducationAccess} from '../../lib/education';
import {CourseSheet,useEducationTask} from './EducationUi';
import styles from './Education.module.css';

export default function EducationTelegram({onClose}:{onClose:()=>void}){
 const {request}=useMember(),task=useEducationTask(),q=useQuery<EducationAccess>('educationAccess');
 const [ticket,setTicket]=useState<{code:string;until:number;wasLinked:boolean}|null>(null);
 const [seconds,setSeconds]=useState(0),[expired,setExpired]=useState(false),[unlink,setUnlink]=useState(false);
 useEffect(()=>{
  if(!ticket)return;
  const tick=()=>{
   const left=Math.max(0,Math.ceil((ticket.until-Date.now())/1000));
   setSeconds(left);
   if(!left){setTicket(null);setExpired(true);}
  };
  tick();
  const timer=setInterval(tick,1000);
  return ()=>clearInterval(timer);
 },[ticket]);
 const linked=q.data?.telegramLinked;
 useEffect(()=>{
  if(linked&&ticket&&!ticket.wasLinked)setTicket(null);
 },[linked,ticket]);
 async function issue(){
  await task.run(async()=>{
   const result=await request<{code:string;expiresIn:number}>('educationTelegramCode');
   if(!task.active())return;
   setTicket({code:result.code,until:Date.now()+result.expiresIn*1000,wasLinked:!!linked});
   setSeconds(result.expiresIn);setExpired(false);setUnlink(false);
  });
 }
 async function disconnect(){
  await task.run(async()=>{
   await request('educationTelegramUnlink');
   if(!task.active())return;
   setTicket(null);setExpired(false);setUnlink(false);q.reload();
  });
 }
 return <CourseSheet title="내 텔레그램 연결" onClose={onClose} busy={task.busy}>
  <ErrorNote message={q.error} retry={q.reload}/>
  {q.loading?<Loading/>:q.data?<>
   <p className={styles.telegramStatus}>{linked?'연결되어 있어요.':'아직 연결하지 않았어요.'}</p>
   <p className={styles.courseNote}>연결 후에도 맡은 과정과 업무만 사용할 수 있어요. 텔레그램 방 관리자 여부는 관계없어요.</p>
   {ticket?<>
    <p>남은 시간 {Math.floor(seconds/60)}분 {seconds%60}초</p>
    <p>@teachersquare_att_bot과의 개인 대화에 아래 문장을 보내세요. 다른 사람이나 단체방에 공유하지 마세요.</p>
    <textarea aria-label="텔레그램 연결 문장" readOnly rows={2} value={'연결 '+ticket.code}/>
   </>:expired?<p role="status">연결 시간이 지났어요. 새 코드를 받아 주세요.</p>:null}
   <div className={styles.editActions}>
    <button className="primary" disabled={task.busy} onClick={()=>void issue()}>연결 코드 받기</button>
    <button className="secondary" disabled={task.busy} onClick={()=>setUnlink(true)}>연결 해제</button>
    <button className="secondary" disabled={task.busy} onClick={q.reload}>연결 확인</button>
   </div>
   {unlink?<section className="notice">
    <p>내 계정의 텔레그램 연결과 발급한 코드를 해제할까요?</p>
    <button className="secondary" disabled={task.busy} onClick={()=>void disconnect()}>확인하고 해제</button>
   </section>:null}
  </>:null}
  <ErrorNote message={task.error}/>
 </CourseSheet>;
}
