'use client';

import {useId,useRef,useState,type FormEvent} from 'react';
import {useQuery} from '../../lib/use-query';
import {useMember} from '../MemberArea';
import {ErrorNote,Modal} from '../Ui';

type Contacts={name:string;depts:string[];contacts:{phone:string;source:string;disputed:boolean}[]};
const SOURCES:Record<string,string>={
  self_reported:'최초 등록한 번호',
  existing_roster:'최초 등록 때 명단과 대조한 번호',
  admin_roster:'관리자 명단 번호',
  teacher_profile:'교사 프로필 번호',
};
const REASONS=['PIN 분실','선등록 신고','명단 연락처 확인'];

export default function PinRecovery({onClose}:{onClose:()=>void}){
  const {request,access}=useMember();
  const canAssign=!!access.permissions.canAssignPin;
  const id=useId(),pending=useRef(false);
  const [target,setTarget]=useState(''),[selected,setSelected]=useState('');
  const [reason,setReason]=useState(REASONS[0]),[confirmed,setConfirmed]=useState(false);
  const [newPin,setNewPin]=useState(''),[assigned,setAssigned]=useState('');
  const [adminPin,setAdminPin]=useState(''),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[code,setCode]=useState('');
  const contacts=useQuery<Contacts>('getPinRecoveryContact',{targetId:selected},!!selected&&!code);

  function checkContact(){
    if(!target.trim()){setError('대상자의 고유번호를 확인해 주세요.');return;}
    setConfirmed(false);
    setError('');
    if(selected===target.trim())contacts.reload();
    else setSelected(target.trim());
  }

  async function issue(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(pending.current)return;
    pending.current=true;
    setBusy(true);
    setError('');
    try{
      const result=await request<{recoveryCode?:string;assigned?:boolean;name?:string}>('resetPin',{targetId:target.trim(),reason,identityConfirmed:confirmed,adminPin,...(canAssign&&newPin?{newPin}:{})});
      if(result.assigned)setAssigned(result.name||'대상자');
      else setCode(result.recoveryCode||'');
    }catch(error){
      setError(error instanceof Error?error.message:'복구 코드를 발급하지 못했어요.');
    }finally{
      setAdminPin('');
      setBusy(false);
      pending.current=false;
    }
  }

  return <Modal title={assigned?'PIN을 지정했어요':code?'복구 코드가 발급됐어요':'교사 PIN 복구'} sheetTitleId={id+'-heading'} variant="sheet" onClose={onClose} busy={busy}>
    <div className="classic-pin-sheet">
      {assigned?<><h3 id={id+'-heading'}>{assigned}님의 PIN을 지정했어요</h3>
        <p className="recovery-code">{newPin}</p>
        <p>기한 없이 이 번호로 바로 입장할 수 있어요. 확인한 본인에게만 전달하고, 입장한 뒤 본인이 PIN을 바꾸도록 안내해 주세요.</p>
      </>:code?<><h3 id={id+'-heading'}>복구 코드가 발급됐어요</h3>
        <p>30분 동안 한 번 사용할 수 있어요. 이 화면을 닫으면 다시 볼 수 없어요.</p>
        <p className="recovery-code">{code}</p>
        <p>확인한 본인에게 전달해 주세요. 대상자는 입장 화면에서 ‘PIN 복구’를 선택해 새 PIN을 정하면 됩니다.</p>
      </>:<><h3 id={id+'-heading'}>교사 PIN 복구</h3>
        <p>등록된 전화번호로 연락해 본인을 확인한 뒤 발급해 주세요. 대면 확인도 가능합니다. 발급 즉시 대상자의 기존 PIN과 로그인이 중지됩니다.</p>
        <form noValidate onSubmit={issue}><fieldset disabled={busy}>
          <label htmlFor={id+'-target'}>대상자 고유번호</label>
          <input id={id+'-target'} className="classic-pin-field" inputMode="numeric" autoComplete="off" maxLength={40} placeholder="대상자 고유번호" value={target} onChange={event=>{setTarget(event.target.value);setSelected('');setConfirmed(false);setError('');}}/>
          <button type="button" className="kko-btn-outline" disabled={contacts.loading} onClick={checkContact}>등록 연락처 확인</button>
          <div aria-live="polite">
            {contacts.loading?<p>연락처를 확인하고 있어요.</p>:null}
            <ErrorNote message={contacts.error}/>
            {contacts.data?<div className="classic-pin-contacts">
              <strong>{contacts.data.name} · {contacts.data.depts.join(' / ')}</strong>
              {contacts.data.contacts.length?contacts.data.contacts.map(contact=><div key={contact.phone}>
                {contact.phone} · {SOURCES[contact.source]||'등록 번호'}
                {contact.disputed?<strong className="error block">선등록 신고된 번호입니다. 대상자를 별도로 확인해 주세요.</strong>:null}
              </div>):<div>등록된 전화번호가 없어요. 대상자를 직접 확인해 주세요.</div>}
            </div>:null}
          </div>
          <label htmlFor={id+'-reason'}>복구 사유</label>
          <select id={id+'-reason'} className="cal-inp" value={reason} onChange={event=>{setReason(event.target.value);setConfirmed(false);}}>{REASONS.map(value=><option key={value}>{value}</option>)}</select>
          <p>선등록 신고라면 등록 번호도 다른 사람의 것일 수 있으니, 대상자를 별도로 확인해 주세요.</p>
          <label className="classic-pin-show"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/> 등록 번호로 연락하거나 직접 만나 본인임을 확인했습니다</label>
          {canAssign?<><label htmlFor={id+'-new'}>지정할 PIN (숫자 6자리)</label>
            <input id={id+'-new'} className="classic-pin-field" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="비워 두면 30분 복구 코드 발급" value={newPin} onChange={event=>setNewPin(event.target.value.replace(/\D/g,''))}/></>:null}
          <label htmlFor={id+'-admin'}>내 PIN 재확인</label>
          <input id={id+'-admin'} className="classic-pin-field" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,6}" maxLength={6} value={adminPin} onChange={event=>setAdminPin(event.target.value)} required/>
          <ErrorNote message={error}/>
          <button type="submit" className="kko-btn-main" disabled={busy}>{busy?'처리 중…':canAssign&&newPin?'이 번호로 PIN 지정':'복구 코드 발급'}</button>
        </fieldset></form>
      </>}
      <button type="button" className="kko-btn-outline" disabled={busy} onClick={onClose}>닫기</button>
    </div>
  </Modal>;
}
