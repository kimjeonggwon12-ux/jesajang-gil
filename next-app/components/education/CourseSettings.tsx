'use client';
import {useEffect,useState} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,ErrorNote} from '../Ui';
import {emptyCohort,type Cohort} from '../../lib/education';
import {useEducationTask,ConfirmCourseAction,type CourseAction} from './EducationUi';
import styles from './Education.module.css';
export function NewCourse({onSaved}:{onSaved:(id:string)=>void}){
 const {request}=useMember();
 const task=useEducationTask();
 const [form,setForm]=useState(emptyCohort);

 return <section className={styles.newCourse}>
  <h2 className={styles.listHeading}>새 교육 과정 만들기</h2>
  <form className={styles.newCourseForm} onSubmit={event=>{
   event.preventDefault();
   void task.run(async()=>{
    const result=await request<{cohortId:string}>('cohortSave',{cohort:form});
    if(task.active())onSaved(result.cohortId);
   });
  }}>
   <fieldset disabled={task.busy}>
    <label>교육명칭<input required maxLength={80} placeholder="예: 2026 가을 교관 양성반" value={form.title} onChange={event=>setForm({...form,title:event.target.value})}/></label>
    <label>운영 주관 부서<input required maxLength={50} placeholder="예: 도마지파 교육부" autoComplete="off" value={form.hostDept} onChange={event=>setForm({...form,hostDept:event.target.value})}/></label>
    <div className={styles.courseContacts}>
     <label>담당자 이름<input required maxLength={30} value={form.managerName} onChange={event=>setForm({...form,managerName:event.target.value})}/></label>
     <label>담당자 전화<input required type="tel" autoComplete="off" placeholder="010-1234-5678" maxLength={24} value={form.managerPhone} onChange={event=>setForm({...form,managerPhone:event.target.value})}/></label>
    </div>
    <ErrorNote message={task.error}/>
    <button className={styles.createCourse}>{task.busy?'저장 중…':'만들기'}</button>
   </fieldset>
  </form>
  <p className={styles.listNote}>만든 뒤 그 과정의 [교육생] 탭에서 교육생을 넣고, [설정]에서 텔레그램 방을 연결합니다.</p>
 </section>;
}

export default function CourseSettings({value,owner,canEdit,onSaved,onBusy}:{value:Cohort;owner:boolean;canEdit:boolean;onSaved:(id:string,message?:string)=>void;onBusy?:(busy:boolean)=>void}){
 const {request}=useMember(),task=useEducationTask(),[f,setF]=useState({...value}),[confirm,setConfirm]=useState<CourseAction|null>(null),[chats,setChats]=useState<{id:string;title:string}[]|null>(null),[chatNote,setChatNote]=useState('');
 useEffect(()=>{onBusy?.(task.busy);},[onBusy,task.busy]);
 const put=<K extends keyof Cohort>(k:K,v:Cohort[K])=>setF(s=>({...s,[k]:v}));
 const [confirmDelete,setConfirmDelete]=useState(false);
 useEffect(()=>{
  if(!confirmDelete)return;
  const timeout=window.setTimeout(()=>setConfirmDelete(false),4000);
  return ()=>window.clearTimeout(timeout);
 },[confirmDelete]);
 function save(status=value.status){
  if(!canEdit)return;
  setConfirmDelete(false);
  void task.run(async()=>{
   const cohort={...f,title:f.title.trim()||value.title,status};
   const result=await request<{cohortId:string}>('cohortSave',{cohort});
   if(!task.active())return;
   const message=status===value.status?'저장했어요.':status==='삭제'?'과정을 지웠어요.':`'${status}'(으)로 바꿨어요.`;
   onSaved(status==='삭제'?'':result.cohortId,message);
  });
 }
 async function findChats(){
  await task.run(async()=>{
   const result=await request<{chats:{id:string;title:string}[];connected:boolean;lastError?:string}>('cohortChats');
   if(task.active()){
    setChats(result.chats);
    setChatNote(result.lastError||(result.connected?'봇이 연결되어 있어요.':'봇 연결을 확인하지 못했어요.'));
   }
  });
 }
 return <section className={styles.settingsPanel}>
  <AppToast message={task.error} error onDismiss={()=>task.setError('')}/>
  <form className={styles.newCourseForm} onSubmit={e=>{e.preventDefault();save();}}>
   <fieldset disabled={!canEdit||task.busy}>
    <label>교육명칭<input maxLength={60} value={f.title} onChange={e=>put('title',e.target.value)}/></label>
    <label>운영 주관 부서<input required={!value.cohortId} maxLength={40} value={f.hostDept} placeholder="예: 도마지파 교육부" onChange={e=>put('hostDept',e.target.value)}/></label>
    <div className={styles.courseContacts}>
     <label>담당자 이름<input required={!value.cohortId} maxLength={30} value={f.managerName} onChange={e=>put('managerName',e.target.value)}/></label>
     <label>담당자 전화<input type="tel" required={!value.cohortId} autoComplete="off" maxLength={20} placeholder="010-1234-5678" value={f.managerPhone} onChange={e=>put('managerPhone',e.target.value)}/></label>
    </div>
    <label className={styles.checkRow}><input type="checkbox" checked={f.useAttend} onChange={e=>put('useAttend',e.target.checked)}/>출석 사용</label>
    <label className={styles.checkRow}><input type="checkbox" checked={f.useAssign} onChange={e=>put('useAssign',e.target.checked)}/>과제 제출 사용</label>
    <h3>텔레그램 방</h3>
    <label>방 번호 (비우면 출석 알림 기본 방)<input disabled={!owner} maxLength={30} inputMode="text" placeholder="예: -1001234567890" value={f.tgChat} onChange={e=>put('tgChat',e.target.value)}/></label>
    <p className={styles.courseNote}>① 텔레그램 그룹에 @teachersquare_att_bot 초대 → <b>방 관리자로 지정</b> → ② [방 찾기]에서 방을 고르고 [설정 저장].</p>
    {chatNote?<p role="status">{chatNote}</p>:null}
    {chats?<div className={styles.editActions}>{chats.map(c=><button type="button" className="secondary" key={c.id} onClick={()=>put('tgChat',c.id)}>{c.title} ({c.id})</button>)}{!chats.length?<p>봇이 확인한 방이 없어요.</p>:null}</div>:null}
    <div className={styles.editActions}>
     <button className="primary" disabled={!canEdit}>{task.busy?'저장 중…':'설정 저장'}</button>
     {owner?<><button type="button" className="secondary" onClick={()=>void findChats()}>방 찾기</button>
      <button type="button" className="secondary" onClick={()=>setConfirm({title:'봇 다시 연결',description:'현재 서비스의 텔레그램 웹훅 연결을 다시 설정합니다.',action:'cohortBotConnect',body:{}})}>봇 다시 연결</button></>:null}
    </div>
    <div className={styles.botGuide}><b>텔레그램 방에서 쓰는 말</b><br/>과제 — 제출 홍길동 항해자 내용… (처음 한 번만 이름) · 지난날: 제출 어제 노트 …<br/>시험 — 점수 계시록 홍길동 85 김영희 90 (앱에서 연결한 시험 담당자)<br/>집계 · 도움말 · 방번호</div>
    {value.cohortId&&canEdit?<><h3>과정 상태</h3><div className={styles.editActions}>
     <button type="button" className="secondary" onClick={()=>save(value.status==='진행'?'종료':'진행')}>{value.status==='진행'?'교육 종료':'다시 진행'}</button>
     {owner?<button type="button" className={styles.warningButton} onClick={()=>confirmDelete?save('삭제'):setConfirmDelete(true)}>{confirmDelete?'한 번 더 누르면 지웁니다':'과정 지우기'}</button>:null}</div></>:null}
   </fieldset>
  </form>
 {confirm?<ConfirmCourseAction value={confirm} onClose={()=>setConfirm(null)} onSaved={()=>{setConfirm(null);onSaved(value.cohortId);}}/>:null}</section>;
}
