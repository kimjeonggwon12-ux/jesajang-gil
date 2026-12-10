'use client';
import CourseReportHeading from './CourseReportHeading';
import styles from './Education.module.css';
import {useCallback,useMemo,useState} from 'react';
import {useMember} from '../MemberArea';
import {CourseError,CourseSheet,useEducationTask} from './EducationUi';
import {shortDate,weekday,type CourseDetail,type StudentSheet,type EducationTableView} from '../../lib/education';
import {scoreResults} from '../../lib/education-results';
import CourseRoutines from './CourseRoutines';
import {CourseBoardActions} from './CourseReports';
type ScoreEdit={student:StudentSheet;date:string;subject:string;score:string};
export default function CourseExams({data:d,onSaved,onNotice,view,onView}:{data:CourseDetail;onSaved:()=>void;onNotice:(message:string)=>void;view:EducationTableView;onView:(v:EducationTableView)=>void}){
 const result=useMemo(()=>scoreResults(d.sheet),[d.sheet]),canEdit=d.permissions.includes('exams'),[edit,setEdit]=useState<ScoreEdit|null>(null),[enter,setEnter]=useState(false),shown=result.rows.filter(x=>(x.student.name+' '+x.student.church).includes(view.search.trim()));
 const dueToday=d.examRoutines.filter(e=>e.onToday);
 return <><CourseReportHeading course={d.cohort.title} title="시험 결과 및 순위" description="과목별 · 평균 높은 순 (같으면 교육생 번호순)"
  today={dueToday.length?dueToday.map(e=>({label:'오늘 '+e.subject,value:`${e.doneToday}/${d.total}명`})):[{label:'오늘 시험',value:'없음'}]}/>
 {result.columns.length ? <div className={styles.scoreCaption}><b>🏆 {result.subjects.join(' · ')}</b> <small>시험 {result.columns.length}회 · 평균 높은 순</small></div> : null}
 <CourseBoardActions data={d} kind="score"/>
 {(d.sheet.rows.length>50||view.search)?<details className={styles.courseExtras} open={!!view.search}><summary>교육생 검색</summary><label>시험 교육생 검색<input type="search" value={view.search} onChange={e=>onView({search:e.target.value,limit:50})}/></label></details>:null}
 {result.columns.length?<><div className={styles.resultTable}><table>
  <thead><tr><th>순위</th><th className={styles.name}>이름</th>{result.columns.map(({exam:e,index})=><th key={index}>{shortDate(e.date)}<br/>{weekday(e.date)}
    {result.columns.filter(c=>c.exam.date===e.date).length>1?<small>{e.subject.slice(0,4)}</small>:null}</th>)}<th>응시</th><th>평균</th></tr></thead>
  <tbody>{shown.slice(0,view.limit).map(x=><tr key={x.student.memberId}>
    <td data-rank={x.rank}><b>{x.rank??'-'}</b></td><th scope="row" className={styles.name}>{x.student.name}<small>{x.student.church}</small></th>
    {result.columns.map(({exam:e,index})=>{
      const score=x.student.scores[index];
      const value=score==null?'-':<b>{score}</b>;
      return <td key={index} data-mark={score==null?'missing':undefined}>{canEdit?<button aria-label={`${x.student.name} ${e.date} ${e.subject} 점수 수정`}
        onClick={()=>setEdit({student:x.student,date:e.date,subject:e.subject,score:String(score??'')})}>{value}</button>:value}</td>;
    })}<td>{x.taken}/{result.columns.length}</td><td className={styles.average}>{x.average?.toFixed(1)??'-'}</td>
  </tr>)}</tbody><tfoot><tr className={styles.totals}><td/><th className={styles.name}>평균 <small>(당일)</small></th>
    {result.averages.map((v,i)=><td key={i}>{v?.toFixed(1)??'-'}</td>)}<td>{result.taken}회</td><td>{result.average?.toFixed(1)??'-'}</td></tr></tfoot>
  </table></div>{shown.length>view.limit?<button className="secondary" onClick={()=>onView({...view,limit:view.limit+50})}>교육생 더 보기</button>:null}</>:<p className="ra-note">아직 올라온 점수가 없어요. 텔레그램 방에 "점수 …"로 올리면 여기에 바로 쌓입니다.</p>}
 {canEdit?<details className={styles.courseExtras}><summary>다른 날짜 점수 입력</summary><button className="secondary" disabled={!d.sheet.rows.length} onClick={()=>setEnter(true)}>점수 직접 입력</button></details>:null}<CourseRoutines data={d} kind="exam" onSaved={onSaved} onNotice={onNotice}/>{enter?<ScoreEntry data={d} onClose={()=>setEnter(false)} onPick={v=>{setEnter(false);setEdit(v);}}/>:null}{edit?<ScoreForm data={d} value={edit} onClose={()=>setEdit(null)} onSaved={message=>{setEdit(null);onNotice(message);onSaved();}}/>:null}</>;
}
function ScoreEntry({data:d,onClose,onPick}:{data:CourseDetail;onClose:()=>void;onPick:(v:ScoreEdit)=>void}){const [student,setStudent]=useState(d.sheet.rows[0]?.memberId||''),[date,setDate]=useState(d.today),[subject,setSubject]=useState(d.examRoutines[0]?.subject||'');return <CourseSheet title="점수 입력 대상" busy={false} onClose={onClose}><form onSubmit={e=>{e.preventDefault();const r=d.sheet.rows.find(r=>r.memberId===student);if(!r)return;const index=d.sheet.exams.findIndex(x=>x.date===date&&x.subject===subject.trim());onPick({student:r,date,subject:subject.trim(),score:String(index<0?'':r.scores[index]??'')});}}><label>교육생<select value={student} onChange={e=>setStudent(e.target.value)}>{d.sheet.rows.map(s=><option key={s.memberId} value={s.memberId}>{s.seq}. {s.name} ({s.church})</option>)}</select></label><label>시험 날짜<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label>시험 과목<input required maxLength={40} list="course-score-subjects" value={subject} onChange={e=>setSubject(e.target.value)}/></label><datalist id="course-score-subjects">{[...new Set([...d.examRoutines.map(e=>e.subject),...d.exams.map(e=>e.subject)])].map(s=><option key={s} value={s}/>)}</datalist><button className="primary">점수 입력으로</button></form></CourseSheet>;}
function ScoreForm({data:d,value:v,onClose,onSaved}:{data:CourseDetail;value:ScoreEdit;onClose:()=>void;onSaved:(message:string)=>void}){
 const {request}=useMember(),task=useEducationTask(),[score,setScore]=useState(v.score);
 const {setError}=task;
 const dismissError=useCallback(()=>setError(''),[setError]);
 function save(value:string){
  void task.run(async()=>{
   await request('cohortSetScore',{cohortId:d.cohort.cohortId,date:v.date,subject:v.subject,targetId:v.student.memberId,score:value});
   if(task.active())onSaved(value===''?'미응시로 바꿨어요.':'점수를 고쳤어요.');
  });
 }
 return <CourseSheet title={v.student.name+' · '+shortDate(v.date)+'('+weekday(v.date)+')'} busy={task.busy} onClose={onClose}>
  <div className={styles.submissionMeta}>{v.subject}</div>
  <CourseError message={task.error} onDismiss={dismissError}/>
  <form noValidate onSubmit={event=>{event.preventDefault();save(score);}}>
   <fieldset disabled={task.busy}>
    <label>점수<input type="number" inputMode="decimal" min={0} max={1000} step="any" placeholder="비우면 미응시" value={score} onChange={event=>setScore(event.target.value)}/></label>
    <div className={styles.editActions}>
     <button className="primary" type="submit">{task.busy?'저장 중…':'저장'}</button>
     <button className={styles.warningButton} type="button" onClick={()=>save('')}>미응시로(지우기)</button>
    </div>
   </fieldset>
  </form>
 </CourseSheet>;
}
