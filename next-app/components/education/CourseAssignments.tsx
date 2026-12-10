'use client';
import CourseReportHeading from './CourseReportHeading';
import styles from './Education.module.css';
import {useState} from 'react';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import type {CourseDetail,Assignment,Submission,Student,EducationTableView} from '../../lib/education';
import {shortDate,weekday} from '../../lib/education';
import {CourseSheet} from './EducationUi';
import CourseRoutines from './CourseRoutines';
import {CourseBoardActions} from './CourseReports';
export default function CourseAssignments({data:d,onSaved,onNotice,view,onView}:{data:CourseDetail;onSaved:()=>void;onNotice:(message:string)=>void;view:EducationTableView;onView:(v:EducationTableView)=>void}){
 const g=d.sheet.assignGrid,canRead=d.permissions.includes('assignments'),[sub,setSub]=useState<Assignment|null>(null),[day,setDay]=useState<{date:string;student:Student}|null>(null),shown=d.sheet.rows.map((student,index)=>({student,index})).filter(x=>(x.student.name+' '+x.student.church).includes(view.search.trim()));
 const dueToday=d.assignments.filter(a=>a.onToday);
 return <><CourseReportHeading course={d.cohort.title} title="과제 제출 현황" description="날짜 아래 과제마다 O/X"
   today={dueToday.length?dueToday.map(a=>({label:'오늘 '+a.title,value:`${a.doneToday}/${d.total}명`})):[{label:'오늘 낼 과제',value:'없음'}]}/>
 <CourseBoardActions data={d} kind="assign"/><p className="muted">O 제출 · 미보고 = 제출 보고가 아직 없음 · 빈칸 = 아직 날이 안 옴. 과제마다 색이 다릅니다. {canRead?'칸을 누르면 그날 낸 내용을 봅니다.':'제출 원문은 과제 담당자가 볼 수 있어요.'} {g?.sub}</p>{(d.sheet.rows.length>50||view.search)?<details className={styles.courseExtras} open={!!view.search}><summary>교육생 검색</summary><label>과제 교육생 검색<input type="search" value={view.search} onChange={e=>onView({search:e.target.value,limit:50})}/></label></details>:null}
 {g?.cols.length?<><div className={styles.resultTable}><table>
   <thead><tr><th rowSpan={2} className={styles.name}>이름</th>{g.groups.slice(1).map((group,i)=><th key={i} colSpan={group.span} style={group.label.includes(shortDate(d.today))?{background:"#0b5e44",color:"white"}:undefined}>{group.label}</th>)}</tr>
     <tr>{g.head.slice(2).map((h,i)=><th key={i} style={{background:g.headFill[i+2]||undefined}}>{h}</th>)}</tr></thead>
   <tbody>{shown.slice(0,view.limit).map(({student,index})=><tr key={student.memberId}>
     <th scope="row" className={styles.name}>{student.seq?student.seq+'. ':''}{student.name}<small>{student.church}</small></th>
     {g.rows[index]?.slice(2).map((v,i)=>{
       const col=g.cols[i];
       const columnColor=g.headFill[i+2];
       const style=col?(v==='O'?{color:col.color||'#00875f',fontWeight:800}:undefined):
        {color:i<g.head.length-3?columnColor||undefined:i===g.head.length-3&&String(v)!=='0'?'#c0392b':undefined,fontWeight:700};
       return <td key={i} style={style} data-mark={v==='미보고'?'pending':undefined}>{col&&canRead?
         <button aria-label={`${student.name} ${col.date} ${g.head[i+2]} 제출 내용`} onClick={()=>setDay({date:col.date,student})}>{v}</button>:v}</td>;
     })}
   </tr>)}</tbody><tfoot><tr className={styles.totals}><th className={styles.name}>낸 사람</th>{g.rows.at(-1)?.slice(2).map((v,i)=><td key={i}>{v}</td>)}</tr></tfoot>
  </table></div>{shown.length>view.limit?<button className="secondary" onClick={()=>onView({...view,limit:view.limit+50})}>교육생 더 보기</button>:null}</>:<p className="ra-note">아직 과제 날이 없어요. 아래에서 과제 루틴을 만드세요.</p>}
 <CourseRoutines data={d} kind="assignment" onSaved={onSaved} onNotice={onNotice} onSubmissions={setSub}/>{sub?<Submissions data={d} assignment={sub} onClose={()=>setSub(null)}/>:null}{day?<DayWork cohortId={d.cohort.cohortId} date={day.date} student={day.student} onClose={()=>setDay(null)}/>:null}</>;
}
function SubmissionRow({title,at,late,content}:{title:string;at:string;late:boolean;content?:string}){
 return <article className={styles.submissionRow}><b>{title}</b> <small>{at}{late?' · ⏰ 늦음':''}</small><div>{content}</div></article>;
}
function Submissions({data:d,assignment:a,onClose}:{data:CourseDetail;assignment:Assignment;onClose:()=>void}){
 const [date,setDate]=useState(d.today),[limit,setLimit]=useState(50),recurring=a.repeat!=='한번';
 const q=useQuery<{assignment:Assignment;date:string;submissions:Submission[];missing:Student[]}>(
  'cohortSubmissions',{cohortId:d.cohort.cohortId,assignmentId:a.assignmentId,date:recurring?date:''},!recurring||Boolean(date));
 const result=q.data;
 return <CourseSheet title={a.title} onClose={onClose} busy={false}>
  <div className={styles.submissionMeta}>{a.repeatText}{recurring&&date?' · '+shortDate(date):''}</div>
  {recurring&&<label>다른 날 보기<input type="date" value={date} onChange={event=>{setDate(event.target.value);setLimit(50);}}/></label>}
  {recurring&&!date&&<p className={styles.courseNote}>제출 날짜를 골라 주세요.</p>}
  <ErrorNote message={q.error} retry={q.reload}/>
  {q.loading?<Loading/>:result&&<>
   <p className={styles.courseNote}>제출 {result.submissions.length}명 · 미제출 {result.missing.length}명</p>
   {result.submissions.slice(0,limit).map((s,i)=><SubmissionRow key={i} title={s.name} at={s.at} late={s.late} content={s.content}/>)}
   {result.missing.length>0&&<><h4 className={styles.routineHeading}>미제출</h4><p className={styles.courseNote}>{result.missing.slice(0,limit).map(m=>m.name+(m.church?'('+m.church+')':'')).join(', ')}</p></>}
   {Math.max(result.submissions.length,result.missing.length)>limit&&<button className="secondary" onClick={()=>setLimit(n=>n+50)}>제출·미제출 더 보기</button>}
  </>}
 </CourseSheet>;
}
function DayWork({cohortId,date,student,onClose}:{cohortId:string;date:string;student:Student;onClose:()=>void}){
 const q=useQuery<{items:{title:string;content:string;late:boolean;at:string}[]}>('cohortDayWork',{cohortId,date,targetId:student.memberId});
 return <CourseSheet title={student.name+' · '+shortDate(date)+'('+weekday(date)+') 과제'} onClose={onClose} busy={false}>
  <ErrorNote message={q.error} retry={q.reload}/>
  {q.loading?<Loading/>:q.data?.items.map((s,i)=><SubmissionRow key={i} title={s.title} at={s.at} late={s.late} content={s.content}/>)}
  {q.data?.items.length===0&&<p className={styles.courseNote}>이날 낸 과제가 없어요.</p>}
 </CourseSheet>;
}
