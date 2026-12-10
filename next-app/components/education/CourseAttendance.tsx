'use client';

import {useCallback,useEffect,useState} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,Modal,ErrorNote} from '../Ui';
import AttendanceQr from '../attendance/AttendanceQr';
import {attendanceColumns,shortDate,weekday,type CourseDetail,type EducationTableView} from '../../lib/education';
import type {AdminMeeting} from '../../lib/attendance-admin';
import {CourseSheet,DaysPicker,ConfirmCourseAction,useEducationTask,type CourseAction} from './EducationUi';
import CourseReportHeading from './CourseReportHeading';
import {CourseBoardActions} from './CourseReports';
import styles from './Education.module.css';

type Cell={date:string;memberId:string;name:string;value:string|null};
type Props={data:CourseDetail;onSaved:()=>void;onNotice:(message:string)=>void;view:EducationTableView;onView:(v:EducationTableView)=>void};

export default function CourseAttendance({data:d,onSaved,onNotice,view,onView}:Props){
 const can=d.permissions.includes('attendance'),{request}=useMember(),task=useEducationTask();
 const [edit,setEdit]=useState<Cell|null>(null),[direct,setDirect]=useState(false),[qr,setQr]=useState(false);
 const [armed,setArmed]=useState<{date:string;at:number}|null>(null),[absenceLimit,setAbsenceLimit]=useState(50);
 const cols=attendanceColumns(d.sheet,d.today),{search,limit}=view;
 const rows=d.sheet.rows.filter(r=>(r.name+' '+r.church+' '+r.memberId).includes(search.trim()));
 const present=d.todayMeetings.reduce((n,m)=>n+(m.count||0),0);
 const future=d.meetings.filter(m=>m.date>d.today);
 const courseQr:AdminMeeting={meetingId:d.cohort.cohortId,title:d.cohort.title+' 출석',date:d.today,start:d.cohort.startTime,end:d.cohort.endTime,place:'',org:'전체',district:'',questions:[],openBefore:30,slots:[],count:present,createdAt:'',cohortId:d.cohort.cohortId,seriesId:'',opensAt:'',closesAt:'',permissions:['attendance']};
 useEffect(()=>{
  if(!armed)return;
  const timer=window.setTimeout(()=>setArmed(null),4000);
  return ()=>window.clearTimeout(timer);
 },[armed]);
 function allPresent(date:string){
  const now=Date.now();
  if(armed?.date!==date||now-armed.at>=4000){
   setArmed({date,at:now});
   onNotice(`${shortDate(date)} 전원 출석으로 넣을까요? 날짜를 한 번 더 누르면 넣습니다.`);
   return;
  }
  setArmed(null);
  onNotice('');
  void task.run(async()=>{
   await request('cohortSetAttendance',{cohortId:d.cohort.cohortId,date,memberIds:d.sheet.rows.map(r=>r.memberId),status:'출석'});
   if(task.active()){
    onNotice(`${shortDate(date)} 전원 출석으로 넣었어요.`);
    onSaved();
   }
  });
 }
 function saved(){setEdit(null);setDirect(false);onSaved();}
 return <section>
  <CourseReportHeading course={d.cohort.title} title="출석부" description="교육생 × 교육 날 · ○ 출석 · 지각 · ◐ 부분 결석 · × 결석"
   today={[{label:'오늘 출석',value:d.todayMeetings.length?`${present}/${d.total}명`:'교육 없음'},{label:'지난 교육',value:d.heldCount+'회'},{label:'앞으로',value:future.length+'회'}]}/>
  <CourseBoardActions data={d} kind="attend"/>
  {cols.length?<><p className={styles.courseNote}>{can?'칸을 누르면 출석·지각·부분 결석·결석으로 바꾸고, 날짜를 두 번 누르면 그날 전원 출석으로 넣습니다.':'○ 출석 · 지각 · ◐ 부분 결석 · × 결석'}</p>
   <details open={d.sheet.rows.length>50||!!search||undefined}><summary>교육생 검색</summary><label>이름·소속<input type="search" value={search} onChange={e=>onView({search:e.target.value,limit:50})}/></label></details>
   <ErrorNote message={task.error}/>
   <div className={styles.resultTable}><table><thead><tr><th className={styles.name} scope="col">이름</th>{cols.map(({date})=>
    <th key={date} scope="col" className={date===d.today?styles.todayDate:undefined}>{can?
     <button aria-label={date+' 전원 출석 입력'} disabled={!d.sheet.rows.length||task.busy} onClick={()=>allPresent(date)}>{shortDate(date)}<br/>{weekday(date)}</button>:
     <>{shortDate(date)}<br/>{weekday(date)}</>}</th>)}<th scope="col">합계</th></tr></thead>
    <tbody>{rows.slice(0,limit).map(r=><tr key={r.memberId}>
     <th scope="row" className={styles.name}>{r.seq?r.seq+'. ':''}{r.name}<small>{r.church}</small></th>
     {cols.map(({date,index})=>{
      const value=r.attend[index];
      const mark=value==null?'':value==='출석'?'present':value.includes('지각')?'late':value?'partial':'absent';
      const label=mark==='present'?'○':mark==='absent'?'×':mark==='late'?<>{value?.replace(' 지각','')}<br/>지각</>:mark==='partial'?<>◐<br/>{value}</>:null;
      return <td key={date} data-mark={mark}>{can?<button aria-label={r.name+' '+date+' 출석 수정'} disabled={task.busy} onClick={()=>{setArmed(null);onNotice('');setEdit({date,memberId:r.memberId,name:r.name,value});}}>{label}</button>:label}</td>;
     })}<td><b>{r.attended}/{r.held}</b></td></tr>)}</tbody>
    <tfoot><tr><th className={styles.name}>인원</th>{cols.map(({date,index})=><td key={date}><b>{d.sheet.rows.filter(r=>r.attend[index]).length}</b>/{d.sheet.rows.length}</td>)}<td/></tr></tfoot>
   </table></div>
   {rows.length>limit?<button className="secondary" onClick={()=>onView({...view,limit:limit+50})}>교육생 더 보기 ({limit}/{rows.length})</button>:null}
   <h3 className={styles.attendanceHeading}>결석 · 빠진 교육 <small>(일정표 기준)</small></h3>
   {d.sheet.absences.length?d.sheet.absences.slice(0,absenceLimit).map((a,i)=><div key={i} className={styles.absenceLine}>
    <b>{shortDate(a.date)}({weekday(a.date)}) {a.name}</b> <small>{a.church} · {a.type}{a.type==='결석'?'':' · '+a.text}</small>
    <div>{a.missed?'빠진 교육: '+a.missed:'(그 시간에 일정표 교육 없음)'}</div></div>):<p className={styles.courseNote}>빠진 사람이 없어요. 🎉</p>}
   {d.sheet.absences.length>absenceLimit?<button className="secondary" onClick={()=>setAbsenceLimit(n=>n+50)}>결석 기록 더 보기</button>:null}
  </>:<p className={styles.courseNote}>아직 지난 교육 날이 없어요. 아래에서 출석 루틴을 저장하면 교육 날마다 여기에 쌓입니다.</p>}
  {future.length?<p className={styles.courseNote}>다음 교육: {future.slice(0,5).map(m=>shortDate(m.date)).join(', ')}{future.length>5?' 외 '+(future.length-5)+'회':''}</p>:null}
  <h3 className={styles.editHeading}>✏️ 입력 · 수정</h3>
  <AttendanceRoutine data={d} onSaved={onSaved} onQr={()=>setQr(true)}/>
  <MeetingControls data={d} onSaved={onSaved} onDirect={()=>setDirect(true)}/>
  {edit?<CellEditor cell={edit} courseId={d.cohort.cohortId} onClose={()=>setEdit(null)} onSaved={()=>{onNotice('바꿨어요.');saved();}}/>:null}
  {direct?<AttendanceEditor data={d} onClose={()=>setDirect(false)} onSaved={saved}/>:null}
  {qr?<AttendanceQr entry={courseQr} onClose={()=>setQr(false)}/>:null}
 </section>;
}

function CellEditor({cell,courseId,onClose,onSaved}:{cell:Cell;courseId:string;onClose:()=>void;onSaved:()=>void}){
 const {request}=useMember(),task=useEducationTask();
 const [arrived,setArrived]=useState(''),[missed,setMissed]=useState('');
 const {error,setError}=task;
 const dismissError=useCallback(()=>setError(''),[setError]);
 function save(status:string,note=''){
  void task.run(async()=>{
   await request('cohortSetAttendance',{cohortId:courseId,date:cell.date,targetId:cell.memberId,status,note});
   if(task.active())onSaved();
  });
 }
 return <CourseSheet title={cell.name+' · '+shortDate(cell.date)+'('+weekday(cell.date)+')'} busy={task.busy} onClose={onClose}>
  <AppToast message={error} error onDismiss={dismissError}/>
  <p className={styles.courseNote}>지금: {cell.value||'결석'}</p>
  <fieldset className={styles.attendanceCell} disabled={task.busy}><div className={styles.editActions}>
   <button className="primary" onClick={()=>save('출석')}>출석</button><button className={styles.warningButton} onClick={()=>save('결석')}>결석</button>
  </div>
  <label>지각 — 온 시각<input type="time" value={arrived} onChange={e=>setArrived(e.target.value)}/></label>
  <div className={styles.editActions}><button className="secondary" onClick={()=>save('지각',arrived)}>지각으로</button></div>
  <label>부분 결석 — 빠진 시간<input value={missed} maxLength={40} onChange={e=>setMissed(e.target.value)} placeholder="예: 15:00부터 결석  /  09:00~17:00 결석"/></label>
  <div className={styles.absencePresets}>{['13:00부터 결석','15:00부터 결석','16:00부터 결석'].map(t=><button key={t} type="button" onClick={()=>setMissed(t)}>{t}</button>)}</div>
  <div className={styles.editActions}><button className="secondary" onClick={()=>save('부분',missed)}>부분 결석으로</button></div></fieldset>
 </CourseSheet>;
}

function AttendanceRoutine({data:d,onSaved,onQr}:{data:CourseDetail;onSaved:()=>void;onQr:()=>void}){
 const {request}=useMember(),task=useEducationTask(),c=d.cohort;
 const can=d.permissions.includes('attendance'),settings=can&&d.permissions.includes('settings');
 const [form,setForm]=useState({days:c.days,startTime:c.startTime,endTime:c.endTime,startDate:c.startDate,endDate:c.endDate});
 function generate(){
  void task.run(async()=>{
   if(settings){
    if(!form.days)throw Error('교육 요일을 골라 주세요.');
    if(!form.startDate||!form.endDate)throw Error('교육 시작일과 끝날을 넣어 주세요.');
    if(!form.startTime||!form.endTime)throw Error('시작·끝 시각을 넣어 주세요.');
    await request('cohortSave',{cohort:{...c,...form}});
    if(!task.active())return;
   }
   await request('cohortMakeSchedule',{cohortId:c.cohortId});
   if(task.active())onSaved();
  });
 }
 return <div className={styles.attendanceRoutine}><h3 className={styles.attendanceHeading}>출석 루틴</h3>
  <p className={styles.courseNote}>교육 요일과 정기 시간을 정하고 [루틴 저장 · 일정 만들기]를 누르면 기간 안의 교육 날마다 출석 모임이 생깁니다. 끝나고 10분 뒤 출석 결과와 출석표가 텔레그램 방으로 갑니다.</p>
  <fieldset className={styles.newCourseForm} disabled={!settings||task.busy}><DaysPicker value={form.days} onChange={days=>setForm({...form,days})}/>
   <div className={styles.courseContacts}><label>시작 시각<input type="time" value={form.startTime} onChange={e=>setForm({...form,startTime:e.target.value})}/></label>
    <label>끝 시각<input type="time" value={form.endTime} onChange={e=>setForm({...form,endTime:e.target.value})}/></label></div>
   <div className={styles.courseContacts}><label>교육 시작일<input type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></label>
    <label>교육 끝날<input type="date" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></label></div>
  </fieldset>
  <div className={styles.editActions}><button className="primary" disabled={!can||task.busy} onClick={generate}>{!can||settings?'루틴 저장 · 일정 만들기':'저장된 설정으로 일정 맞추기'}</button>
   <button className="secondary" disabled={!can} onClick={onQr}>출석 QR 띄우기</button></div>
  <p className={styles.courseNote}>출석 QR은 교육 기간 내내 하나입니다. 인쇄해 두거나 화면에 띄우면, 찍는 날의 출석 모임으로 들어갑니다.</p>
  <ErrorNote message={task.error}/>
 </div>;
}

function MeetingControls({data:d,onSaved,onDirect}:{data:CourseDetail;onSaved:()=>void;onDirect:()=>void}){
 const {request}=useMember(),task=useEducationTask(),can=d.permissions.includes('attendance');
 const [meeting,setMeeting]=useState({date:'',title:'',start:'',end:'',place:''});
 const [selected,setSelected]=useState(d.freeMeetings[0]?.meetingId||'');
 const [pending,setPending]=useState<CourseAction|null>(null);
 function link(meetingId:string,on:boolean){
  const m=(on?d.freeMeetings:d.meetings).find(item=>item.meetingId===meetingId);
  if(m)setPending({title:on?'기존 모임 연결':'모임 연결 해제',description:on?m.title+' 모임과 출석 기록을 이 교육의 집계에 포함합니다.':m.title+' 모임과 출석 기록은 남고 이 과정의 집계에서 빠집니다.',action:'cohortLinkMeeting',body:{cohortId:d.cohort.cohortId,meetingId,on}});
 }
 function create(){
  void task.run(async()=>{
   await request('cohortCreateMeeting',{cohortId:d.cohort.cohortId,meeting});
   if(task.active())onSaved();
  });
 }
 return <div className={styles.settingsPanel}>
  <details><summary>보충·특별 출석 모임 하나 추가 / 기존 모임 연결</summary>
   <div className={styles.newCourseForm}><fieldset disabled={!can||task.busy}>
    <div className={styles.courseContacts}><label>날짜<input type="date" value={meeting.date} onChange={e=>setMeeting({...meeting,date:e.target.value})}/></label>
     <label>모임 이름(비우면 자동)<input value={meeting.title} maxLength={80} onChange={e=>setMeeting({...meeting,title:e.target.value})}/></label></div>
    <div className={styles.courseContacts}><label>시작<input type="time" value={meeting.start} onChange={e=>setMeeting({...meeting,start:e.target.value})}/></label>
     <label>끝<input type="time" value={meeting.end} onChange={e=>setMeeting({...meeting,end:e.target.value})}/></label></div>
    <details><summary>장소</summary><label>장소<input value={meeting.place} maxLength={80} onChange={e=>setMeeting({...meeting,place:e.target.value})}/></label></details>
    <div className={styles.editActions}><button className="secondary" onClick={create}>모임 추가</button></div>
   </fieldset>
   {can&&d.canDelegate&&d.freeMeetings.length?<><label>이미 만든 모임 연결<select value={selected} onChange={e=>setSelected(e.target.value)}>{d.freeMeetings.map(m=><option key={m.meetingId} value={m.meetingId}>{shortDate(m.date)} {m.title}</option>)}</select></label>
    <div className={styles.editActions}><button className="secondary" onClick={()=>link(selected,true)}>연결</button></div></>:null}
   <ErrorNote message={task.error}/></div>
  </details>
  {can?<details className={styles.courseExtras}><summary>다른 날짜 출석 입력</summary><button className="secondary" onClick={onDirect}>출석 직접 입력</button></details>:null}
  <details><summary>연결된 출석 모임 ({d.meetings.length})</summary>{d.meetings.map(m=><p key={m.meetingId}>{m.date} {m.start}~{m.end} · {m.title} · {m.status} {can&&d.canDelegate?<button className="text-button" onClick={()=>link(m.meetingId,false)}>연결 해제</button>:null}</p>)}</details>
  {pending?<ConfirmCourseAction value={pending} onClose={()=>setPending(null)} onSaved={()=>{setPending(null);onSaved();}}/>:null}
 </div>;
}

function AttendanceEditor({data:d,onClose,onSaved}:{data:CourseDetail;onClose:()=>void;onSaved:()=>void}){
 const {request}=useMember(),task=useEducationTask();
 const [date,setDate]=useState(d.today),[selected,setSelected]=useState(''),[status,setStatus]=useState('출석');
 const [note,setNote]=useState(''),[confirmed,setConfirmed]=useState(false);
 const memberIds=selected==='all'?d.sheet.rows.map(r=>r.memberId):selected?[selected]:[];
 function submit(event:React.FormEvent){
  event.preventDefault();
  if(!memberIds.length){task.setError('교육생을 골라 주세요.');return;}
  if(!confirmed){setConfirmed(true);return;}
  void task.run(async()=>{
   await request('cohortSetAttendance',{cohortId:d.cohort.cohortId,date,memberIds,status,note});
   if(task.active())onSaved();
  });
 }
 return <Modal title="교육 출석 입력" busy={task.busy} onClose={onClose}>
  <form className="edu-form" onSubmit={submit}><fieldset disabled={task.busy} onChange={()=>setConfirmed(false)}>
   <label>출석 날짜<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
   <label>교육생<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">교육생 선택</option>
    <option value="all">교육생 전원</option>{d.members.map(m=><option key={m.memberId} value={m.memberId}>{m.seq}. {m.church} {m.name}</option>)}</select></label>
   <label>출석 상태<select value={status} onChange={e=>{setStatus(e.target.value);setNote('');}}>{['출석','지각','부분','결석'].map(v=><option key={v}>{v}</option>)}</select></label>
   {status==='지각'?<label>도착 시각<input type="time" required value={note} onChange={e=>setNote(e.target.value)}/></label>:null}
   {status==='부분'?<label>빠진 시간<input required maxLength={40} value={note} onChange={e=>setNote(e.target.value)} placeholder="15:00부터 결석"/></label>:null}
   <p className="help">같은 날짜의 첫 출석 모임 기록을 바꿔요. 결석으로 저장하면 그 모임의 출석 기록이 삭제돼요.</p>
   {confirmed?<p className="notice">{date} · {memberIds.length}명을 {status}{note?' ('+note+')':''}으로 변경합니다. 기존 기록을 바꿔도 되는지 확인해 주세요.</p>:null}
   <button className="primary">{task.busy?'저장 중…':confirmed?'확인하고 출석 저장':'입력 내용 확인'}</button>
  </fieldset></form><ErrorNote message={task.error}/>
 </Modal>;
}
