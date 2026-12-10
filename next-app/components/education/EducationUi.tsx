'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useState,type ReactNode} from 'react';
import styles from './Education.module.css';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {AppToast,Modal,ErrorNote} from '../Ui';
import {useMember} from '../MemberArea';
import {useAttendanceTask as useEducationTask} from '../attendance/useAttendanceTask';
import {COURSE_DAYS,periodDates,shortDate,weekday,type Cohort} from '../../lib/education';
// 출석·교육 화면은 같은 세션 수명·중복 쓰기 방지 계약을 공유한다.
export {useEducationTask};
export function CourseError({message,onDismiss}:{message:string;onDismiss:()=>void}){
 return message?<div className="classic-course-action-notice"><AppToast message={message} error onDismiss={onDismiss}/></div>:null;
}
export function CourseSheet({title,children,busy,onClose}:{
 title:string;children:ReactNode;busy:boolean;onClose:()=>void;
}){
 return <Modal variant="sheet" title={title} busy={busy} onClose={onClose}>
  <div className={styles.sheetContent}><h3 aria-hidden="true">{title}</h3>{children}{busy?null:<MobileMenuSlot className={styles.boardMenuSlot}/>}</div>
 </Modal>;
}
export function DaysPicker({value,onChange,label='교육 요일'}:{value:string;onChange:(value:string)=>void;label?:string}){return <fieldset className="edu-days"><legend>{label}</legend>{COURSE_DAYS.map(d=><label key={d}><input type="checkbox" checked={value.includes(d)} onChange={e=>onChange(COURSE_DAYS.filter(x=>x===d?e.target.checked:value.includes(x)).join(''))}/>{d}</label>)}<button type="button" className="text-button" onClick={()=>onChange(COURSE_DAYS.every(d=>value.includes(d))?'':COURSE_DAYS.join(''))}>매일</button></fieldset>;}
export function DatesPicker({cohort,value,onChange,today,label='날짜 선택'}:{cohort:Cohort;value:string[];onChange:(value:string[])=>void;today:string;label?:string}){const dates=[...new Set([...periodDates(cohort,today).filter(d=>!cohort.days||cohort.days.includes(weekday(d))||value.includes(d)),...value])].sort();return <fieldset className="edu-days edu-date-list"><legend>{label}</legend>{dates.map(d=><label key={d}><input type="checkbox" checked={value.includes(d)} onChange={e=>onChange(e.target.checked?[...value,d].sort():value.filter(v=>v!==d))}/>{shortDate(d)} {weekday(d)}</label>)}</fieldset>;}
export type CourseAction={title:string;description:string;action:string;body:Record<string,unknown>;button?:string};
export function ConfirmCourseAction({value,onClose,onSaved}:{value:CourseAction;onClose:()=>void;onSaved:()=>void}){const {request}=useMember(),task=useEducationTask();return <Modal title={value.title} onClose={onClose} busy={task.busy}><p>{value.description}</p><ErrorNote message={task.error}/><button className="primary" disabled={task.busy} onClick={()=>{void task.run(async()=>{const r=await request<{ok?:boolean}>(value.action,value.body);if(r.ok===false)throw Error('처리 결과를 확인하지 못했어요.');if(task.active())onSaved();});}}>{task.busy?'처리 중…':value.button||'확인하고 실행'}</button></Modal>;}
export function Contact({cohort:c}:{cohort:Cohort}){const [open,setOpen]=useState(false),phone=c.managerPhone.replace(/[^\d+]/g,'');if(!c.hostDept&&!c.managerName&&!phone)return <p style={{color:'#c0392b'}}>⚠️ 주관 부서·담당자가 비어 있어요 — [설정]에서 넣어 주세요.</p>;return <><p className="muted classic-course-contact">주관 <b>{c.hostDept||'-'}</b> · 담당 {phone?<button className="text-button" onClick={()=>setOpen(true)}>📞 {c.managerName||'-'} {c.managerPhone}</button>:<b>{c.managerName||'-'}</b>}</p>{open?<Modal title="담당자 연락처" onClose={()=>setOpen(false)}><p>{c.managerName} · {c.managerPhone}</p><div className="edu-actions"><a href={appPath('tel:'+phone)}>전화</a><a href={appPath('sms:'+phone)}>문자</a><a href={appPath('https://t.me/+82'+phone.replace(/\D/g,'').replace(/^0/,''))} target="_blank" rel="noreferrer">텔레그램</a></div></Modal>:null}</>;}
