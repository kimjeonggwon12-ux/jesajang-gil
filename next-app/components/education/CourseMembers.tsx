'use client';
import {useEffect,useState} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote} from '../Ui';
import {parseStudents,reorderStudents,type CourseDetail,type Student,type EducationTableView} from '../../lib/education';
import {useEducationTask,CourseSheet} from './EducationUi';
import styles from './Education.module.css';

export default function CourseMembers({data,onSaved,view,onView}:{
 data:CourseDetail; onSaved:()=>void; view:EducationTableView; onView:(value:EducationTableView)=>void;
}){
 const {request}=useMember(),task=useEducationTask();
 const canEdit=data.permissions.includes('members');
 const [add,setAdd]=useState(false);
 const query=view.search.trim();
 const rows=data.members.map((student,index)=>({student,index})).filter(({student})=>
  !query||[student.name,student.church,student.memberId.startsWith('r_')?'':student.memberId].some(v=>v.includes(query)));
 const cohortId=data.cohort.cohortId;

 function move(index:number,direction:-1|1){
  void task.run(async()=>{
   await request('cohortSetOrder',{cohortId,memberIds:reorderStudents(data.members,index,direction)});
   if(task.active())onSaved();
  });
 }
 function remove(student:Student){
  void task.run(async()=>{
   const result=await request<{ok:boolean}>('cohortRemoveMember',{cohortId,targetId:student.memberId});
   if(!result.ok)throw Error('처리 결과를 확인하지 못했어요.');
   if(task.active()){
    task.setNotice('교육생에서 뺐어요.');
    onSaved();
   }
  });
 }
 return <section className={styles.membersPanel}>
  <h3>교육생 {data.total}명</h3>
  <ErrorNote message={task.error}/>
  {task.notice?<p role="status" className={styles.courseNote}>{task.notice}</p>:null}
  {rows.slice(0,view.limit).map(({student,index})=><div className={styles.studentLine} key={cohortId+':'+student.memberId}>
   {canEdit?<div className={styles.studentOrder}>
    <button aria-label={student.name+' 위로'} disabled={!index||task.busy} onClick={()=>move(index,-1)}>▲</button>
    <button aria-label={student.name+' 아래로'} disabled={index===data.members.length-1||task.busy} onClick={()=>move(index,1)}>▼</button>
   </div>:null}
   <div className={styles.studentInfo}><b>{index+1}. {student.name}</b> <small>{student.church} · {student.memberId.startsWith('r_')?'보호됨':student.memberId}</small>
    <div>출석 {student.attended}/{student.held} · 과제 {student.submitted}/{student.expected}</div>
   </div>
   {canEdit?<RemoveStudentButton name={student.name} busy={task.busy} onRemove={()=>remove(student)}/>:null}
  </div>)}
  {!rows.length?<p>{query?'검색 결과가 없어요.':'아직 교육생이 없어요.'}</p>:null}
  {rows.length>view.limit?<button className="secondary" onClick={()=>onView({...view,limit:view.limit+50})}>교육생 더 보기 ({view.limit}/{rows.length})</button>:null}
  {canEdit?<><h3 className={styles.editHeading}>✏️ 입력 · 수정</h3>
   <button className="primary" onClick={()=>setAdd(true)}>+ 교육생 추가</button>
   <p className={styles.courseNote}>교회·이름·고유번호를 한 명씩 또는 여러 줄로 붙여 넣어 등록합니다. 새 교육생은 맨 뒤 번호가 되고, ▲▼로 순서를 바꿉니다. 명단·출석표·과제표·엑셀은 이 번호순, 시험 성적은 순위순입니다.</p>
  </>:null}
  <details><summary>교육생 찾기</summary><label>이름·교회·고유번호<input type="search" value={view.search} onChange={event=>onView({search:event.target.value,limit:50})}/></label></details>
  {add?<AddStudents data={data} onClose={()=>setAdd(false)} onSaved={onSaved}/>:null}
 </section>;
}
function RemoveStudentButton({name,busy,onRemove}:{name:string;busy:boolean;onRemove:()=>void}){
 const [expiresAt,setExpiresAt]=useState(0);
 useEffect(()=>{
  if(!expiresAt)return;
  const timer=window.setTimeout(()=>setExpiresAt(0),Math.max(0,expiresAt-Date.now()));
  return ()=>window.clearTimeout(timer);
 },[expiresAt]);
 function click(){
  const now=Date.now();
  if(now>=expiresAt){setExpiresAt(now+4000);return;}
  setExpiresAt(0);
  onRemove();
 }
 const label=expiresAt?'한 번 더':'빼기';
 return <button type="button" className={styles.warningButton} data-armed={!!expiresAt} disabled={busy}
  aria-label={name+' '+label} title="이 과정에서만 뺍니다. 기존 출석·과제·점수는 보존됩니다."
  onClick={click}>{label}</button>;
}
function AddStudents({data,onClose,onSaved}:{data:CourseDetail;onClose:()=>void;onSaved:()=>void}){
 const {request}=useMember(),task=useEducationTask();
 const [one,setOne]=useState({church:'',name:'',memberId:''});
 const [bulk,setBulk]=useState('');
 type Result={added:number;skipped:(Partial<Student>&{why:string})[]};
 const [result,setResult]=useState<Result|null>(null);
 function finish(){onClose();onSaved();}
 function submit(){
  const members=[...(one.name||one.memberId?[one]:[]),...parseStudents(bulk)];
  if(!members.length){task.setError('교육생을 한 명 이상 넣어 주세요.');return;}
  if(members.length>500){task.setError('한 번에 교육생 500명까지 넣을 수 있어요.');return;}
  void task.run(async()=>{
   const response=await request<Result>('cohortAddMembers',{cohortId:data.cohort.cohortId,members});
   if(!task.active())return;
   if(response.skipped.length)setResult(response);
   else finish();
  });
 }
 if(result)return <CourseSheet title="교육생 추가 결과" busy={false} onClose={finish}>
  <p role="status">{result.added}명 등록 · 아래 {result.skipped.length}명은 넣지 않았어요.</p>
  {result.skipped.map((s,i)=><div key={i} className={styles.importLine}><b>{s.name||'(이름 없음)'}</b> <small>{s.church}</small><div>{s.why}</div></div>)}
 </CourseSheet>;
 return <CourseSheet title="교육생 추가" busy={task.busy} onClose={onClose}>
  <form onSubmit={event=>{event.preventDefault();submit();}}><fieldset disabled={task.busy}>
   <label>교육명칭<input value={data.cohort.title} readOnly/></label>
   <div className={styles.courseContacts}>
    <label>교회<input maxLength={40} value={one.church} autoComplete="off" placeholder="예: 전주" onChange={event=>setOne({...one,church:event.target.value})}/></label>
    <label>이름<input maxLength={30} value={one.name} autoComplete="off" onChange={event=>setOne({...one,name:event.target.value})}/></label>
   </div>
   <label>고유번호<input autoComplete="off" inputMode="numeric" placeholder="예: 00000000-00000" maxLength={40} value={one.memberId} onChange={event=>setOne({...one,memberId:event.target.value})}/></label>
   <label>여러 명 한꺼번에 (한 줄에 한 명: 교회, 이름, 고유번호)
    <textarea rows={5} placeholder={'교회, 이름, 고유번호\n교회, 이름, 고유번호'} value={bulk} onChange={event=>setBulk(event.target.value)}/>
   </label>
   <p className={styles.courseNote}>엑셀에서 교회·이름·고유번호 세 칸을 복사해 붙여 넣어도 됩니다. 새 교육명칭을 쓰면 과정이 함께 만들어지고, 넣은 사람은 [변경 기록]에 '교육생 추가'로 남습니다.</p>
   <ErrorNote message={task.error}/>
   <div className={styles.editActions}><button className="primary">{task.busy?'등록 중…':'등록'}</button></div>
  </fieldset></form>
 </CourseSheet>;
}
