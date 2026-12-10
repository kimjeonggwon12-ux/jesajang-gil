'use client';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {AppToast,ErrorNote,Loading,Modal} from '../Ui';
import {attendanceDistricts,attendanceLabel,attendanceWhen,attendanceAnswer,attendanceAnswerQuestions,attendanceQuestionLabel,districtLabel,type AttendanceRecord} from '../../lib/attendance';
import {attendancePeople,attendanceTallies,attendanceDetailRows,sortedAttendance,meetingState,seriesWhen,MEETING_ORGS,attendanceNow,meetingCsvRows,peopleCsvRows,attendanceCsv,downloadAttendance,type AttendAdmin,type AdminMeeting,type AttendSeries} from '../../lib/attendance-admin';
import {useAttendanceTask} from './useAttendanceTask';
import MeetingForm from './MeetingForm';
import AttendanceQr from './AttendanceQr';
import {downloadBase64} from '../../lib/download';
import AttendanceDelegation,{type EducationScope} from './AttendanceDelegation';

type Pending={title:string;description:string;action:string;body:Record<string,unknown>};
export default function AttendanceAdmin(){
 const router=useRouter();
 const {access,request}=useMember(),[org,setOrg]=useState(''),[district,setDistrict]=useState(''),[view,setView]=useState<'meetings'|'people'>('meetings'),[open,setOpen]=useState(''),[search,setSearch]=useState(''),[dept,setDept]=useState(''),[limit,setLimit]=useState(40),[form,setForm]=useState<{value:AdminMeeting|AttendSeries|null;repeat:boolean}|null>(null),[qr,setQr]=useState<AdminMeeting|AttendSeries|null>(null),[delegation,setDelegation]=useState<EducationScope|'all'|null>(null),[pending,setPending]=useState<Pending|null>(null),task=useAttendanceTask();
 const [armedDelete,setArmedDelete]=useState('');
 const {setError,setNotice}=task;
 const clearToast=useCallback(()=>{setError('');setNotice('');},[setError,setNotice]);
 const q=useQuery<AttendAdmin>('getAttendAdmin',{filterOrg:org,filterDistrict:district,includeUnfilteredSeries:true},access.isAdmin),data=q.data,m=data?.meetings.find(m=>m.meetingId===open),records=useMemo(()=>m&&data?sortedAttendance(data.records.filter(r=>r.meetingId===m.meetingId)):[],[m,data]);
 const people=useMemo(()=>data?attendancePeople(data.meetings,data.records):{rows:[],total:0},[data]);
 const denied=!access.isAdmin||q.status===403||q.error==='관리자만 볼 수 있어요.';
 useEffect(()=>{if(denied)router.replace('/activities');},[denied,router]);
 if(denied)return <Loading>나의 교실로 이동하고 있어요.</Loading>;
 const peopleList=people.rows.filter(p=>(!dept||p.dept===dept)&&(!search.trim()||p.name.includes(search.trim())||p.memberId.includes(search.trim())));
 const canExportPeople=!!data?.meetings.length&&data.meetings.every(m=>m.permissions.includes('reports'));
 const edit=(value:AdminMeeting|AttendSeries|null,repeat=false)=>{clearToast();setArmedDelete('');setForm({value,repeat});};
 const update=()=>{q.reload();setPending(null);};
 const scope=(m:AdminMeeting):EducationScope=>({type:m.cohortId?'cohort':m.seriesId?'series':'meeting',id:m.cohortId||m.seriesId||m.meetingId,title:m.title});
 const toggle=(m:AdminMeeting)=>{setArmedDelete('');void task.run(async()=>{await request('saveAttendMeeting',{meeting:{...m,status:m.status==='열림'?'닫힘':'열림'}});if(task.active()){setNotice(m.status==='열림'?'출석을 마감했어요.':'출석을 다시 열었어요.');q.reload();}});};
 const seriesStatus=(s:AttendSeries)=>{setArmedDelete('');void task.run(async()=>{await request('setAttendSeriesStatus',{seriesId:s.seriesId,status:s.status==='멈춤'?'열림':'멈춤'});if(task.active()){setNotice(s.status==='멈춤'?'다시 반복해요.':'반복을 멈췄어요. 이 QR로는 출석이 안 돼요.');q.reload();}});};
 const remove=(entry:AdminMeeting|AttendSeries)=>{
  const isSeries='weekdays' in entry;
  const id=isSeries?entry.seriesId:entry.meetingId;
  if(armedDelete!==id){clearToast();setArmedDelete(id);return;}
  void task.run(async()=>{
   if(isSeries)await request('setAttendSeriesStatus',{seriesId:id,status:'삭제'});
   else await request('deleteAttendMeeting',{meetingId:id});
   if(!task.active())return;
   setArmedDelete('');
   setNotice(isSeries?'정기 교육을 삭제했어요. (지난 출석 기록은 그대로 남아요)':'모임을 삭제했어요.');
   q.reload();
  });
 };
 const closing=(meeting:AdminMeeting,dryRun:boolean)=>{void task.run(async()=>{const result=await request<{ok:boolean;fileName:string;base64:string}>('attSendClosing',{meetingId:meeting.meetingId,dryRun});if(!task.active())return;if(dryRun){downloadBase64(result.fileName,result.base64);task.setNotice('마감 명단 엑셀을 준비했어요.');}else task.setNotice('텔레봇방으로 보냈어요.');});};
 const exportCsv=(meeting?:AdminMeeting)=>{void task.run(async()=>{const fresh=await request<AttendAdmin>('getAttendAdmin',meeting?{exportMeetingId:meeting.meetingId,requireReports:true}:{filterOrg:org,filterDistrict:district,requireReports:true});if(!task.active())return;if(meeting){const now=fresh.meetings.find(m=>m.meetingId===meeting.meetingId);if(!now)throw Error('출석 모임을 다시 확인해 주세요.');downloadAttendance(`출석_${now.date}_${now.title}${attendanceLabel(now)?'_'+attendanceLabel(now).replace(/ /g,''):''}.csv`,attendanceCsv(meetingCsvRows(now,fresh.records)));}else{downloadAttendance(`출석현황_사람별_${attendanceLabel({org,district})?attendanceLabel({org,district}).replace(/ /g,'')+'_':''}${attendanceNow().slice(0,10)}.csv`,attendanceCsv(peopleCsvRows(fresh.meetings,fresh.records)));}task.setNotice('현재 범위의 전체 CSV를 준비했어요.');});};
 return <div className="classic-attendance">
 <div className="att-adm-top">
  <div className="att-seg" aria-label="출석 보기">{([['meetings','모임별'],['people','사람별']] as const).map(([key,label])=>
   <button type="button" key={key} className={view===key?'on':''} aria-pressed={view===key} onClick={()=>{setView(key);setOpen('');setLimit(40);setArmedDelete('');}}>{label}</button>)}</div>
  {data?.canCreate?<div className="att-new-actions">
   {data.canAssign?<button type="button" className="att-new" onClick={()=>setDelegation('all')}>담당자 지정</button>:null}
   <button type="button" className="att-new" onClick={()=>edit(null,true)}>🔁 정기 교육(매주)</button>
   <button type="button" className="att-new" onClick={()=>edit(null)}>+ 새 모임 만들기</button>
  </div>:null}
 </div>
 {!m?<div className="att-filter2"><select aria-label="모임 부서" value={org} onChange={e=>{setOrg(e.target.value);setDistrict('');setDept('');setOpen('');setLimit(40);setArmedDelete('');}}>
  {MEETING_ORGS.map(v=><option value={v} key={v}>{v==='전체'?'전체 (모든 부서)':attendanceLabel({org:v})||'모든 부서'}</option>)}</select>
  {attendanceDistricts(org).length?<select aria-label="모임 지역" value={district} onChange={e=>{setDistrict(e.target.value);setOpen('');setLimit(40);setArmedDelete('');}}>
   <option value="">모든 지역</option>{attendanceDistricts(org).map(d=><option value={d} key={d}>{districtLabel(d)}</option>)}</select>:null}
 </div>:null}
 <AppToast message={pending?'':task.error||task.notice} error={!!task.error} onDismiss={clearToast}/><ErrorNote message={q.error} retry={q.reload}/>
 {q.loading?<Loading/>:data?view==='people'?<>
   <div className="att-filter">
    <select aria-label="참석자 부서" className="cal-inp" value={dept} onChange={e=>{setDept(e.target.value);setLimit(40);}}>
     <option value="">부서 전체</option>{[...new Set(people.rows.map(p=>p.dept).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(d=><option key={d}>{d}</option>)}
    </select>
    <input aria-label="이름·고유번호 찾기" className="cal-inp" placeholder="이름·고유번호 찾기" value={search} onChange={e=>{setSearch(e.target.value);setLimit(40);}}/>
   </div>
   <div className="att-muted" style={{margin:'8px 0'}}>출석한 사람 {peopleList.length}명 · 지금까지 연 모임 {people.total}회{' '}
    {canExportPeople?<button type="button" className="att-link" disabled={task.busy} onClick={()=>exportCsv()}>⬇ 엑셀(CSV) 받기</button>:null}
   </div>
   {!canExportPeople&&data.meetings.length?<p className="help">이 범위의 모든 모임에 자료 다운로드 권한이 있어야 CSV를 받을 수 있어요.</p>:null}
   {peopleList.length?<div className="att-table-wrap"><table className="att-table"><thead><tr>{['이름','부서','직책','출석','출석률','마지막 출석'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{peopleList.slice(0,limit).map((p,i)=><tr key={i}><td><b>{p.name}</b></td><td>{p.dept}</td><td>{p.position}</td><td>{p.n}회</td><td>{people.total?Math.round(p.n/people.total*100):0}%</td><td>{p.last.slice(5,10).replace('-','/')}</td></tr>)}</tbody></table></div>:<div className="att-empty">출석 기록이 없어요.</div>}
   {peopleList.length>limit?<button className="secondary" onClick={()=>setLimit(n=>n+40)}>사람 더 보기 ({Math.min(limit,peopleList.length)}/{peopleList.length})</button>:null}
 </>:m?<><button className="text-button" onClick={()=>{setOpen('');setLimit(40);}}>‹ 모임 목록</button><div className="att-title">{m.title}{attendanceLabel(m)?<span className="att-org">{attendanceLabel(m)}</span>:null}</div><div className="att-muted">{attendanceWhen(m)}{m.place?' · '+m.place:''}</div><AttendanceDetail onQr={()=>setQr(m)} onClosing={dryRun=>closing(m,dryRun)} onCsv={()=>exportCsv(m)} meeting={m} records={records} limit={limit} onMore={()=>setLimit(n=>n+100)} onDelete={r=>setPending({title:'출석 기록 삭제',description:`${r.name}님의 이 모임 모든 타임의 출석과 설문 답변을 삭제합니다. 이 작업은 되돌릴 수 없어요.`,action:'deleteAttendRecord',body:{recordId:r.recordId}})}/></>:<>
  {data.series.length?<><div className="att-qs-h att-recurring-h"><b>🔁 정기 교육 (매주 같은 QR)</b><span className="att-muted">정한 요일·시간에만 출석이 열려요</span></div>
   {data.series.slice(0,limit).map(s=>{
    const paused=s.status==='멈춤',state=paused?'멈춤':s.todayOn?'오늘 교육':'반복 중',orgLabel=attendanceLabel(s);
    const next=s.next&&!s.todayOn&&!paused?s.next.slice(5).replace('-','/')+'('+['일','월','화','수','목','금','토'][new Date(s.next+'T12:00:00+09:00').getUTCDay()]+')':'';
    return <article className="att-meet att-series" key={s.seriesId}>
     <div className="att-meet-h"><span className={'att-badge '+(paused?'off':s.todayOn?'on':'wait')}>{state}</span><b>{s.title}</b>{orgLabel?<span className="att-org">{orgLabel}</span>:null}</div>
     <div className="att-muted">{seriesWhen(s)}{s.place?' · '+s.place:''}{next?' · 다음 '+next:''}{s.openBefore?` · ${s.openBefore}분 전부터 출석`:''}{s.questions.length?` · 설문 ${s.questions.length}문항`:''}</div>
     <div className="att-meet-btns"><button className="att-pri" onClick={()=>setQr(s)}>QR 띄우기</button>
      {s.permissions.includes('attendance')?<><button onClick={()=>edit(s,true)}>수정</button><button disabled={task.busy} onClick={()=>seriesStatus(s)}>{paused?'다시 시작':'멈춤'}</button>
       <button className="att-danger" disabled={task.busy} onClick={()=>remove(s)}>{armedDelete===s.seriesId?'한 번 더 누르면 삭제':'삭제'}</button></>:null}
     </div>
    </article>;
   })}
   <div className="att-qs-h"><b>날짜별 모임</b><span className="att-muted">정기 교육은 그날 첫 출석 때 여기 생겨요</span></div>
  </>:null}
  {!data.meetings.length?<p className="att-empty">{org||district?'고른 부서·지역의 모임이 없어요.':'아직 만든 모임이 없어요.'}</p>:data.meetings.slice(0,limit).map(m=>{
   const state=meetingState(m),orgLabel=attendanceLabel(m);
   return <article className="att-meet" key={m.meetingId}>
    <div className="att-meet-h"><span className={'att-badge '+(m.open?'on':state==='예정'?'wait':'off')}>{state}</span><b>{m.seriesId?'🔁 ':''}{m.title}</b>{orgLabel?<span className="att-org">{orgLabel}</span>:null}<span className="att-cnt">{m.count}명</span></div>
    <div className="att-muted">{attendanceWhen(m)}{m.place?' · '+m.place:''} · 설문 {m.questions.length}문항{m.askDistrict?' · 지역 선택':''}{m.askDept?' · 24부서 선택':''}{m.start&&m.openBefore?` · ${m.openBefore}분 전부터 출석`:''}</div>
    <div className="att-meet-btns"><button className="att-pri" onClick={()=>setQr(m)}>QR 띄우기</button><button onClick={()=>{setOpen(m.meetingId);setLimit(100);setArmedDelete('');}}>출석 현황</button>
     {m.permissions.includes('attendance')?<><button onClick={()=>edit(m)}>수정</button><button disabled={task.busy} onClick={()=>toggle(m)}>{m.status==='열림'?'마감':'다시 열기'}</button>
      <button className="att-danger" disabled={task.busy} onClick={()=>remove(m)}>{armedDelete===m.meetingId?'한 번 더 누르면 삭제':'삭제'}</button></>:null}
    </div>
   </article>;
  })}
  {Math.max(data.meetings.length,data.series.length)>limit?<button className="secondary" onClick={()=>setLimit(n=>n+40)}>모임 더 보기</button>:null}
 </>:null}
 {form?<MeetingForm value={form.value} repeat={form.repeat} onClose={()=>setForm(null)} onSaved={message=>{setForm(null);q.reload();setNotice(message);}}/>:null}
 {qr?<AttendanceQr entry={qr} onClose={()=>{setQr(null);q.reload();}}/>:null}{delegation?<AttendanceDelegation scope={delegation==='all'?undefined:delegation} onClose={()=>setDelegation(null)} onSaved={q.reload}/>:null}
 {pending?<Modal title={pending.title} onClose={()=>setPending(null)} busy={task.busy}><p>{pending.description}</p><ErrorNote message={task.error}/><button className="primary" disabled={task.busy} onClick={()=>{void task.run(async()=>{await request(pending.action,pending.body);if(task.active()){task.setNotice('처리했어요.');update();}});}}>확인하고 삭제</button></Modal>:null}</div>;
}
function AttendanceDetail({meeting:m,records,limit,onMore,onDelete,onQr,onClosing,onCsv}:{meeting:AdminMeeting;records:AttendanceRecord[];limit:number;onMore:()=>void;onDelete:(r:AttendanceRecord)=>void;onQr:()=>void;onClosing:(dryRun:boolean)=>void;onCsv:()=>void}){
 const tally=attendanceTallies(m,records);
 const details=(record:AttendanceRecord)=>attendanceDetailRows(m,record);
 const questions=attendanceAnswerQuestions(m,records.flatMap(details));
 return <><div className="att-sum"><div><b>{records.length}</b><span>출석</span></div>{tally.departments.map(d=><div key={d.label}><b>{d.count}</b><span>{d.label}</span></div>)}</div>{tally.tallies.map((t,i)=><section key={i} className="att-tally"><b>{t.title}</b>{t.values.map(v=><span key={v.label}>{v.label} <em>{v.count}</em></span>)}</section>)}<div className="att-meet-btns" style={{margin:"12px 0"}}><button className="att-pri" onClick={onQr}>QR 띄우기</button>{m.permissions.includes("reports")?<><button onClick={()=>onClosing(true)}>⬇ 마감 명단 엑셀</button><button onClick={()=>onClosing(false)}>📨 텔레봇방으로 보내기</button><button onClick={onCsv}>CSV</button></>:null}</div><div className="att-table-wrap"><table className="att-table"><thead><tr>{['#','이름','부서','직책','출석 시각','출석 상태',...(m.askDistrict?['내 지역']:[]),...(m.askDept?['24부서']:[]),...questions.map(attendanceQuestionLabel),''].map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{records.slice(0,limit).flatMap((parent,i)=>details(parent).map((r,sessionIndex)=><tr key={parent.recordId+':'+sessionIndex}><td>{i+1}</td><td><b>{r.name}</b></td><td>{r.dept}</td><td>{r.position}</td><td>{r.at.slice(11,16)}</td><td className={r.late.includes('지각')?'att-late-td':''}>{r.late}</td>{m.askDistrict?<td>{attendanceLabel({org:r.pickOrg,district:r.pickDistrict})}</td>:null}{m.askDept?<td>{r.dept24}</td>:null}{questions.map(q=><td key={q.id}>{attendanceAnswer(r.answers[q.id])}</td>)}<td>{m.permissions.includes('attendance')?<button className="att-x" aria-label={`${r.name} 모든 타임 출석 삭제`} onClick={()=>onDelete(parent)}>×</button>:null}</td></tr>))}</tbody></table></div>{records.length>limit?<button className="secondary" onClick={onMore}>출석 더 보기 ({Math.min(limit,records.length)}/{records.length})</button>:null}{!records.length?<p>아직 출석한 사람이 없어요.</p>:null}</>;
}
