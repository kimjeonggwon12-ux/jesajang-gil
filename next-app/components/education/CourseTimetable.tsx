'use client';
import {useCallback,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {afterCurrentDialogCloses} from '../../lib/use-dialog-history';
import {ErrorNote,Loading} from '../Ui';
import {courseWeeks,timetable,mondayOf,shortDate,weekday,addDays,SCHEDULE_KINDS,KIND_COLORS,type CourseDetail,type ScheduleItem} from '../../lib/education';
import {CourseError,DatesPicker,CourseSheet,ConfirmCourseAction,useEducationTask,type CourseAction} from './EducationUi';

import styles from './Education.module.css';
import {CourseBoardActions} from './CourseReports';
type TimetableData={items:ScheduleItem[];today:string};
export default function CourseTimetable({data:d,week:chosen,onWeek,onSaved,onNotice}:{data:CourseDetail;week:string;onWeek:(v:string)=>void;onSaved:()=>void;onNotice:(message:string)=>void}){
 const q=useQuery<TimetableData>('cohortTimetable',{cohortId:d.cohort.cohortId}),can=d.permissions.includes('schedule'),[edit,setEdit]=useState<ScheduleItem|null>(null),[bulk,setBulk]=useState(false),[copy,setCopy]=useState(false),[pending,setPending]=useState<CourseAction|null>(null);
 const [notice,setNotice]=useState('');
 const weeks=courseWeeks(d.cohort,q.data?.items||[],d.today),week=weeks.includes(chosen)?chosen:weeks.includes(mondayOf(d.today))?mondayOf(d.today):weeks[0],index=weeks.indexOf(week),grid=timetable(d.cohort,q.data?.items||[],week),items=(q.data?.items||[]).filter(i=>i.date>=week&&i.date<=addDays(week,6));
 const saved=(message='')=>{setEdit(null);setBulk(false);setCopy(false);setPending(null);setNotice(message);q.reload();onSaved();};
 const newItem=(date=week,start='')=>setEdit({itemId:'',date,start,end:'',title:'',sub:'',kind:''});
 const weekNo=d.cohort.startDate?Math.floor((Date.parse(week)-Date.parse(mondayOf(d.cohort.startDate)))/604800000)+1:index+1;
 const range=shortDate(week)+'~'+shortDate(addDays(week,6));
 const hasGrid=Boolean(grid.rows.length||grid.allDay.length);
 const tile=(item:ScheduleItem)=><button key={item.itemId} className={styles.lesson} disabled={!can} onClick={()=>setEdit(item)}>
  <b>{item.title}</b>{item.sub?<small>{item.sub}</small>:null}
 </button>;
 return <section className={styles.timetablePanel}>
  {notice?<p className={styles.courseNote} role="status">{notice}</p>:null}
  <ErrorNote message={q.error} retry={q.reload}/>
  {q.loading?<Loading/>:q.data?<>
   <h2 className={styles.reportHeading}>{d.cohort.title} 일정표<small>{weekNo}주차 · {range}</small></h2>
   {hasGrid?<CourseBoardActions data={d} kind="timetable" week={week}/>:null}
   <nav className={styles.weekBar} aria-label="교육 주차">
    <button aria-label="이전 주" disabled={index<=0} onClick={()=>onWeek(weeks[index-1])}>‹</button>
    <b>{weekNo}주차 · {range} <small>({index+1}/{weeks.length})</small></b>
    <button aria-label="다음 주" disabled={index>=weeks.length-1} onClick={()=>onWeek(weeks[index+1])}>›</button>
   </nav>
   {hasGrid?<div className={styles.resultTable}><table aria-label={d.cohort.title+' 일정표'}>
    <thead><tr><th className={styles.name}>시간</th>{grid.days.map(date=><th className={date===d.today?styles.todayDate:undefined} key={date}>{shortDate(date)} {weekday(date)}</th>)}</tr></thead>
    <tbody>{grid.allDay.length?<tr><th className={styles.name}>종일</th>{grid.days.map(date=><td key={date}>{grid.allDay.filter(item=>item.date===date).map(tile)}</td>)}</tr>:null}
     {grid.rows.map(row=><tr key={row.time}><th className={styles.name}>{row.time}{row.end?<small>~{row.end}</small>:null}</th>
      {row.cells.map((cell,i)=>cell?<td key={grid.days[i]} rowSpan={cell.span} style={cell.items.length===1?{background:KIND_COLORS[cell.items[0].kind],color:cell.items[0].kind==='시험'?'#b42318':undefined}:undefined}>
       {cell.items.length?cell.items.map(tile):can?<button className={styles.emptyLesson} aria-label={cell.date+' '+row.time+' 일정 추가'} onClick={()=>newItem(cell.date,row.time)}>+</button>:null}
      </td>:null)}
     </tr>)}</tbody>
   </table></div>:<p className={styles.courseNote}>이 주에는 등록된 일정이 없어요.</p>}
   {grid.memos.length?<aside className={styles.weekMemo}><b>이번 주 안내</b>{grid.memos.map(tile)}</aside>:null}
   {can?<><h3 className={styles.editHeading}>✏️ 입력 · 수정</h3><div className={styles.editActions}>
    <button className="primary" onClick={()=>newItem()}>+ 일정 추가</button>
    <button className="secondary" onClick={()=>setBulk(true)}>여러 줄로 등록</button>
    <button className="secondary" onClick={()=>{if(q.data?.items.length)setCopy(true);else setNotice('먼저 하루 일정을 등록해 주세요.');}}>하루 복사</button>
   </div><p className={styles.courseNote}>칸을 누르면 고치거나 지울 수 있고, 빈 칸(+)을 누르면 그 날·시간에 추가합니다. 색: {['시험','과제','실습','활동'].map(kind=><span style={{background:KIND_COLORS[kind],padding:'0 4px'}} key={kind}>{kind} </span>)}</p></>:null}
   <details><summary>이번 주 일정 목록 ({items.length})</summary>
    <label>교육 주<select value={week} onChange={e=>onWeek(e.target.value)}>{weeks.map(w=><option key={w} value={w}>{shortDate(w)}~{shortDate(addDays(w,6))}</option>)}</select></label>
    {items.map(it=><div key={it.itemId} className="edu-schedule-line"><span>{shortDate(it.date)} {it.start}{it.end?'~'+it.end:''}</span>{tile(it)}
     {can?<button className="text-button" onClick={()=>setPending({title:'일정 삭제',description:shortDate(it.date)+' '+it.title+' 일정을 지웁니다. 이 삭제는 되돌릴 수 없어요.',action:'cohortDeleteItem',body:{cohortId:d.cohort.cohortId,itemId:it.itemId},button:'확인하고 삭제'})}>삭제</button>:null}
    </div>)}
   </details>
  </>:null}
 {edit?<ScheduleEditor data={d} item={edit} onClose={()=>setEdit(null)} onSaved={(date,message)=>{
  const targetWeek=mondayOf(date);
  if(targetWeek!==week)afterCurrentDialogCloses(()=>onWeek(targetWeek));
  saved();
  onNotice(message);
 }}/>:null}{bulk?<ScheduleImport data={d} onClose={()=>setBulk(false)} onSaved={saved}/>:null}{copy?<ScheduleCopy data={d} items={q.data?.items||[]} onClose={()=>setCopy(false)} onSaved={saved}/>:null}{pending?<ConfirmCourseAction value={pending} onClose={()=>setPending(null)} onSaved={saved}/>:null}</section>;
}
type FormProps={data:CourseDetail;onClose:()=>void};
function ScheduleEditor({data,item,onClose,onSaved}:FormProps&{item:ScheduleItem;onSaved:(date:string,message:string)=>void}){
 const {request}=useMember(),task=useEducationTask(),[form,setForm]=useState({...item});
 const {setError}=task;
 const dismissError=useCallback(()=>setError(''),[setError]);
 const [confirmDelete,setConfirmDelete]=useState(false);
 function put(key:keyof ScheduleItem,value:string){setForm(current=>({...current,[key]:value}));}
 function save(){
  void task.run(async()=>{
   await request('cohortSaveItem',{cohortId:data.cohort.cohortId,item:form});
   if(task.active())onSaved(form.date,item.itemId?'고쳤어요.':'추가했어요.');
  });
 }
 function remove(){
  if(!confirmDelete){setConfirmDelete(true);return;}
  void task.run(async()=>{
   await request('cohortDeleteItem',{cohortId:data.cohort.cohortId,itemId:item.itemId});
   if(task.active())onSaved(item.date,'지웠어요.');
  });
 }
 return <CourseSheet title={item.itemId?'일정 고치기':'일정 추가'} busy={task.busy} onClose={onClose}>
  <CourseError message={task.error} onDismiss={dismissError}/>
  <form onSubmit={event=>{event.preventDefault();save();}}><fieldset disabled={task.busy}>
   <label>날짜<input type="date" required value={form.date} onChange={e=>put('date',e.target.value)}/></label>
   <div className={styles.courseContacts}>
    <label>시작(비우면 종일)<input type="time" value={form.start} onChange={e=>put('start',e.target.value)}/></label>
    <label>끝<input type="time" value={form.end} onChange={e=>put('end',e.target.value)}/></label>
   </div>
   <label>제목<input required maxLength={80} placeholder="예: 사명 정신 교육" value={form.title} onChange={e=>put('title',e.target.value)}/></label>
   <label>설명 · 강사<input maxLength={120} placeholder="예: 담당 강사" value={form.sub} onChange={e=>put('sub',e.target.value)}/></label>
   <label>종류<select value={form.kind} onChange={e=>put('kind',e.target.value)}>
    <option value="">(제목으로 자동)</option>{SCHEDULE_KINDS.map(k=><option key={k}>{k}</option>)}
   </select></label>
   <div className={styles.editActions}>
    <button className="primary">{task.busy?'저장 중…':item.itemId?'저장':'추가'}</button>
    {item.itemId?<button type="button" className={styles.warningButton} onClick={remove}>{confirmDelete?'한 번 더 누르면 지웁니다':'지우기'}</button>:null}
   </div>
  </fieldset></form>
 </CourseSheet>;
}

type ImportResult={items:ScheduleItem[];bad:string[]};
function ScheduleImport({data,onClose,onSaved}:FormProps&{onSaved:(note:string)=>void}){
 const {request}=useMember(),task=useEducationTask();
 const [text,setText]=useState(''),[replace,setReplace]=useState(false);
 const [preview,setPreview]=useState<(ImportResult&{text:string})|null>(null),[showAll,setShowAll]=useState(false);
 const current=preview?.text===text?preview:null;
 const cohortId=data.cohort.cohortId;
 function inspect(){
  void task.run(async()=>{
   const response=await request<ImportResult>('cohortImportTimetable',{cohortId,text,preview:true});
   if(task.active()){setPreview({...response,text});setShowAll(false);}
  });
 }
 function save(){
  if(replace&&!current){task.setError('바꿀 일정을 먼저 미리 보세요.');return;}
  void task.run(async()=>{
   const result=await request<{added:number;bad:string[]}>('cohortImportTimetable',{cohortId,text,replace});
   if(task.active())onSaved('일정 '+result.added+'개를 등록했어요'+(result.bad.length?' · 못 읽은 줄 '+result.bad.length+'개':''));
  });
 }
 return <CourseSheet title="여러 줄로 일정 등록" onClose={onClose} busy={task.busy}>
  <fieldset disabled={task.busy}>
   <p className={styles.courseNote}>한 줄에 하나: <b>날짜 시간 제목 | 강사·설명 #종류</b><br/>날짜만 쓴 줄은 아래 줄들의 날짜가 됩니다. 시간이 없으면 종일, “#주간메모”는 주간 안내 칸으로 갑니다.</p>
   <textarea aria-label="일정 내용" rows={12} value={text} onChange={event=>setText(event.target.value)} placeholder={'10/12(월)\n08:45 입실, 교육 준비 #기타\n09:00~10:00 성구 시험 | 담당 강사 #시험'}/>
   <label className={styles.sheetCheck}><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>글에 나온 날짜의 기존 일정은 지우고 새로 넣기</label>
   {current?<div aria-live="polite">
    <p className={styles.courseNote}>읽은 일정 {current.items.length}개{current.bad.length?' · 날짜를 몰라 못 읽은 줄 '+current.bad.length+'개: '+current.bad.join(' / '):''}</p>
    {(showAll?current.items:current.items.slice(0,40)).map((item,index)=><div key={index} className={styles.importLine}>
     <b>{shortDate(item.date)}({weekday(item.date)}) {item.start}{item.end?'~'+item.end:''}</b> {item.title} <small>{item.sub} · {item.kind}</small>
    </div>)}
    {!showAll&&current.items.length>40?<button type="button" className="secondary" onClick={()=>setShowAll(true)}>나머지 {current.items.length-40}개 보기</button>:null}
   </div>:null}
   <ErrorNote message={task.error}/>
   <div className={styles.editActions}>
    <button className="secondary" onClick={inspect}>미리 보기</button>
    <button className="primary" onClick={save} disabled={Boolean(current&&!current.items.length)}>{task.busy?'처리 중…':'등록'}</button>
   </div>
  </fieldset>
 </CourseSheet>;
}

function ScheduleCopy({data,items,onClose,onSaved}:FormProps&{items:ScheduleItem[];onSaved:(note:string)=>void}){
 const {request}=useMember(),task=useEducationTask();
 const dates=[...new Set(items.map(item=>item.date))].sort();
 const [from,setFrom]=useState(dates[0]||''),[to,setTo]=useState<string[]>([]);
 const destinations=to.filter(date=>date!==from);
 function submit(){
  if(!destinations.length){task.setError('복사할 날과 다른 붙일 날을 골라 주세요.');return;}
  void task.run(async()=>{
   await request('cohortCopyDay',{cohortId:data.cohort.cohortId,from,to:destinations});
   if(task.active())onSaved(destinations.length+'일에 복사했어요.');
  });
 }
 return <CourseSheet title="하루 일정 복사" onClose={onClose} busy={task.busy}>
  <form onSubmit={event=>{event.preventDefault();submit();}}><fieldset disabled={task.busy}>
   <label>복사할 날<select value={from} onChange={event=>setFrom(event.target.value)}>
    {dates.map(date=><option key={date} value={date}>{shortDate(date)} {weekday(date)}</option>)}
   </select></label>
   <DatesPicker cohort={data.cohort} today={data.today} value={to} onChange={setTo} label="붙일 날(여러 날 고르기)"/>
   {destinations.length?<p className={styles.courseNote}>선택한 날의 기존 일정에 추가됩니다. 같은 날짜에 다시 복사하면 중복될 수 있어요.</p>:null}
   <ErrorNote message={task.error}/><div className={styles.editActions}><button className="primary">{task.busy?'복사 중…':'복사'}</button></div>
  </fieldset></form>
 </CourseSheet>;
}
