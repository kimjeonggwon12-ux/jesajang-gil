'use client';
import {useEffect,useId,useRef} from 'react';
import type {ActivityStageChange} from '../../lib/activities';
import {maskName} from '../../lib/status-extra';

export default function ActivityStageNotice({change,onClose}:{change:ActivityStageChange;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),title=useId();
 const center=change.to==='센터소개';
 const bonus=center?'센터 소개 완료! 🏆':change.to==='복음방'?'복음방 인도 완료! 🎉':'';
 useEffect(()=>{
  const element=dialog.current;
  element?.showModal();
  const timer=window.setTimeout(()=>element?.close(),2000);
  return ()=>window.clearTimeout(timer);
 },[change]);
 return <dialog className="activity-stage-notice" ref={dialog} aria-labelledby={title} onClose={onClose} onClick={event=>{if(event.currentTarget===event.target)event.currentTarget.close();}}>
  <div className="activity-stage-card">
   <div className="activity-stage-emoji" aria-hidden="true">{center?'🏆':'🎉'}</div>
   <h2 id={title}>{maskName(change.name)}님이 {change.from} → {change.to}로 올라갔어요!</h2>
   <p>{bonus}</p>
   <form method="dialog"><button type="submit" className="primary">확인</button></form>
  </div>
 </dialog>;
}
