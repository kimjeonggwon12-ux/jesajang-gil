'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {downloadBase64} from '../../lib/download';
import {ErrorNote,Loading,Modal,Pager} from '../Ui';
import {CAL_VIEWS,CAL_DEPTS,CAL_STAGES,departmentCounts,eventPrefix,type CalendarEvent,type CalendarReport as Report} from '../../lib/calendar';
import styles from './CalendarAdmin.module.css';

function Export({eventId,onClose}:{eventId:string;onClose:()=>void}){
  const {request}=useMember(),pending=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');const form=event.currentTarget;
    try{const result=await request<{fileName:string;base64:string}>('exportCalendarAttendees',{eventId,password:String(new FormData(form).get('password'))});downloadBase64(result.fileName,result.base64,'text/csv;charset=utf-8');onClose();}
    catch(error){setError((error as Error).message);}finally{const input=form.elements.namedItem('password');if(input instanceof HTMLInputElement)input.value='';pending.current=false;setBusy(false);}}
  return <Modal variant="sheet" title="행사 참석자 CSV" busy={busy} onClose={onClose}><div className={styles.exportSheet}><p>선택한 행사의 전체 참석자 명단을 받습니다.</p><form onSubmit={save}><label>다운로드 비밀번호<input name="password" type="password" required autoComplete="off" disabled={busy}/></label><button className="primary" disabled={busy}>{busy?'준비 중…':'CSV 받기'}</button><ErrorNote message={error}/></form></div></Modal>;
}
const STATUS_VIEWS = [
  ['summary','통합(부서×지역)'],
  ['dept','부서별'],
  ['list','목록'],
] as const;
const departmentNames = new Map(CAL_VIEWS.map(([dept,label])=>[dept,label] as const));
const regionOf = (event:CalendarEvent) => event.region || '(부서 전체)';

export function DepartmentStatus({events}:{events:CalendarEvent[]}){
  const [view,setView]=useState<'summary'|'dept'|'list'>('summary');
  const data=departmentCounts(events);
  const ordered=[...data.rows].sort((a,b)=>a.startDate<b.startDate?1:-1);
  return <section className={'classic-calendar-department-status '+styles.departmentStatus} data-view={view}>
    <nav className={styles.tabs} aria-label="일정 등록 현황 보기">
      {STATUS_VIEWS.map(([key,label])=><button type="button" key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}
    </nav>
    {!data.rows.length?<p className="muted">아직 부서·지역으로 올라온 일정이 없습니다.</p>:<>
      <h2>부서 일정 {data.rows.length.toLocaleString()}건</h2>
      {view==='summary'&&<div className="table-wrap"><table className="data-table">
        <thead><tr><th scope="col">지역</th>{data.depts.map(dept=><th scope="col" key={dept}>{departmentNames.get(dept)}</th>)}<th scope="col">계</th></tr></thead>
        <tbody>{data.regions.map(region=><tr key={region}><th scope="row">{region}</th>{data.depts.map(dept=><td key={dept}>{data.count(dept,region)||'-'}</td>)}<td>{data.count('',region)}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row">계</th>{data.depts.map(dept=><td key={dept}>{data.count(dept,'')}</td>)}<td>{data.rows.length}</td></tr></tfoot>
      </table></div>}
      {view==='dept'&&data.depts.map(dept=>{
        const rows=data.rows.filter(event=>event.dept===dept);
        return <section className={styles.department} key={dept}>
          <h3>{departmentNames.get(dept)} <small>{rows.length}건</small></h3>
          {data.regions.filter(region=>data.count(dept,region)>0).map(region=><div className={styles.event} key={region}>
            <span className={styles.eventType}>{eventPrefix(rows.find(event=>regionOf(event)===region)!, '')}</span>
            <div className={styles.eventText}><strong>{region} · {data.count(dept,region)}건</strong>
              {rows.filter(event=>regionOf(event)===region).map(event=><small key={event.eventId}>{event.title} ({event.startDate})</small>)}
            </div>
          </div>)}
        </section>;
      })}
      {view==='list'&&<div className="table-wrap"><table className="data-table">
        <thead><tr>{['표기','부서','지역','제목','기간'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{ordered.map(event=><tr key={event.eventId}><td>{eventPrefix(event,'')}</td><td>{departmentNames.get(event.dept)||event.dept}</td><td>{event.region||'전체'}</td><td>{event.title}</td><td>{event.startDate}{event.endDate&&event.endDate!==event.startDate?' ~ '+event.endDate:''}</td></tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
}
const GROUPS=[
 {title:'신청자 부서별',field:'byApplicantDept',keys:CAL_DEPTS},
 {title:'신청자 역할별(인/교/섬/협)',field:'byApplicantRole',keys:['인','교','섬','협']},
 {title:'섭외자 부서별',field:'byGuestDept',keys:CAL_DEPTS},
 {title:'섭외자 전도단계별',field:'byStage',keys:CAL_STAGES},
] as const;

function EventReport({events}:{events:CalendarEvent[]}){
 const {access}=useMember();
 const [eventId,setEventId]=useState(''),[page,setPage]=useState(1),[staffPage,setStaffPage]=useState(1);
 const [exporting,setExporting]=useState(false);
 const result=useQuery<Report>('getCalendarReport',{eventId}),data=result.data;
 const staffPages=Math.ceil((data?.staff.length||0)/50),guestPages=Math.ceil((data?.attendees.length||0)/50);
 const currentStaff=Math.min(staffPage,Math.max(1,staffPages)),currentPage=Math.min(page,Math.max(1,guestPages));
 function select(id:string){setEventId(id);setPage(1);setStaffPage(1);}
 return <div className={styles.report}>
  <section className={'kko-card '+styles.reportCard}>
   <label htmlFor="calendar-report-event">행사 선택</label>
   <select id="calendar-report-event" value={eventId} onChange={e=>select(e.target.value)}>
    <option value="">전체 행사 합산</option>
    {events.filter(e=>e.type==='행사').map(e=><option key={e.eventId} value={e.eventId}>{e.title} ({e.startDate})</option>)}
   </select>
  </section>
  <ErrorNote message={result.error} retry={result.reload}/>
  {result.loading?<Loading>행사 집계를 불러오는 중이에요.</Loading>:data?<>
   <section className={'kko-card '+styles.reportCard}>
    <div className={styles.reportHeading}><h2>참석 신청 총 {data.total}명</h2></div>
    {GROUPS.map(group=><div className={styles.reportGroup} key={group.field}>
     <h3>{group.title}</h3>
     <dl className={styles.statGrid} data-group={group.field}>
      {group.keys.map(key=><div className={'stat-tile '+styles.stat} key={key}><dt>{key}</dt><dd>{data[group.field][key]||0}</dd></div>)}
     </dl>
    </div>)}
   </section>
   <section className={'kko-card '+styles.reportCard}>
    <div className={styles.reportHeading}>
     <h2>스탭·기능자 신청 ({data.staff.length.toLocaleString()}명)</h2>
     <div className={styles.staffTotals}>{CAL_DEPTS.map(key=><span key={key}>{key} {data.staffByDept[key]||0}</span>)}</div>
    </div>
    <div className={styles.reportTable}><table><thead><tr>{['이름','부서','메모','행사'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
     {data.staff.slice((currentStaff-1)*50,currentStaff*50).map(s=><tr key={s.id}><td>{s.name}</td><td>{s.dept}</td><td>{s.note}</td><td>{s.eventTitle}</td></tr>)}
     {!data.staff.length&&<tr><td colSpan={4}>신청자가 없습니다.</td></tr>}
    </tbody></table></div>
    {staffPages>1&&<Pager page={currentStaff} pages={staffPages} total={data.staff.length} onPage={setStaffPage}/>}
   </section>
   <section className={'kko-card '+styles.reportCard}>
    <div className={styles.reportHeading}><h2>참석자(섭외자) 명단</h2>
     {access.permissions.canExportTeachers&&<button className={styles.smallButton} onClick={()=>setExporting(true)}>CSV 내보내기</button>}
    </div>
    <div className={styles.reportTable}><table><thead><tr>{['신청자','부서/역할','섭외자','부서','나이','단계','행사'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
     {data.attendees.slice((currentPage-1)*50,currentPage*50).map(a=><tr key={a.id}><td>{a.applicantName}</td><td>{a.applicantDept}/{a.applicantRole}</td><td>{a.guestName}</td><td>{a.guestDept}</td><td>{a.guestAge}</td><td>{a.guestStage}</td><td>{a.eventTitle}</td></tr>)}
     {!data.attendees.length&&<tr><td colSpan={7}>참석 신청이 없습니다.</td></tr>}
    </tbody></table></div>
    {guestPages>1&&<Pager page={currentPage} pages={guestPages} total={data.attendees.length} onPage={setPage}/>}
   </section>
   <button className={styles.smallButton} onClick={result.reload}>집계 새로고침</button>
  </>:null}
  {exporting&&<Export eventId={eventId} onClose={()=>setExporting(false)}/>}
 </div>;
}
export default function CalendarReport({events}:{events:CalendarEvent[]}){
 const {access}=useMember();
 return access.isAdmin?<EventReport events={events}/>:<p>관리자만 볼 수 있어요.</p>;
}
