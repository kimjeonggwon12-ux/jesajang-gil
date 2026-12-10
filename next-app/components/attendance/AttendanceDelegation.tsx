'use client';
import {useState} from 'react';
import {ErrorNote,Loading} from '../Ui';
import {CourseSheet} from '../education/EducationUi';
import styles from '../education/Education.module.css';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import type {Cohort} from '../../lib/education';
import type {AttendAdmin} from '../../lib/attendance-admin';
import {useAttendanceTask} from './useAttendanceTask';

export type EducationScope={type:'cohort'|'meeting'|'series';id:string;title:string};
type Delegations={items:{nid:string;permissions:string[];revoked:boolean;updated_at:string}[];tasks:Record<string,string>};
const scopeKey=(scope:EducationScope)=>scope.type+':'+scope.id;

export default function AttendanceDelegation({scope,onClose,onSaved}:{scope?:EducationScope;onClose:()=>void;onSaved:()=>void}){
 const [selected,setSelected]=useState(scope?scopeKey(scope):'');
 const [changed,setChanged]=useState(false);
 function close(){onClose();if(changed)onSaved();}
 const courses=useQuery<{cohorts:Cohort[]}>('cohortList');
 const attendance=useQuery<AttendAdmin>('getAttendAdmin');
 const task=useAttendanceTask();
 const choices:EducationScope[]=[
  ...(courses.data?.cohorts||[]).map(c=>({type:'cohort' as const,id:c.cohortId,title:'과정 · '+c.title})),
  ...(attendance.data?.series||[]).map(s=>({type:'series' as const,id:s.seriesId,title:'정기 QR · '+s.title})),
  ...(attendance.data?.meetings||[]).filter(m=>!m.cohortId&&!m.seriesId).map(m=>({type:'meeting' as const,id:m.meetingId,title:'QR · '+m.title}))
 ];
 const active=choices.find(item=>scopeKey(item)===selected)||choices[0];
 return <CourseSheet title="교육 담당자 지정" onClose={close} busy={task.busy}>
  <ErrorNote message={courses.error} retry={courses.reload}/><ErrorNote message={attendance.error} retry={attendance.reload}/>
  {courses.loading||attendance.loading?<Loading/>:courses.error||attendance.error?null:active?<>
   <label className={styles.delegationSelector}>교육 선택<select value={scopeKey(active)} disabled={task.busy} onChange={e=>{
    task.setError('');task.setNotice('');setSelected(e.target.value);
   }}>{choices.map(item=><option key={scopeKey(item)} value={scopeKey(item)}>{item.title}</option>)}</select></label>
   <Assignments key={scopeKey(active)} scope={active} task={task} onSaved={()=>setChanged(true)}/>
  </>:<p>먼저 교육 과정이나 QR 모임을 만들어 주세요.</p>}
  <ErrorNote message={task.error}/>{task.notice?<p role="status">{task.notice}</p>:null}
 </CourseSheet>;
}

function Assignments({scope,task,onSaved}:{scope:EducationScope;task:ReturnType<typeof useAttendanceTask>;onSaved:()=>void}){
 const {request}=useMember();
 const q=useQuery<Delegations>('educationDelegations',{scopeType:scope.type,scopeId:scope.id});
 const [targetId,setTarget]=useState(''),[tasks,setTasks]=useState<string[]>([]),[confirm,setConfirm]=useState('');
 async function write(id:string,permissions:string[]){
  await task.run(async()=>{
   await request('educationSetDelegation',{scopeType:scope.type,scopeId:scope.id,targetId:id,permissions});
   if(task.active()){
    setTarget('');setTasks([]);setConfirm('');
    task.setNotice(permissions.length?'담당 업무를 저장했어요.':'담당 업무를 회수했어요.');
    q.reload();onSaved();
   }
  });
 }
 const data=q.data;
 return <><ErrorNote message={q.error} retry={q.reload}/>{q.loading?<Loading/>:data?<>
  <p className={styles.courseNote}>현재 관리자로 지정된 사람에게 업무를 선택해 맡깁니다. 체크를 모두 해제해 저장하면 해당 교육의 위임을 회수합니다.</p>
  <form onSubmit={e=>{e.preventDefault();void write(targetId,tasks);}}>
   <fieldset disabled={task.busy}>
    <label>담당자 고유번호<input required inputMode="numeric" autoComplete="off" value={targetId} maxLength={100} onChange={e=>setTarget(e.target.value)}/></label>
    {Object.entries(data.tasks).map(([key,label])=><label className={styles.delegationCheck} key={key}>
     <input type="checkbox" checked={tasks.includes(key)} onChange={e=>setTasks(e.target.checked?[...tasks,key]:tasks.filter(t=>t!==key))}/>{label}
    </label>)}
    <div className={styles.delegationSave}><button className="primary">지정·변경 저장</button></div>
   </fieldset>
  </form>
  <h4 className={styles.delegationHeading}>현재 담당자</h4>
  {data.items.filter(i=>!i.revoked).map(i=><p className={styles.delegationRow} key={i.nid}>
   {i.nid} · {i.permissions.map(p=>data.tasks[p]||p).join(', ')}{' '}
   <button className="secondary" disabled={task.busy} onClick={()=>{
    if(confirm!==i.nid){setConfirm(i.nid);return;}void write(i.nid,[]);
   }}>{confirm===i.nid?'확인하고 회수':'회수'}</button>
  </p>)}
 </>:null}</>;
}
