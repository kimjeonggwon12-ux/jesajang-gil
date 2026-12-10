'use client';
import {ExcusedReasonField} from './ExcusedReasonField';
import {emptyReason,excusedReasonValue} from '../../lib/edu-excused-self';
// 교육 관리 > 화전단·목사교 (A: app.html eduMgmt 와 같은 메뉴·입력·결과). 숫자·권한·저장은 서버(edu-mgmt.js).
import {useEffect,useState} from 'react';
import {useMember} from '../MemberArea';
import {useAttendanceTask} from '../attendance/useAttendanceTask';
import {ErrorNote} from '../Ui';
import {EM_HEAD,EM_SOURCE,emCells,emPeopleGroups,emPersonText,emItemHead,emSessionsText,emDraft,emChanges,emChangeProblem,emHistoryText,emToday,
 EM_THEME,exlPlaceText,exlSourceText,exlStatusText,exlCountsText,exlGroups,emNextDate,emNextKind,
 type EmAccess,type EmWeek,type EmDetail,type EmScope,type EmDraft,type EmChange,type EmRow,type ExlList,type ExlHit} from '../../lib/edu-mgmt';

function Table({rows,total,onPick}:{rows:EmRow[];total:EmRow;onPick?:(r:EmRow)=>void}){
 return <div className="em-scroll"><table className="em-tbl"><thead><tr>{EM_HEAD.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
  {rows.map(r=><tr key={r.key}>{emCells(r).map((c,i)=><td key={i}>{i===0&&onPick?<button className="text-button" onClick={()=>onPick(r)}>{c}</button>:c}</td>)}</tr>)}
  <tr className="sum">{emCells(total).map((c,i)=><td key={i}>{c}</td>)}</tr></tbody></table></div>;
}

function EduMgmtStatus({busy,error,notice}:{busy:boolean;error:string;notice?:string}){
 return <>
  {busy?<p className="em-note" role="status">처리하는 중…</p>:null}
  {notice?<p className="em-note em-ok" role="status">{notice}</p>:null}
  {error?<p className="em-note em-bad" role="alert">{error}</p>:null}
 </>;
}

export default function EduMgmt({access}:{access:EmAccess}){
 const [view,setView]=useState<'week'|'list'>('list');   // 11/16(5차): 공무자 관리가 먼저(A 와 같음)
 const [weekOpened,setWeekOpened]=useState(false);
 const [weeklyDate,setWeeklyDate]=useState(emToday);
 const [excusedSelection,setExcusedSelection]=useState(()=>{
  const today=emToday(),kind=emNextKind(today);
  return {kind,date:emNextDate(kind,today)};
 });
 // 11/16(4차): 본인 신고로 바뀌어 부서별 공무 사전보고·부서장 지정 대신 '공무자 관리'(A 와 같음)
 const tabs:[typeof view,string][]=[['list','공무자 관리'],['week','주간 출석 현황']];
 function selectTab(next:typeof view){
  if(next==='week')setWeekOpened(true);
  setView(next);
 }
 return <section id="eduMgmtRoot" className="em-wrap classic-excused-management"><div className="em-tabs" role="tablist">{tabs.map(([k,l])=><button key={k} role="tab" aria-selected={view===k} className={view===k?'on':''} onClick={()=>selectTab(k)}>{l}</button>)}</div>
  {weekOpened?<div hidden={view!=='week'}><Weekly visible={view==='week'} canDownload={!!access.canDownload} date={weeklyDate} onDateChange={setWeeklyDate}/></div>:null}
  {view==='list'?<ExcusedList {...excusedSelection} onSelectionChange={setExcusedSelection}/>:null}</section>;
}

function Weekly({visible,canDownload,date,onDateChange}:{visible:boolean;canDownload:boolean;date:string;onDateChange:(date:string)=>void}){
 const {request}=useMember(),task=useAttendanceTask(),[week,setWeek]=useState<EmWeek|null>(null),[detail,setDetail]=useState<EmDetail|null>(null);
 const load=()=>task.run(async()=>{setDetail(null);const w=await request<EmWeek>('getEduWeekly',{date});if(task.active())setWeek(w);});
 const open=(meetingId:string,group:string)=>task.run(async()=>{const d=await request<EmDetail>('getEduWeeklyDetail',{date,meetingId,group});if(task.active())setDetail(d);});
 useEffect(()=>{
  if(!visible)return;
  task.setError('');
  // 기존 화면처럼 해당 주의 결과가 없을 때만 다시 조회한다.
  if(!week)void load();
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[visible]);
 const download=()=>task.run(async()=>{const r=await request<{filename:string;mime:string;text:string}>('exportEduWeekly',{date});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.text],{type:r.mime}));a.download=r.filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
 return <>
  <EduMgmtStatus busy={task.busy} error={task.error}/>
  <fieldset disabled={task.busy} className="em-row"><label>주(그 주 아무 날짜)<input type="date" value={date} onChange={e=>{onDateChange(e.target.value);setWeek(null);setDetail(null);}}/></label>
   <button className="ra-btn line" onClick={()=>{void load();}}>조회</button>{canDownload?<button className="ra-btn line" disabled={!week||!week.items.length} onClick={()=>{void download();}}>요약 CSV 내려받기</button>:null}</fieldset>
  <p className="em-note">참석 = 정시 + 지각. 공무(사전보고)는 불참에서 빼고 참석률 분모(재적)에는 넣어요. 실제로 온 공무자는 참석으로 세요.</p>
  {week?(week.items.length?<><p className="em-note">{week.week.from} ~ {week.week.to}</p>{week.items.map(it=><div className="em-card" key={it.meetingId}><h4>{emItemHead(it)}</h4>
   <p className="em-note">{it.basisLabel} · {emSessionsText(it)}{it.scope==='dept'?' · 맡은 부서만':''} · 조직 이름을 누르면 상세</p>
   <Table rows={it.rows} total={it.total} onPick={r=>{void open(it.meetingId,r.key);}}/></div>)}</>
   :<p className="em-note">{week.week.from} ~ {week.week.to} 에 볼 수 있는 화요전도단·목요사명자교육이 없어요.</p>):null}
  {detail?<div className="em-card"><h4>{detail.group.label} 상세 · {detail.date} {detail.title}</h4><Table rows={detail.rows} total={detail.total}/>
   {emPeopleGroups(detail.people).map(g=><p key={g.status} className="em-note"><b>{g.status} {g.people.length}명</b> — {g.people.map(emPersonText).join(', ')}</p>)}</div>:null}
 </>;
}

function Excused(){
 const {request}=useMember(),task=useAttendanceTask(),[kind,setKind]=useState('목사교'),[date,setDate]=useState(emToday),[scope,setScope]=useState<EmScope|null>(null),[drafts,setDrafts]=useState<Record<string,EmDraft>>({}),[confirm,setConfirm]=useState<EmChange[]|null>(null),[follow,setFollow]=useState<Record<string,{m:string;r:string;d:boolean}>>({});
 const take=(s:EmScope)=>{setScope(s);setDrafts(Object.fromEntries(s.people.map(p=>[p.memberId,emDraft(p)])));setFollow(Object.fromEntries(s.people.map(p=>[p.memberId,{m:p.followMethod,r:p.followResult,d:p.followDone}])));setConfirm(null);};
 const fetchScope=(aff:string)=>request<EmScope>('getEduExcusedScope',{kind,date,affiliation:aff});
 const load=(aff=scope?.affiliation||'')=>task.run(async()=>{const s=await fetchScope(aff);if(task.active())take(s);});
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{void load();},[]);
 const edit=(id:string,patch:Partial<EmDraft>)=>setDrafts(d=>({...d,[id]:{...d[id],...patch}}));
 function review(){if(!scope)return;const changes=emChanges(scope.people,drafts),bad=emChangeProblem(changes);if(bad){task.setError(bad);setConfirm(null);return;}task.setError('');setConfirm(changes);}
 const save=()=>task.run(async()=>{if(!scope||!confirm)return;const r=await request<{added:number;removed:number;updated:number}>('applyEduExcusedScope',{kind,date,affiliation:scope.affiliation,revision:scope.revision,changes:confirm});const s=await fetchScope(scope.affiliation);if(task.active()){take(s);task.setNotice(`저장했어요. 추가 ${r.added}명 · 해제 ${r.removed}명 · 사유 수정 ${r.updated}명. 이미 보낸 보고는 바뀌지 않아요.`);}});
 const saveFollow=(id:string)=>task.run(async()=>{if(!scope)return;const p=scope.people.find(x=>x.memberId===id),f=follow[id];if(!p||!f)return;await request('saveEduExcusedFollowup',{kind,date,affiliation:scope.affiliation,memberId:id,version:p.version,followMethod:f.m.trim(),followResult:f.r.trim(),followDone:f.d});const s=await fetchScope(scope.affiliation);if(task.active()){take(s);task.setNotice(`${p.name} 교육 결과를 저장했어요. 출석 기록과 보낸 보고는 그대로예요.`);}});
 const nameOf=(id:string)=>scope?.people.find(p=>p.memberId===id)?.name||'';
 return <>
  <fieldset disabled={task.busy} className="em-row">
   <label>교육<select value={kind} onChange={e=>{setKind(e.target.value);setScope(null);}}><option value="목사교">목요사명자교육</option><option value="화전단">화요전도단</option></select></label>
   <label>날짜<input type="date" value={date} onChange={e=>{setDate(e.target.value);setScope(null);}}/></label>
   {scope&&scope.options.length>1?<label>소속<select value={scope.affiliation} onChange={e=>{void load(e.target.value);}}>{scope.options.map(o=><option key={o}>{o}</option>)}</select></label>:null}
   <button className="ra-btn line" onClick={()=>{void load();}}>조회</button></fieldset>
  <p className="em-note">고른 소속의 사명자만 저장돼요(다른 부서 기록은 그대로). 저장해도 Telegram 보고는 다시 보내지 않아요.</p>
  {task.busy?<p role="status">처리하는 중…</p>:null}<ErrorNote message={task.error}/>{task.notice?<p role="status">{task.notice}</p>:null}
  {scope?<div className="em-card"><h4>{scope.affiliation} · {scope.date} <small>({scope.role==='head'?'부서장':'교육 담당'})</small></h4>
   <p className="em-note">재적 {scope.people.length}명 · 공무 {scope.people.filter(p=>p.excused).length}명</p>
   {scope.people.map(p=>{const d=drafts[p.memberId]||emDraft(p),f=follow[p.memberId],lock=task.busy||!!confirm;return <div className="em-p" key={p.memberId}>
    <label className="check-label"><input type="checkbox" checked={d.on} disabled={lock} onChange={e=>edit(p.memberId,{on:e.target.checked})}/> <b>{p.name}</b> <small>{p.position}</small></label>{p.source?<small className="em-note"> {EM_SOURCE[p.source]||''}</small>:null}
    {d.on?<div className="em-two"><input aria-label={p.name+' 공무 사유'} placeholder="공무 사유(필수)" maxLength={300} value={d.reason} disabled={lock} onChange={e=>edit(p.memberId,{reason:e.target.value})}/><input aria-label={p.name+' 추후 교육 방법'} placeholder="추후 교육 방법" maxLength={300} value={d.followMethod} disabled={lock} onChange={e=>edit(p.memberId,{followMethod:e.target.value})}/></div>
     :p.excused?<div className="em-two"><input aria-label={p.name+' 취소 이유'} placeholder="취소 이유" maxLength={300} value={d.cancelReason} disabled={lock} onChange={e=>edit(p.memberId,{cancelReason:e.target.value})}/></div>:null}
    {p.excused&&p.version!=null&&f?<><div className="em-two"><input aria-label={p.name+' 교육 방법'} placeholder="교육 방법" maxLength={300} value={f.m} onChange={e=>setFollow(x=>({...x,[p.memberId]:{...f,m:e.target.value}}))}/><input aria-label={p.name+' 교육 결과'} placeholder="교육 결과" maxLength={500} value={f.r} onChange={e=>setFollow(x=>({...x,[p.memberId]:{...f,r:e.target.value}}))}/></div>
     <label className="check-label"><input type="checkbox" checked={f.d} onChange={e=>setFollow(x=>({...x,[p.memberId]:{...f,d:e.target.checked}}))}/> 추후 교육 완료</label> <button className="ra-btn line" disabled={task.busy} onClick={()=>{void saveFollow(p.memberId);}}>교육 결과 저장</button></>:null}
   </div>;})}
   {confirm?null:<button className="ra-btn" disabled={task.busy} onClick={review}>변경 내용 확인</button>}</div>:null}
  {scope&&confirm?<div className="em-card"><h4>변경 내용 확인 · {scope.affiliation} · {kind==='화전단'?'화요전도단':'목요사명자교육'} {scope.date}</h4>
   {confirm.map(c=><p key={c.memberId} className="em-note">{c.op==='register'?'공무 등록·수정':'공무 취소'} — {nameOf(c.memberId)}{c.reason?' : '+c.reason:''}</p>)}
   <button className="ra-btn" disabled={task.busy} onClick={()=>{void save();}}>확인하고 저장</button> <button className="ra-btn line" onClick={()=>setConfirm(null)}>다시 고치기</button></div>:null}
  {scope?<div className="em-card"><h4>변경 이력</h4>{scope.history.length?scope.history.map(h=><p key={h.id} className="em-hist">{emHistoryText(h)}</p>):<p className="em-note">아직 없어요.</p>}</div>:null}
 </>;
}

function Heads(){
 const {request}=useMember(),task=useAttendanceTask(),[data,setData]=useState<{affiliations:string[];heads:{memberId:string;name:string;affiliation:string}[]}|null>(null),[id,setId]=useState(''),[aff,setAff]=useState('');
 const load=()=>task.run(async()=>{const d=await request<NonNullable<typeof data>>('listEduDeptHeads',{});if(task.active()){setData(d);setAff(a=>a||d.affiliations[0]||'');}});
 const set=(op:'grant'|'revoke',memberId:string,affiliation:string)=>task.run(async()=>{await request('setEduDeptHead',{op,memberId:memberId.trim(),affiliation});const d=await request<NonNullable<typeof data>>('listEduDeptHeads',{});if(task.active()){setData(d);setId('');task.setNotice(op==='grant'?'부서장을 지정했어요.':'부서장 지정을 거두었어요.');}});
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{void load();},[]);
 if(!data)return <><button className="ra-btn line" disabled={task.busy} onClick={()=>{void load();}}>부서장 목록 불러오기</button><ErrorNote message={task.error}/></>;
 return <><p className="em-note">24부서 소속별 부서장을 지정하면 그 사람은 자기 소속 사명자의 공무만 등록·수정·취소할 수 있어요.</p>
  <fieldset disabled={task.busy} className="em-row"><label>고유번호<input value={id} autoComplete="off" onChange={e=>setId(e.target.value)}/></label><label>소속<select value={aff} onChange={e=>setAff(e.target.value)}>{data.affiliations.map(a=><option key={a}>{a}</option>)}</select></label>
   <button className="ra-btn line" onClick={()=>{void set('grant',id,aff);}}>지정</button></fieldset>
  <ErrorNote message={task.error}/>{task.notice?<p role="status">{task.notice}</p>:null}
  {data.heads.length?data.heads.map(h=><p key={h.memberId+h.affiliation} className="em-p">{h.affiliation} · <b>{h.name}</b> <button className="ra-btn line" disabled={task.busy} onClick={()=>{void set('revoke',h.memberId,h.affiliation);}}>거두기</button></p>):<p className="em-note">지정된 부서장이 없어요.</p>}</>;
}

type ExcusedSelection={kind:string;date:string};
function ExcusedList({kind,date,onSelectionChange}:ExcusedSelection&{onSelectionChange:(selection:ExcusedSelection)=>void}){
 const {request}=useMember(),task=useAttendanceTask(),[grp,setGrp]=useState(''),[list,setList]=useState<ExlList|null>(null),[q,setQ]=useState(''),[reason,setReason]=useState(emptyReason),[hits,setHits]=useState<ExlHit[]|null>(null),[sure,setSure]=useState('');
 const load=(k=kind,d=date)=>task.run(async()=>{setSure('');setList(null);setHits(null);setGrp('');const r=await request<ExlList>('getExcusedList',{kind:k,date:d});if(task.active())setList(r);});
 function select(kind:string,date:string){
  onSelectionChange({kind,date});
  void load(kind,date);
 }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{void load();},[]);
 const find=()=>task.run(async()=>{const r=await request<{rows:ExlHit[]}>('searchEduRosterForExcused',{kind,date,q:q.trim()});if(task.active())setHits(r.rows);});
 const add=(id:string)=>task.run(async()=>{
   const value=excusedReasonValue(reason);
   if(!value){task.setError(reason.category==='기타'?'기타 사유를 직접 적어 주세요.':'공무 항목을 골라 주세요.');return;}
   const r=await request<{name:string}>('adminSetExcused',{kind,date,targetMemberId:id,reason:value});const l=await request<ExlList>('getExcusedList',{kind,date});if(task.active()){setList(l);setHits(null);setQ('');setReason(emptyReason);task.setNotice(r.name+' 님을 공무로 등록했어요.');}});
 const cancel=(id:string)=>{if(sure!==id){setSure(id);return;}void task.run(async()=>{await request('adminCancelExcused',{kind,date,targetMemberId:id});const l=await request<ExlList>('getExcusedList',{kind,date});if(task.active()){setList(l);setSure('');task.setNotice('공무를 해제했어요.');}});};
 const download=()=>task.run(async()=>{
   const file=await request<{filename:string;base64:string}>('exportEduExcused',{kind,date});
   if(!task.active())return;
   const bytes=Uint8Array.from(atob(file.base64),(char)=>char.charCodeAt(0));
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   const link=document.createElement('a');link.href=url;link.download=file.filename;link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 const th=EM_THEME[kind];
 return <>
  <EduMgmtStatus busy={task.busy} error={task.error} notice={task.notice}/>
  <div className="em-themes">{Object.keys(EM_THEME).map(k=><button key={k} disabled={task.busy} className={'em-theme '+EM_THEME[k].cls+(kind===k?' on':'')} aria-pressed={kind===k} onClick={()=>select(k,emNextDate(k,emToday()))}><span>{EM_THEME[k].icon}</span>{EM_THEME[k].title}</button>)}</div>
  <fieldset disabled={task.busy} className="em-row em-date-row"><label>날짜<input type="date" value={date} onChange={e=>select(kind,e.target.value)}/></label><button className="em-action" onClick={()=>{void load();}}>조회</button><button className="em-action" disabled={!list?.canDownload||!list.rows.length} onClick={()=>{void download();}}>공무 결석자 엑셀</button></fieldset>
  <p className="em-note">본인 신고 · 관리자 대신 등록 · 도우미연결 명단을 함께 보여요. 그날 실제로 출석한 분은 공무가 아니라 참석으로 셉니다.</p>
  {list?<div className={'em-card em-kcard '+th.cls}><h4>{th.icon} {th.title} · {list.date}</h4><p className="em-note">{exlCountsText(list)}{list.meeting?'':' · 아직 출석 모임 없음'}</p>
   {list.rows.length?<><div className="em-grps" role="tablist" aria-label="교자장부청"><button className={grp?'':'on'} aria-pressed={!grp} onClick={()=>setGrp('')}>전체 <b>{list.rows.length}</b></button>{exlGroups(list.rows).map(g=><button key={g.key} className={grp===g.key?'on':''} aria-pressed={grp===g.key} onClick={()=>setGrp(g.key)}>{g.short} <b>{g.rows.length}</b></button>)}</div>
    {(()=>{const shown=exlGroups(list.rows).filter(g=>g.rows.length&&(!grp||grp===g.key));return shown.length?shown.map(g=><div key={g.key}><div className="em-gh">{g.key} <b>{g.rows.length}명</b></div>{g.rows.map(r=><div className="em-p" key={r.rowKey}><b>{r.name}</b> <small>{exlPlaceText(r)}</small> <small className="em-src">{exlSourceText(r)}</small><p className="em-note">{exlStatusText(r)}</p>{list.canEdit&&r.memberId?<button className="em-action warning" disabled={task.busy} onClick={()=>cancel(r.memberId!)}>{sure===r.memberId?'한 번 더 누르면 해제':'공무 해제'}</button>:null}</div>)}</div>):<p className="em-note">이 조직에는 공무자가 없어요.</p>;})()}</>:<p className="em-note">이 날짜에 공무자가 없어요.</p>}</div>:null}
  {list?.canEdit?<div className="em-card"><h4>대신 등록</h4><p className="em-note">전화로 알려 온 분 등을 관리자가 대신 공무로 등록해요(등록한 사람이 기록돼요).</p>
   <fieldset disabled={task.busy} className="em-row"><label>이름<input value={q} autoComplete="off" onChange={e=>setQ(e.target.value)}/></label><ExcusedReasonField options={list.reasonOptions} value={reason} onChange={setReason} disabled={task.busy}/><button className="em-action" onClick={()=>{void find();}}>찾기</button></fieldset>
   {hits?(hits.length?hits.map(h=><p className="em-p" key={h.memberId}><b>{h.name}</b> <small>{exlPlaceText(h)} {h.position}</small> <button className="em-action" disabled={task.busy} onClick={()=>{void add(h.memberId);}}>공무로 등록</button></p>):<p className="em-note">찾는 이름이 재적에 없어요.</p>):null}</div>:null}
 </>;
}
