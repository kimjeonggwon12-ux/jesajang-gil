'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {Modal,ErrorNote} from '../Ui';
import {attendanceWhen,attendanceLabel,attendancePath} from '../../lib/attendance';
import {seriesWhen,downloadAttendance,type AdminMeeting,type AttendSeries} from '../../lib/attendance-admin';
import {loadSession} from '../../lib/session';
import {qrLibrary} from '../../lib/qr';
import styles from './AttendanceQr.module.css';
export default function AttendanceQr({entry,onClose}:{entry:AdminMeeting|AttendSeries;onClose:()=>void}){
 const {query,session}=useMember(),series='weekdays'in entry,id=series?entry.seriesId:entry.meetingId,course=id.startsWith('CH'),box=useRef<HTMLDivElement>(null),alive=useRef(false),[count,setCount]=useState<number|null>(course?null:series?0:entry.count),[error,setError]=useState(''),[countError,setCountError]=useState(''),[ready,setReady]=useState(false);
 useEffect(()=>{alive.current=true;let active=true,wake:WakeLockSentinel|undefined,inFlight=false,timer:ReturnType<typeof setTimeout>|undefined;const target=box.current,valid=()=>active&&loadSession()?.token===session.token;
  const link=location.origin+appPath(attendancePath(id));
  void qrLibrary().then(QR=>{if(!valid()||!target)return;target.replaceChildren();const size=Math.max(200,Math.min(window.innerWidth-64,window.innerHeight-300,520));new QR(target,{text:link,width:size,height:size,correctLevel:QR.CorrectLevel.M});setReady(true);}).catch(e=>{if(valid())setError(e.message);});
  async function poll(){if(!valid()||document.hidden||inFlight)return;inFlight=true;clearTimeout(timer);try{const r=await query<{count:number}>('getAttendCount',{meetingId:id});if(valid()){setCount(r.count);setCountError('');}}catch{if(valid())setCountError('인원수를 새로 확인하지 못했어요. 잠시 후 다시 확인해요.');}finally{inFlight=false;if(valid()&&!document.hidden)timer=setTimeout(poll,10000);}}
  async function holdScreen(){try{const result=await navigator.wakeLock.request('screen');if(!valid()||document.hidden){void result.release();return;}wake=result;}catch{/* 지원하지 않는 환경은 화면 유지 없이 동작한다. */}}
  const visibility=()=>{clearTimeout(timer);if(document.hidden){void wake?.release();wake=undefined;}else{void poll();void holdScreen();}};document.addEventListener('visibilitychange',visibility);void poll();if(!document.hidden)void holdScreen();
  return()=>{alive.current=false;active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);void wake?.release();target?.replaceChildren();};
 },[id,query,session.token]);
 const label=course?'':attendanceLabel(entry);
 function saveQr(){
  const canvas=box.current?.querySelector('canvas');
  if(!canvas){setError('이 브라우저에서는 QR 그림을 저장할 수 없어요.');return;}
  canvas.toBlob(blob=>{
   if(blob&&alive.current&&loadSession()?.token===session.token)downloadAttendance('출석QR_'+entry.title+'.png',blob);
  },'image/png');
 }
 return <Modal title="출석 QR" onClose={onClose}>
  <section className={styles.screen}>
   <h3>{entry.title}</h3>
   <p className={styles.subtitle}>{label&&<b>[{label}] </b>}{series?seriesWhen(entry):attendanceWhen(entry)}{entry.place&&' · '+entry.place}</p>
   <div ref={box} className={styles.image+' att-qr-image'} aria-label="출석 QR 그림"/>
   <ErrorNote message={error}/>
   <p className={styles.guide}>휴대폰 카메라로 QR을 찍으면 출석 설문이 열려요</p>
   <p className={styles.count}>{course?'현재 모임':series?'오늘':'지금까지'} <b>{count??'…'}</b>명 출석</p>
   {countError&&<p role="status">{countError}</p>}
   {series&&<p className={styles.guide} style={{marginTop:6}}>🔁 매주 같은 QR이에요. 저장·인쇄해 두고 계속 쓰세요. <button type="button" className="att-link" disabled={!ready} onClick={saveQr}>QR 그림 저장</button></p>}

  </section>
 </Modal>;
}
