'use client';
import {useEffect,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {AppToast,ErrorNote,Loading} from '../Ui';
import {COURSE_DAYS,educationToday,phaseOf,phaseText,shortDate,type Cohort,type CourseDetail,type EducationAccess,type EducationTask} from '../../lib/education';
import CourseSettings,{NewCourse} from './CourseSettings';
import styles from './Education.module.css';
import CourseMembers from './CourseMembers';
import CourseTimetable from './CourseTimetable';
import CourseAttendance from './CourseAttendance';
import CourseAssignments from './CourseAssignments';
import CourseExams from './CourseExams';
import CourseReports from './CourseReports';
import EducationTelegram from './EducationTelegram';
import {Contact} from './EducationUi';
import AttendanceDelegation from '../attendance/AttendanceDelegation';
const TABS={timetable:'일정표',attendance:'출석',assignments:'과제',exams:'시험 점수',members:'교육생',settings:'설정'};
type Tab=keyof typeof TABS;
const courseDaysLabel=(days:string)=>days.length===COURSE_DAYS.length?'매일':days;
const TASK_FOR_TAB:Record<Tab,EducationTask>={
 timetable:'schedule',attendance:'attendance',assignments:'assignments',exams:'exams',members:'members',settings:'settings',
};
const TASK_LABELS:Record<EducationTask,string>={
 settings:'과정 설정',members:'교육생',schedule:'일정표',attendance:'출석',assignments:'과제',exams:'시험·점수',reports:'자료·집계',
};
export default function Education(){
 const {access}=useMember(),router=useRouter(),params=useSearchParams();
 const canManage=access.permissions.canManageCourses;
 const revokedCourseLink=!canManage&&!!params.get('course');
 const returnTarget=access.isAdmin?'/admin':'/activities';
 useEffect(()=>{if(revokedCourseLink)router.replace(returnTarget);},[revokedCourseLink,returnTarget,router]);
 if(canManage)return <Courses/>;
 if(revokedCourseLink)return <Loading>{access.isAdmin?'관리자로':'나의 교실로'} 돌아가는 중이에요.</Loading>;
 return <section className="panel"><h1>교육 과정 운영</h1><p>교육 운영을 맡은 관리자만 사용할 수 있어요.</p></section>;
}
function Courses(){
 const router=useRouter(),params=useSearchParams(),id=params.get('course')||'',tab=(Object.hasOwn(TABS,params.get('tab')||'')?params.get('tab'):'timetable') as Tab,week=params.get('week')||'',q=useQuery<{cohorts:Cohort[]}>('cohortList',{},!id),access=useQuery<EducationAccess>('educationAccess'),[telegram,setTelegram]=useState(false),[delegation,setDelegation]=useState(false);
 const navigate=(course:string,section:Tab='timetable',w='')=>{const p=new URLSearchParams();if(course)p.set('course',course);if(course&&section!=='timetable')p.set('tab',section);if(w)p.set('week',w);router.push('/admin/education'+(p.size?'?'+p.toString():''),{scroll:false});};
 const courses=q.data?.cohorts||[];
 const today=educationToday();
 const [notice,setNotice]=useState('');
 if(id)return <><AppToast message={notice} onDismiss={()=>setNotice('')}/><Course key={id} id={id} tab={tab} week={week} legacyReports={params.get('tab')==='reports'} onTab={value=>navigate(id,value,week)} onWeek={value=>navigate(id,tab,value)} onBack={()=>navigate('')} onRemoved={()=>{q.reload();navigate('');}}/></>;
 return <div className={styles.list}>
  <p className={styles.listNote}>담당 과정에서 지정된 업무를 관리할 수 있어요.</p>
  <div className={styles.listActions}>
   <button className={styles.listControl} onClick={()=>setTelegram(true)}>내 텔레그램 연결</button>
   {access.data?.owner&&<button className={styles.listControl} onClick={()=>setDelegation(true)}>교육·QR 담당자 지정</button>}
  </div>
  <ErrorNote message={access.error} retry={access.reload}/>
  <ErrorNote message={q.error} retry={q.reload}/>
  {q.loading?<Loading/>:q.data&&<>
   <h2 className={styles.listHeading}>교육 과정 {courses.length}개</h2>
   <div className={styles.courseList}>
    {courses.map(course=>{
     const phase=phaseOf(course,today);
     const recurring=[courseDaysLabel(course.days),course.startTime].filter(Boolean).join(' ');
     return <button className={styles.course} data-phase={phase} type="button" key={course.cohortId} onClick={()=>navigate(course.cohortId)}>
      <span className={styles.icon} aria-hidden="true">🎓</span>
      <span className={styles.body}>
       <span className={styles.title}><small>교육 과정</small>{course.title}</span>
       <span className={styles.meta}>
        <span>👥 교육생 {course.memberCount||0}명</span>
        {course.startDate&&<span>📅 {shortDate(course.startDate)}~{shortDate(course.endDate)}</span>}
        {recurring&&<span>🕘 {recurring}</span>}
        <span>{course.tgChat?'✈️ 텔레그램 연결':'⚠️ 텔레그램 미연결'}</span>
       </span>
       {(course.hostDept||course.managerName)&&<span className={styles.meta}>
        <span>🏢 {course.hostDept||'-'}</span>
        <span>👤 {course.managerName||'-'} {course.managerPhone}</span>
       </span>}
      </span>
      <span className={styles.phase} data-phase={phase}>{phaseText(course,today)}</span>
     </button>;
    })}
    {!courses.length&&<p className={styles.listNote}>아직 교육 과정이 없어요.</p>}
   </div>
  </>}
  {access.data?.owner&&<NewCourse onSaved={course=>{q.reload();setNotice('교육 과정을 만들었어요. 교육생을 넣어 주세요.');navigate(course,'members');}}/>}
  {telegram&&<EducationTelegram onClose={()=>setTelegram(false)}/>}
  {delegation&&<AttendanceDelegation onClose={()=>setDelegation(false)} onSaved={q.reload}/>}
 </div>;
}

function Course({id,tab,week,legacyReports,onTab,onWeek,onBack,onRemoved}:{
 id:string;tab:Tab;week:string;legacyReports:boolean;onTab:(t:Tab)=>void;onWeek:(w:string)=>void;onBack:()=>void;onRemoved:()=>void;
}){
 const q=useQuery<CourseDetail>('cohortDetail',{cohortId:id});
 const [memberView,setMemberView]=useState({search:'',limit:50});
 const [attendanceView,setAttendanceView]=useState({search:'',limit:50});
 const [assignmentView,setAssignmentView]=useState({search:'',limit:50});
 const [examView,setExamView]=useState({search:'',limit:50});
 const [delegation,setDelegation]=useState(false),[telegram,setTelegram]=useState(false);
 const [notice,setNotice]=useState('');
 const toast=<AppToast message={notice} onDismiss={()=>setNotice('')}/>;
 const data=q.data;
 if(!data)return <>{toast}<button className="secondary" onClick={onBack}>‹ 과정 목록</button><ErrorNote message={q.error} retry={q.reload}/>{q.loading?<Loading/>:null}</>;

 const course=data.cohort;
 const period=course.startDate?[shortDate(course.startDate),shortDate(course.endDate)].filter(Boolean).join('~'):'기간 미정';
 const hours=[course.startTime,course.endTime].filter(Boolean).join('~');
 const details=[`교육생 ${data.total}명`,period,[courseDaysLabel(course.days),hours].filter(Boolean).join(' '),
  course.tgChat?'✈️ 텔레그램 연결':'⚠️ 텔레그램 방 미연결'].filter(Boolean);
 return <>
  {toast}
  <ErrorNote message={q.error} retry={q.reload}/>
  <header className={styles.courseDetail}>
   <div className={styles.courseHeading}>
    <button className="secondary" onClick={onBack}>‹ 목록</button>
    <h2>🎓 {course.title}</h2>
    <span className={styles.phase} data-phase={phaseOf(course,data.today)}>{phaseText(course,data.today)}</span>
   </div>
   <p className="muted">{details.join(' · ')}</p>
   <Contact cohort={course}/>
   <p className="muted classic-course-tasks">맡은 업무: {data.permissions.map(permission=>TASK_LABELS[permission]).join(' · ')}</p>
   <div className={styles.courseActions}>
    <button className="secondary" onClick={()=>setTelegram(true)}>내 텔레그램 연결</button>
    {data.canDelegate?<button className="secondary" onClick={()=>setDelegation(true)}>담당자 지정</button>:null}
   </div>
   <CourseReports data={data} legacyOpen={legacyReports} onCloseLegacy={()=>onTab('timetable')}/>
   <nav className={styles.courseTabs} aria-label="교육 업무">
    {Object.entries(TABS).map(([key,label])=><button key={key} type="button" aria-current={tab===key?'page':undefined} onClick={()=>onTab(key as Tab)}>{label}</button>)}
   </nav>
  </header>
  {!data.permissions.includes(TASK_FOR_TAB[tab])?<p className="muted">이 항목은 조회만 할 수 있어요.</p>:null}
  <div className="panel">
   {tab==='timetable'?<CourseTimetable data={data} week={week} onWeek={onWeek} onSaved={q.reload} onNotice={setNotice}/>:null}
   {tab==='attendance'?<CourseAttendance data={data} onSaved={q.reload} onNotice={setNotice} view={attendanceView} onView={setAttendanceView}/>:null}
   {tab==='assignments'?<CourseAssignments data={data} onSaved={q.reload} onNotice={setNotice} view={assignmentView} onView={setAssignmentView}/>:null}
   {tab==='exams'?<CourseExams data={data} onSaved={q.reload} onNotice={setNotice} view={examView} onView={setExamView}/>:null}
   {tab==='members'?<CourseMembers data={data} onSaved={q.reload} view={memberView} onView={setMemberView}/>:null}
   {tab==='settings'?<CourseSettings key={course.createdAt+course.cohortId} value={course} owner={data.canDelegate} canEdit={data.permissions.includes('settings')} onSaved={(updated,message)=>{
    if(message)setNotice(message);
    if(updated)q.reload();
    else onRemoved();
   }}/>:null}
  </div>
  {telegram?<EducationTelegram onClose={()=>setTelegram(false)}/>:null}
  {delegation?<AttendanceDelegation scope={{type:'cohort',id,title:course.title}} onClose={()=>setDelegation(false)} onSaved={q.reload}/>:null}
 </>;
}
