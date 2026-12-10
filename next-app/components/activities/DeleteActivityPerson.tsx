'use client';

import {useCallback,useId,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,Modal} from '../Ui';
import {maskName} from '../../lib/status-extra';

export type ActivityPersonToDelete={name:string;total:number;stage?:string;targetId?:string};

export default function DeleteActivityPerson({person,onClose,onDeleted}:{person:ActivityPersonToDelete;onClose:()=>void;onDeleted:(message:string)=>void}){
 const {request}=useMember();
 const lock=useRef(false),titleId=useId();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const dismissError=useCallback(()=>setError(''),[]);
 const name=maskName(person.name);
 async function remove(){
  if(lock.current)return;
  lock.current=true;
  setBusy(true);
  setError('');
  try{
   const result=await request<{deletedActivities:number}>('deleteTarget',{targetId:person.targetId||'',targetName:person.name});
   onDeleted(`${name} 님을 지웠어요 (기록 ${result.deletedActivities}건)`);
  }catch(error){
   setError('삭제 중 오류: '+(error as Error).message);
  }finally{
   lock.current=false;
   setBusy(false);
  }
 }
 return <Modal title="이 섭외자를 삭제할까요?" variant="sheet" sheetTitleId={titleId} onClose={onClose} busy={busy}>
  <section className="classic-activity-delete">
   <h2 id={titleId}>이 섭외자를 삭제할까요?</h2>
   <div className="classic-activity-delete-person"><span className="er-ava" aria-hidden="true">{person.name.charAt(0)}</span><b>{name}</b>{person.stage?<span>{person.stage}</span>:null}</div>
   <ul>
    <li>활동 기록 <b>{person.total}건</b>과 교육 이력이 모두 지워져요</li>
    {person.targetId?<li>섭외자 정보·단계 이력·단계향상 피드백·개강 계획과 피드백방도 함께 지워져요</li>:<li>내가 이 이름으로 남긴 기록이 지워져요</li>}
    <li>이번 달·올해 활동 건수에서도 빠져요</li>
    <li><strong>완전히 지워져서 되돌릴 수 없어요</strong></li>
   </ul>
   <AppToast message={error} error onDismiss={dismissError}/>
   <div className="classic-activity-delete-actions">
    <button type="button" className="act-btn-ghost" disabled={busy} onClick={onClose}>취소</button>
    <button type="button" className="primary danger" disabled={busy} onClick={()=>void remove()}>{busy?'지우는 중…':'영구 삭제'}</button>
   </div>
  </section>
 </Modal>;
}
