'use client';
import {useCallback,useId,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {CourseError,DatesPicker,DaysPicker,useEducationTask} from './EducationUi';
import type {Assignment,CourseDetail,Exam} from '../../lib/education';
import styles from './Education.module.css';

type Kind='assignment'|'exam';
type Routine=Assignment|Exam;
type Props={data:CourseDetail;kind:Kind;onSaved:()=>void;onNotice:(message:string)=>void;onSubmissions?:(value:Assignment)=>void};

export default function CourseRoutines({data,kind,onSaved,onNotice,onSubmissions}:Props){
 const assignment=kind==='assignment',label=assignment?'과제':'시험',canEdit=data.permissions.includes(assignment?'assignments':'exams');
 const items:Routine[]=assignment?[...data.assignments].sort((a,b)=>Number(b.status==='열림')-Number(a.status==='열림')):data.examRoutines;
 const [edit,setEdit]=useState<Routine|null>(null),[revision,reset]=useState(0);
 const [warning,setWarning]=useState(''),armed=useRef({id:'',at:0}),form=useRef<HTMLDivElement>(null);
 const {request}=useMember(),task=useEducationTask();
 const {setError}=task;
 const dismissError=useCallback(()=>setError(''),[setError]);
 function saved(){setEdit(null);reset(i=>i+1);armed.current={id:'',at:0};setWarning('');onSaved();}
 function select(item:Routine){
  setEdit(item);reset(i=>i+1);armed.current={id:'',at:0};setWarning('');
  form.current?.scrollIntoView({block:'start',behavior:'smooth'});
 }
 function change(item:Routine,status:string){
  if(status==='삭제'&&'assignmentId' in item){
   if(armed.current.id!==item.assignmentId||Date.now()-armed.current.at>=4000){
    armed.current={id:item.assignmentId,at:Date.now()};setWarning("'"+item.title+"' 과제를 지우려면 한 번 더 누르세요.");return;
   }
  }
  armed.current={id:'',at:0};setWarning('');
  void task.run(async()=>{
   await request(assignment?'cohortSaveAssignment':'cohortSaveExam',{cohortId:data.cohort.cohortId,[kind]:{...item,status}});
   if(task.active())saved();
  });
 }
 return <section>
  <h3 className={styles.editHeading}>✏️ 입력 · 수정</h3>
  {!assignment&&<div className={styles.routineGuide}><b>점수 올리기(앱에서 연결한 이 과정의 시험 담당자)</b> — 올릴 때마다 위 표와 방의 순위표(이미지)가 바로 바뀝니다.<br/>점수 계시록 홍길동 85 김영희 90<br/>여러 줄도 됩니다. 첫 줄에 “점수 계시록”, 다음 줄부터 “홍길동 85”<br/>지난날 점수는 “점수 계시록 10/15 홍길동 85”<br/><b>여러 날을 표로</b> 올릴 때는 첫 줄에 “점수 과목”, 둘째 줄에 날짜 “10.12 / 14/15/16”, 다음 줄부터 “1. 홍길동 80/ 90/ 미/ 100”을 입력하세요. 미는 미응시이며 과목이 하나면 과목을 빼도 됩니다.</div>}
  <h3 className={styles.routineHeading}>{label} 루틴 {items.length}개</h3>
  {items.map(item=>{
   const a='assignmentId' in item?item:null,open=item.status==='열림',name='title' in item?item.title:item.subject;
   const controls=<div className={styles.routineActions}>
    {a&&<button type="button" disabled={!canEdit||task.busy} onClick={()=>onSubmissions?.(a)}>{a.repeat==='한번'?'제출 보기':'오늘 제출 보기'}</button>}
    <button type="button" disabled={!canEdit||task.busy} onClick={()=>select(item)}>고치기</button>
    <button type="button" disabled={!canEdit||task.busy} onClick={()=>change(item,open?'닫힘':'열림')}>{a?(open?'마감':'다시 열기'):(open?'끝내기':'다시')}</button>
    {a&&<button type="button" className={styles.routineDelete} disabled={!canEdit||task.busy} onClick={()=>change(item,'삭제')}>🗑 지우기</button>}
   </div>;
   return <article key={'assignmentId' in item?item.assignmentId:item.examId} className={styles.routineCard} data-kind={kind}>
    <div className={styles.routineSummary}><div className={styles.routineTitle}><b>{name}</b>{a&&<span data-closed={!open}>{open?'진행':'마감'}</span>}</div>
     <div className={styles.courseNote}>{'repeatText' in item?<>{item.repeatText}{item.dayCount>1?' · 지금까지 '+item.dayCount+'일':''} · 누적 {item.doneAll}/{item.expectAll||data.total}건</>:item.examText}</div>
     {a?.guide&&<div className={styles.routineDescription}>{a.guide}</div>}</div>
    {controls}
   </article>;
  })}
  {!items.length&&<p className={styles.courseNote}>{assignment?'아직 과제가 없어요.':'아직 시험 루틴이 없어요.'}</p>}
  {warning&&<p role="status" className={styles.courseNote}>{warning}</p>}
  <CourseError message={task.error} onDismiss={dismissError}/>
  <div ref={form} className={styles.routineEditor}><RoutineForm key={revision} data={data} kind={kind} value={edit} readOnly={!canEdit} busy={task.busy} onError={setError}
    save={(fields)=>task.run(async()=>{
     await request(assignment?'cohortSaveAssignment':'cohortSaveExam',{cohortId:data.cohort.cohortId,[kind]:fields});
     if(task.active()){
      onNotice(edit?label+(assignment?'를':'을')+' 고쳤어요.':label+' 루틴을 만들었어요.');
      saved();
     }
    })}/></div>
 </section>;
}

function RoutineForm({data,kind,value,readOnly,busy,save,onError}:{
 data:CourseDetail;kind:Kind;value:Routine|null;readOnly:boolean;busy:boolean;save:(fields:Record<string,unknown>)=>Promise<void>;onError:(message:string)=>void
}){
 const assignment=kind==='assignment',label=assignment?'과제':'시험',a=value&&'assignmentId' in value?value:null,e=value&&'examId' in value?value:null;
 const original=a?.title||e?.subject||'',group=useId();
 const [title,setTitle]=useState(original),[guide,setGuide]=useState(a?.guide||''),[time,setTime]=useState(value?.dueTime||'');
 const initialMode=!value?'week':a?(a.repeat==='날짜'?'dates':a.repeat==='한번'?'once':'week'):e?.dates?'dates':e?.days?'week':'once';
 const [mode,setMode]=useState(initialMode),[days,setDays]=useState(!value||a?.repeat==='매일'?'월화수목금토일':value.days||'');
 const [dates,setDates]=useState((value?.dates||'').split(',').filter(Boolean)),[once,setOnce]=useState(a?.due||e?.date||'');
 function submit(){
  const problem=mode==='week'&&!days?'요일을 하나 이상 골라 주세요.':!assignment&&mode==='dates'&&!dates.length?'날짜를 하나 이상 골라 주세요.':'';
  if(problem){onError(problem);return;}
  const fields={status:value?.status||'열림',dueTime:time,days:mode==='week'?days:'',dates:mode==='dates'?dates.join(','):''};
  void save(assignment?{...fields,assignmentId:a?.assignmentId||'',title,guide,repeat:mode==='dates'?'날짜':mode==='once'?'한번':days.length===7?'매일':'요일',due:mode==='once'?once:''}
   :{...fields,examId:e?.examId||'',subject:title,date:mode==='once'?once:''});
 }
 return <form className={styles.attendanceRoutine} onSubmit={event=>{event.preventDefault();submit();}}>
  <h3 className={styles.routineHeading}>{value?label+' 고치기 — '+original:'새 '+label+' 루틴'}</h3>
  <fieldset disabled={readOnly||busy}>
   <label className={styles.routineField}>{assignment?'과제 이름':'과목'}<input required maxLength={assignment?80:40} placeholder={assignment?'예: 천국 가는 항해자':'예: 계시록'} value={title} onChange={event=>setTitle(event.target.value)}/></label>
   {assignment&&<label className={styles.routineField}>설명(선택)<textarea aria-label="설명(선택)" rows={2} maxLength={1000} value={guide} onChange={event=>setGuide(event.target.value)}/></label>}
   <div role="radiogroup" aria-label="반복 방식" className={styles.routineModes}>
    {Object.entries({week:'요일마다',dates:'날짜 고르기',once:'한 번만'}).map(([key,text])=><label key={key}>
     <input type="radio" name={group} checked={mode===key} onChange={()=>{onError('');setMode(key);}}/>{text}</label>)}
   </div>
   {mode==='week'?<DaysPicker label={assignment?'내는 요일':'시험 요일'} value={days} onChange={setDays}/>:mode==='dates'?
    <DatesPicker cohort={data.cohort} today={data.today} value={dates} onChange={setDates} label={assignment?'내는 날짜':'시험 날짜'}/>:
    <label className={styles.routineField}>날짜<input type="date" required={!assignment} value={once} onChange={event=>setOnce(event.target.value)}/></label>}
   <label className={styles.routineField}>{assignment?'마감 시각(비우면 자정)':'점수 입력 마감(비우면 자정)'}<input type="time" value={time} onChange={event=>setTime(event.target.value)}/></label>
   <p className={styles.courseNote}>{assignment?<>마감 시각이 지나면 그날 제출·미제출 명단이 텔레그램 방으로 갑니다. 교육생은 방에 <b>제출 [과제 낱말] 내용</b>으로 냅니다(예: 제출 항해자 …).</>:'마감 시각이 지나면 그날 점수 순위·평균·미입력 명단과 누적 순위표가 텔레그램 방으로 갑니다.'}</p>
   <div className={styles.editActions}><button className="primary" type="submit">{busy?'저장 중…':label+' 루틴 저장'}</button></div>
  </fieldset>
 </form>;
}
