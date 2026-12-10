'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {useMember} from '../MemberArea';
import {useAttendanceTask} from '../attendance/useAttendanceTask';
import {ErrorNote,Loading,Modal} from '../Ui';
import {parseReportRooms,type RoomChange,type RoomDirectory,type ReportRoom} from '../../lib/report-rooms';
export default function ReportRoomsAdmin({departmentsOnly}:{departmentsOnly:boolean}){
 const {access,request,view}=useMember(),task=useAttendanceTask(),[data,setData]=useState<RoomDirectory|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[dept,setDept]=useState(view?.reportRoom?.dept||''),[region,setRegion]=useState(view?.reportRoom?.region||''),[chat,setChat]=useState(''),[bulk,setBulk]=useState(''),[bulkProblems,setBulkProblems]=useState<string[]>([]),[plan,setPlan]=useState<{rows:RoomChange[];data:RoomDirectory}|null>(null),[checked,setChecked]=useState(false),[results,setResults]=useState<string[]>([]);
 useEffect(()=>{if(!access.permissions.canManageRoster)return;let live=true;setData(null);setError('');request<RoomDirectory>('reportRoomsAdmin',{op:'list'}).then(d=>{if(live){setData(d);setDept(s=>s&&(!departmentsOnly||d.depts.some(entry=>entry.dept===s))?s:d.depts[0]?.dept||'');}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[request,access.permissions.canManageRoster,attempt,departmentsOnly]);
 if(!access.permissions.canManageRoster)return <p>보고방 연결은 교육·전도 담당 관리자만 사용할 수 있어요.</p>;
 const education=dept.startsWith('#교육:')||!!data?.specials?.some(s=>s.key===dept),regions=data?.depts.find(d=>d.dept===dept)?.regions||[];
 async function prepare(rows:RoomChange[]){
  setError('');setResults([]);setChecked(false);
  await task.run(async()=>{
   const d=await request<RoomDirectory>('reportRoomsAdmin',{op:'list'});
   if(!task.active())return;
   setData(d);
   const off=rows.find(row=>row.op==='off');
   if(off&&!d.rooms.some(room=>room.key===off.key&&room.active&&room.chatId===off.chatId))throw Error('보고방 연결이 바뀌었어요. 확인 내용을 다시 열어 주세요.');
   setPlan({rows,data:d});
  });
 }
 function selectRoomScope(dept:string,region:string){setDept(dept);setRegion(region);if(view)view.reportRoom={dept,region};}
 function one(){if(!dept||!/^-[0-9]+$/.test(chat.trim())){setError('대상과 -100… 형식의 방 번호를 확인해 주세요.');return;}const r=education?'':region;void prepare([{op:'set',dept,region:r,key:education?dept:r?dept+'/'+r:dept,chatId:chat.trim(),label:education?[...(data?.edus||[]),...(data?.specials||[])].find(e=>e.key===dept)?.title||dept:dept+' '+r}]);}
 function many(){
  const parsed=parseReportRooms(bulk,dept,regions.map(r=>r.region));
  setError('');setResults([]);setBulkProblems(parsed.problems);
  if(!parsed.problems.length)void prepare(parsed.rows);
 }
 function existing(room:ReportRoom){const [d,r='']=room.key.split('/');void prepare([{op:room.active?'off':'set',dept:d,region:r,key:room.key,chatId:room.chatId,label:room.title||room.key}]);}
 async function apply(){
  if(!plan||!checked)return;
  await task.run(async()=>{
   let revision=plan.data.revision;
   const out:string[]=[], remaining:string[]=[];
   for(const [index,{line,...row}] of plan.rows.entries()){
    if(!task.active())return;
    try{
     const d=await request<RoomDirectory>('reportRoomsAdmin',{...row,requireReview:true,review:revision,confirmed:true});
     revision=d.revision;
     if(task.active())setData(d);
     out.push(row.label+(row.op==='off'?' · 연결 해제 완료':' · 연결 완료'));
    }catch(e){
     out.push(row.label+' · 확인 필요: '+(e as Error).message);
     if(line!==undefined)remaining.push(line);
     for(const rest of plan.rows.slice(index+1)){
      out.push(rest.label+' · 실행하지 않음');
      if(rest.line!==undefined)remaining.push(rest.line);
     }
     break;
    }
   }
   if(task.active()){
    if(plan.rows[0]?.line!==undefined)setBulk(remaining.join('\n'));
    setResults(out);setPlan(null);setChecked(false);
   }
  });
 }
 return <section className="classic-report-rooms" aria-label="Telegram 보고방 연결">
  <p className="rm-note">① 텔레그램 방에 <b>교사광장 도우미</b> 봇을 초대하고 ② 방 번호(-100…)를 받아 ③ 아래에서 부서·지역을 골라 연결하세요.
   연결하면 봇이 그 방에 확인 글을 올려요. 그 부서·지역 교사의 활동 보고가 그 방으로 가고, 매일 22시에 일일 보고가 모여 올라와요.
   지역 방이 없으면 부서 방으로, 부서 방도 없으면 기본 방으로 가요. 지역 방에 올라간 보고 중 <b>상담1 이상</b>(상담1·상담2·복음방) 건은 <b>부서 전체 방</b>(지역 없이 연결한 방)에도 가요.</p>
  <ErrorNote message={error} retry={()=>setAttempt(n=>n+1)}/><ErrorNote message={task.error}/>
  {!data&&!error?<Loading/>:null}{data?<><fieldset disabled={task.busy||!!plan}>
   <div className="rm-two">
    <label className="rm-f">부서<select value={dept} onChange={e=>selectRoomScope(e.target.value,'')}>
     {data.depts.map(d=><option value={d.dept} key={d.dept}>{d.dept} ({d.n}명)</option>)}
     {!departmentsOnly?<><option value="*">기본 방</option>
      {(data.specials||[]).map(s=><option value={s.key} key={s.key}>{s.title}</option>)}
      {data.edus.map(e=><option value={e.key} key={e.key}>{e.title} · 정기 교육</option>)}
     </>:null}
    </select></label>
    {!education?<label className="rm-f">지역<select value={region} onChange={e=>selectRoomScope(dept,e.target.value)}>
     <option value="">지역 없이 — 부서 전체 한 방</option>
     {regions.map(r=><option value={r.region} key={r.region}>{r.region} ({r.n}명)</option>)}
    </select></label>:null}
   </div>
   <label className="rm-f">방 번호<input inputMode="numeric" value={chat} onChange={e=>setChat(e.target.value)} placeholder="-1001234567890" autoComplete="off"/></label>
   <button className="rm-btn" type="button" onClick={one}>연결</button>
   {!education?<><h2 className="rm-h">여러 방 한꺼번에</h2><p className="rm-note">위에서 고른 부서(<b>{dept||'-'}</b>)로, 한 줄에 &quot;지역 방번호&quot;씩 붙여 넣으세요.</p>
    <label className="rm-f"><textarea aria-label="지역과 방 번호 (한 줄에 한 곳)" placeholder={'01지역 -1001234567890\n03지역 -1001234567891'} value={bulk} onChange={e=>setBulk(e.target.value)}/></label>
    <button className="rm-btn line" type="button" onClick={many}>한꺼번에 연결</button>
    {bulkProblems.length?<div className="rm-note" role="alert">{bulkProblems.map((problem,index)=><div className="rm-bad" key={index}>⚠️ {problem}</div>)}</div>:null}
   </>:null}
  </fieldset>
  <h2 className="rm-h">교육 보고·공무 관리</h2><p className="rm-note"><Link prefetch={false} href="/admin/reports">교육 보고방 · 중진 보고 · 24부서 공무 사전보고 열기</Link></p>
  <h2 className="rm-h">연결된 방</h2>{!data.rooms.length?<p className="rm-note">아직 연결된 보고방이 없어요.</p>:data.rooms.map(r=>
   <div className={'rm-row'+(r.active?'':' off')} key={r.key}>
    <div><b>{r.key.replace("/", " ")}</b>{r.active?null:<small> (끊김)</small>}<div className="rm-sub">💬 {r.title} · {r.chatId}{r.at?' · '+r.at.slice(0,10):''}</div></div>
    <button className="rm-btn line sm" type="button" disabled={task.busy||!!plan} onClick={()=>existing(r)}>{r.active?'끊기':'다시 연결'}</button>
   </div>)}</>:null}
  {results.length?<section className="notice" role="status"><h2>처리 결과</h2>{results.map((s,i)=><p key={i}>{s}</p>)}<p>통신이 끊겼다면 실제 방의 확인 글과 연결 상태를 확인한 뒤 다시 진행해 주세요.</p></section>:null}
 {plan?<Modal title="보고방 연결 변경 확인" onClose={()=>setPlan(null)} busy={task.busy}>{plan.rows.map((r,i)=>{const before=plan.data.rooms.find(x=>x.key===r.key);return <p key={i}>{r.label} · {r.op==='off'?`${r.chatId} · 연결 해제`:`${before?.chatId||'연결 없음'} → ${r.chatId}`}</p>;})}<p>연결은 실제 방에 확인 글을 보내며 이후 보고 수신 대상에 반영됩니다. 여러 방은 차례로 처리하고 오류가 나면 나머지를 멈춥니다.</p><label className="check-label"><input type="checkbox" checked={checked} disabled={task.busy} onChange={e=>setChecked(e.target.checked)}/>대상 부서·지역·교육과 방 번호를 확인했습니다.</label><button className="primary" disabled={!checked||task.busy} onClick={()=>{void apply();}}>확인하고 연결 변경</button></Modal>:null}
 </section>;
}
