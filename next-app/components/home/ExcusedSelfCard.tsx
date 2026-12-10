'use client';
// 나의 교실 > 출석 — 화요 전도단·목요 사명자 교육 공무 보고(A app.html excusedSelfPageHtml 과 같은 동선).
// 로그인한 대상자만, 누르면 소속까지 서버가 기록.
import {useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {useAttendanceTask} from '../attendance/useAttendanceTask';
import {ErrorNote,Loading} from '../Ui';
import {exsGroupText,exsLine,exsWindowText,emptyReason,excusedReasonValue,type ExsData} from '../../lib/edu-excused-self';
import {ExcusedReasonField} from '../education/ExcusedReasonField';
import {EM_THEME} from '../../lib/edu-mgmt';
export default function ExcusedSelfCard(){
 const {request}=useMember(),q=useQuery<ExsData>('getMyExcused'),task=useAttendanceTask(),[reason,setReason]=useState(emptyReason),[busy,setBusy]=useState('');
 const reasonArea=useRef<HTMLDivElement>(null),[needsReason,setNeedsReason]=useState(false);
 const {error,notice,setError,setNotice}=task;
 useEffect(()=>{
   if(!error&&!notice)return;
   const timer=window.setTimeout(()=>{setError('');setNotice('');},2600);
   return()=>window.clearTimeout(timer);
 },[error,notice,setError,setNotice]);
 const result=error||notice?<p className="ex-self-toast" data-error={!!error} role={error?'alert':'status'}>{error||notice}</p>:null;
 const d=q.data;
 if(q.error)return <ErrorNote message={q.error} retry={q.reload}/>;
 if(!d)return <><Loading/>{result}</>;
 if(!d.enabled)return <p className="ex-self-empty">공무 보고는 아직 준비 중이에요.</p>;
 if(!d.eligible)return <p className="ex-self-empty">{d.reason||'공무 보고 대상이 아니에요.'}</p>;
 const value=excusedReasonValue(reason);
 const act=(kind:string,date:string,cancel:boolean)=>{
   if(!cancel&&!value){
     setNotice('');setError(reason.category==='기타'?'기타 사유를 직접 적어 주세요.':'공무 항목을 먼저 골라 주세요.');
     setNeedsReason(true);
     reasonArea.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
     reasonArea.current?.querySelector<HTMLElement>(reason.category==='기타'?'input':'select')?.focus({preventScroll:true});
     return;
   }
   setBusy(kind+date);void task.run(async()=>{if(cancel){await request('cancelMyExcused',{kind,date});task.setNotice('공무 결석 신고를 취소했어요');}else{const r=await request<{label:string}>('submitMyExcused',{kind,date,reason:value});task.setNotice(r.label+' 공무 결석으로 신고했어요');setReason(emptyReason);}q.reload();}).finally(()=>setBusy(''));};
 return <section className="ex-self-card" aria-label="공무 결석 보고"><strong className="ex-self-t">📋 {d.title}</strong><div className="ex-self-sub">{d.name} · {exsGroupText(d)} — 누르면 소속까지 자동으로 기록돼요</div>{d.note?<div className="ex-self-sub">ℹ️ {d.note}</div>:null}
  <div ref={reasonArea} className={'ex-self-reason'+(value?' done':needsReason?' need':'')}>
    <div className="ex-self-step">{value?'✅ ① 공무 항목: '+value:'① 먼저 공무 항목을 골라 주세요'}</div>
    <ExcusedReasonField options={d.reasonOptions||[]} value={reason} onChange={next=>{setNeedsReason(false);setReason(next);}} disabled={task.busy}/>
  </div>
  <div className="ex-self-step2">② 결석하는 날짜의 버튼을 눌러 주세요</div>
  {(d.kinds||[]).map(k=><div className={'ex-self-k '+(EM_THEME[k.kind]?.cls||'')} key={k.kind}><b className="ex-self-kt"><span>{EM_THEME[k.kind]?.icon}</span>{k.title}</b>{exsWindowText(k.kind)?<small className="ex-self-win">{exsWindowText(k.kind)}</small>:null}{k.dates.map(x=><div className="ex-self-row" key={x.date}><b>{x.label}</b><span className={x.mine?'on':''}>{exsLine(x)}</span>{x.ended?<b>종료</b>:x.mine?<button type="button" className="ex-self-btn line" disabled={task.busy} onClick={()=>act(k.kind,x.date,true)}>취소</button>:<button type="button" className="ex-self-btn" disabled={task.busy} onClick={()=>act(k.kind,x.date,false)}>{busy===k.kind+x.date?'신고하는 중…':'공무 결석으로 신고'}</button>}</div>)}</div>)}
  {result}</section>;
}
