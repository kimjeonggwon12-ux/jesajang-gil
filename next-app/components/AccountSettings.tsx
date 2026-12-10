'use client';
import {useId,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {FULL_MENU_PATH} from '../lib/classic-navigation.mjs';
import {useClassicIdentity} from './presentation/ClassicIdentity';
import {useMember} from './MemberArea';
import {useQuery} from '../lib/use-query';
import {ErrorNote,Loading,Modal} from './Ui';
import GrowthGuide from './home/GrowthGuide';
import PinRecovery from './roster/PinRecovery';
import type {TierStatus} from '../lib/contracts';
import {TIER_GUIDE} from '../lib/growth-guide';

function PinSettings({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}) {
 const {request,renewPinSession}=useMember(),status=useQuery<{hasPin:boolean}>('pinStatus');
 const [oldPin,setOldPin]=useState(''),[pin,setPin]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pending=useRef(false),headingId=useId();
 async function submit(event:FormEvent){
  event.preventDefault();if(pending.current)return;
  const newPin=pin.trim(),currentPin=oldPin.trim();
  if(!/^\d{6}$/.test(newPin)){setError('새 PIN은 숫자 6자리로 넣어 주세요.');return;}
  if(newPin!==confirm.trim()){setError('새 핀번호 두 번이 서로 달라요.');return;}
  if(!/^\d{4,6}$/.test(currentPin)){setError('현재 PIN을 입력해 주세요.');return;}
  pending.current=true;setBusy(true);setError('');
  try{const result=await request<{ok?:boolean;token?:string;pinVer?:string;ver?:string}>('setPin',{oldPin:currentPin,pin:newPin});renewPinSession(result);onSaved();}
  catch(e){setError(e instanceof TypeError?'연결이 원활하지 않아요.':e instanceof Error?e.message:'저장하지 못했어요.');}finally{pending.current=false;setBusy(false);}
 }
 return <Modal title="핀번호 바꾸기" sheetTitleId={headingId} variant="sheet" onClose={onClose} busy={busy}>
  <div className="classic-pin-sheet">
   <h3 id={headingId}>🔒 핀번호 바꾸기</h3>
   <ErrorNote message={status.error?'핀번호 상태를 확인하지 못했어요. 잠시 후 다시 열어 주세요.':''} retry={status.reload}/>
   {status.loading?<Loading/>:status.data?.hasPin?<form noValidate onSubmit={submit}>
    <p>지금 핀번호가 정해져 있어요. 현재 PIN을 확인하고 새 PIN으로 바꿀 수 있어요.</p>
    <fieldset disabled={busy}>
     <input className="classic-pin-field" aria-label="지금 핀번호" placeholder="지금 핀번호" type={show?'text':'password'} inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} autoComplete="current-password" required value={oldPin} onChange={event=>setOldPin(event.target.value)}/>
     <input className="classic-pin-field" aria-label="고칠 새 PIN (숫자 6자리)" placeholder="고칠 새 PIN (숫자 6자리)" type={show?'text':'password'} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" required value={pin} onChange={event=>setPin(event.target.value)}/>
     <input className="classic-pin-field" aria-label="새 핀번호 한 번 더" placeholder="새 핀번호 한 번 더" type={show?'text':'password'} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" required value={confirm} onChange={event=>setConfirm(event.target.value)}/>
     <p>이 PIN은 다음에 로그인할 때 다시 써요. 꼭 기억해 주세요. 잊어버려 새 PIN을 정하려면 교육·전도 담당자의 본인 확인이 필요해요.</p>
     <label className="classic-pin-show"><input type="checkbox" checked={show} onChange={event=>setShow(event.target.checked)}/> 숫자 보이기</label>
     <ErrorNote message={error}/>
     <button type="submit" className="kko-btn-main">바꾸기</button>
    </fieldset>
   </form>:status.data?<p>PIN 최초 등록 또는 담당자 복구가 필요해요. 입장 화면에서 진행해 주세요.</p>:null}
   <button type="button" className="kko-btn-outline" disabled={busy} onClick={onClose}>닫기</button>
  </div>
 </Modal>;
}

const gradeIcons:Record<string,string>={'휴교사':'⚪','활동교사':'🟡','정교사':'🟢','우수교사':'🟣','기타':'🙋'};
function AccountGrade({data,onGuide}:{data:TierStatus|undefined;onGuide:()=>void}){
 const {access}=useMember();
 const tier=data?.tier||access.roster?.tier;
 if(!tier)return null;
 const goal=data?.activeGoal||4,count=Math.min(data?.recentRecords||0,goal);
 return <section className="account-grade" data-grade={tier}>
   <small>지금 내 등급</small>
   <strong>{gradeIcons[tier]} {tier}</strong>
   <p>{TIER_GUIDE[tier]?.who}</p>
   {data?.otherPending?<p>교육 출석 {Math.min(data.otherAttend||0,data.otherGoal||2)}/{data.otherGoal||2}번 · 이번 달 기록 {count}/{goal}건</p>
      :data&&['휴교사','활동교사'].includes(tier)?<p>이번 달 활동 기록 <b>{count}/{goal}건</b></p>
      :data?.leadGoal?<p>최근 1년 센터 인도 <b>{data.leadCount||0}/{data.leadGoal}명</b></p>:null}
   <button type="button" className="account-grade-condition" disabled={!data} onClick={onGuide}>등급 조건 보기 ›</button>
 </section>;
}

export default function AccountSettings({onClose}:{onClose?:()=>void}){
 const {access,session}=useMember(),identity=useClassicIdentity();
 const {data:tier}=useQuery<TierStatus>('getMyTierStatus');
 const [view,setView]=useState<'pin'|'recovery'|'growth'|null>(null);
 const content=<div className="classic-account-sheet" data-pin-open={!!view}>
   <div className="account-profile"><span aria-hidden="true">🍇</span><div><strong>{access.name}</strong><p>{session.account.memberId}</p></div></div>
   <AccountGrade data={tier||undefined} onGuide={()=>setView('growth')}/>
   <p className="account-device">이 기기에 입장 정보가 저장돼 있어요. 로그인이 만료되면 PIN을 다시 확인해요.</p>
   <button type="button" className="kko-btn-outline" onClick={()=>setView('pin')}>🔒 PIN 변경</button>
   {access.permissions.canManageRoster?<button type="button" className="kko-btn-outline" onClick={()=>setView('recovery')}>🔓 교사 PIN 복구 (관리자)</button>:null}
   <button type="button" className="kko-btn-outline" onClick={()=>identity?.logout()}>🏠 홈으로 (표지부터 다시 시작)</button>
   {onClose?<button type="button" className="kko-btn-main" onClick={onClose}>닫기</button>:<div className="toolbar"><Link href={FULL_MENU_PATH}>전체 메뉴</Link></div>}
 </div>;
 const closeChild=()=>{setView(null);onClose?.();};
 return <>{onClose?(!view?<Modal title="내 계정" variant="sheet" onClose={onClose}>{content}</Modal>:null):content}
  {view==='growth'&&tier?<GrowthGuide tier={tier} openOnly onClose={()=>{setView(null);onClose?.();}}/>:null}
  {view==='pin'?<PinSettings onClose={closeChild} onSaved={closeChild}/>:null}
  {view==='recovery'&&access.permissions.canManageRoster?<PinRecovery onClose={closeChild}/>:null}
 </>;
}
