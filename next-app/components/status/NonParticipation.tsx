'use client';
import {useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import type {NonParticipant,Participation} from '../../lib/status';
import {percent} from '../../lib/status-extra';
import {ErrorNote} from '../Ui';
import StatusExport from './StatusExport';

const groups=[
 {key:'inactive',label:'미활동 교사',icon:'😴',note:'이번 달 활동 기록 0건'},
 {key:'noEdu',label:'교육 불참 교사',icon:'📚',note:'이번 달 교육 출석 0번'},
 {key:'both',label:'활동·교육 모두 0회',icon:'⚠️',note:'활동도 교육도 0회'},
] as const;
type Group=typeof groups[number];
const rowsPerBatch=100;

function PeopleTable({rows,embedded}:{rows:NonParticipant[];embedded:boolean}){
 const [limit,setLimit]=useState(rowsPerBatch);
 function showMore(){setLimit(Math.min(limit+rowsPerBatch,rows.length));}
 if(!rows.length)return <p className="empty">해당하는 교사가 없습니다.</p>;
 return <div className="np-rows" role="region" aria-label="교사 명단" tabIndex={0} onScroll={event=>{
  const el=event.currentTarget;
  if(limit<rows.length&&el.scrollHeight-el.clientHeight-el.scrollTop<80)showMore();
 }}>
  <table><thead><tr>{['#','이름','부서','지역','등급','활동','교육'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
   <tbody>{rows.slice(0,limit).map((row,i)=><tr key={row.memberId||i}>
    <td>{i+1}</td><th scope="row">{row.name}</th><td>{row.dept}</td><td>{row.region}</td><td>{row.tier}</td>
    <td className={row.inactive?'np-no-activity':''}>{row.inactive?'0건':'✓'}</td><td className={row.noEdu?'np-no-education':''}>{row.noEdu?'0번':'✓'}</td>
   </tr>)}</tbody>
  </table>
  {!embedded&&limit<rows.length&&<button type="button" className="text-button" onClick={showMore}>명단 더 보기</button>}
 </div>;
}

export default function NonParticipation({embedded}:{embedded:boolean}){
 const {access}=useMember();
 const [group,setGroup]=useState<Group|null>(null),[requested,setRequested]=useState(false);
 const [dept,setDept]=useState(''),[query,setQuery]=useState(''),[exporting,setExporting]=useState(false);
 const summary=useQuery<Participation>('getNonParticipants',{summary:true});
 const detail=useQuery<Participation>('getNonParticipants',{},requested);
 const report=detail.data||summary.data;
 const depts=report?.depts.filter(row=>row.total>0)||[];
 const totals=depts.reduce((sum,row)=>({total:sum.total+row.total,inactive:sum.inactive+row.inactive,noEdu:sum.noEdu+row.noEdu,both:sum.both+row.both}),{total:0,inactive:0,noEdu:0,both:0});
 const rows=(detail.data?.rows||[]).filter(row=>group&&(group.key==='both'?row.inactive&&row.noEdu:row[group.key])&&(!dept||row.dept===dept)&&(!query||[row.name,row.dept,row.region].some(value=>value?.includes(query))));
 function toggle(next:Group){
  if(embedded&&group!==next&&detail.error)detail.reload();
  setRequested(true);setGroup(group===next?null:next);setQuery('');
 }
 return <section className="classic-status-card classic-nonpart">
  <header><i>😴</i><div><h2>미활동 · 교육 불참 교사</h2><small>{report&&`${report.from} ~ ${report.asOf} · `}이번 달 참여 1회 미만</small></div></header>
  <ErrorNote message={summary.error} retry={embedded?undefined:summary.reload}/>
  {summary.loading&&<p role="status">교사 명단과 이번 달 기록·출석을 맞춰 보는 중...</p>}
  {report&&<>
   <div className="classic-status-metrics">{groups.map(item=><button type="button" key={item.key} aria-expanded={item===group} onClick={()=>toggle(item)}>
    <i>{item.icon}</i><strong>{totals[item.key].toLocaleString()}<small>명</small></strong><b>{item.label}</b><small>{item.note}</small>
   </button>)}</div>
   <p className="np-note">총 교사 {totals.total.toLocaleString()}명 기준 · 교육 = QR 출석 모임{report.meetings.length?` (이번 달 ${report.meetings.length}번: ${report.meetings.map(m=>m.title).join(', ')})`:' (이번 달은 아직 없음)'}</p>
   <div className="table-wrap"><table className="data-table"><thead><tr>{['부서','총 교사','😴 미활동','📚 교육 불참','모두 0회'].map(label=><th key={label}>{label}</th>)}</tr></thead>
    <tbody>{[...depts,{dept:'합계',...totals}].map(r=><tr key={r.dept}><th scope="row">{r.dept}</th><td>{r.total.toLocaleString()}</td><td className="np-no-activity">{r.inactive.toLocaleString()} <small>{percent(r.inactive,r.total)}%</small></td><td className="np-no-education">{r.noEdu.toLocaleString()} <small>{percent(r.noEdu,r.total)}%</small></td><td>{r.both.toLocaleString()}</td></tr>)}</tbody>
   </table></div>
   {!group?<p className="classic-status-guide">▲ 박스를 누르면 명단이 나와요 (엑셀로도 받을 수 있어요)</p>:<div className="np-detail">
    {embedded?detail.error&&<p className="np-detail-error" role="alert">명단을 불러오지 못했어요. <button type="button" className="secondary" onClick={detail.reload}>다시 불러오기</button></p>:<ErrorNote message={detail.error} retry={detail.reload}/>}
    {detail.loading&&<p role="status">명단 불러오는 중…</p>}
    {detail.data&&<>
     <div className="np-tools"><strong>{group.label} {rows.length.toLocaleString()}명</strong>
      <div className="np-filters"><select id="np-dept" aria-label="명단 부서" value={dept} onChange={event=>setDept(event.target.value)}><option value="">전체 부서</option>{depts.map(r=><option key={r.dept}>{r.dept}</option>)}</select>
      {access.permissions.canExportTeachers&&<button type="button" className="np-export" onClick={()=>setExporting(true)}>⬇ 엑셀</button>}</div>
     </div>
     <PeopleTable key={JSON.stringify([group.key,dept,query])} rows={rows} embedded={embedded}/>
     {!embedded&&<details className="np-search"><summary>이름·지역 검색</summary><input aria-label="이름·지역 검색" value={query} onChange={event=>setQuery(event.target.value.trimStart())}/></details>}
    </>}
   </div>}
  </>}
  {exporting&&<StatusExport dept={dept} embedded={embedded} onClose={()=>setExporting(false)}/>}
 </section>;
}
