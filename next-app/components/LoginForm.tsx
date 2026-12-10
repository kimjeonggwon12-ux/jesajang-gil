'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {LOGIN_DEPTS} from '../../shared/login-options.js';
import {callApi} from '../lib/api';
import {clearSession,EDUCATION_ONLY_ENTRY_NOTICE,loadRememberedAccount,saveGuestSession,saveSession,type Account,type Session} from '../lib/session';

import ClassicAuthCover from './presentation/ClassicAuthCover';
import {takeEntry} from '../lib/entry-handoff';

type Mode='login'|'register'|'recover';
type LoginResult={ok?:boolean;token?:string;name?:string;pinVer?:string;eduOnly?:boolean;notListed?:boolean;mismatch?:string;needDept?:boolean};
const labels:Record<Mode,string>={login:'입장하기',register:'PIN 등록하고 입장',recover:'PIN 복구하고 입장'};
export default function LoginForm({onLogin,initialMessage='',onAttendance,inviteCode='',onGuestEntry,allowEducationOnly=false}:{onLogin:(session:Session)=>void;initialMessage?:string;onAttendance?:(identity:{memberId:string;name:string})=>void;inviteCode?:string;onGuestEntry?:()=>void;allowEducationOnly?:boolean}) {
  const [mode,setMode]=useState<Mode>('login'),[message,setMessage]=useState(initialMessage),[busy,setBusy]=useState(false);
  const attendanceOnly=!!onAttendance;
  const [book,setBook]=useState(attendanceOnly?'bk-gather bk-open bk-title bk-qr':''),[pinRequested,setPinRequested]=useState(false);
  useEffect(()=>{if(attendanceOnly||matchMedia('(prefers-reduced-motion: reduce)').matches){setBook('bk-gather bk-open bk-title'+(attendanceOnly?' bk-qr':''));return;}const timers=[setTimeout(()=>setBook('bk-gather'),30),setTimeout(()=>setBook('bk-gather bk-open'),1050),setTimeout(()=>setBook('bk-gather bk-open bk-title'),2350)];return()=>timers.forEach(clearTimeout);},[attendanceOnly]);
  const [remembered,setRemembered]=useState<Account|null>(null);
  const pending=useRef(false),form=useRef<HTMLFormElement>(null);
  const existingPin=mode==='login';
  useEffect(()=>{
    if(takeEntry('attendanceExit'))setMessage(current=>current||'출석이 끝났어요. 교사광장을 쓰려면 입장해 주세요.');
    const hint=takeEntry('hints');
    if(!hint){setRemembered(loadRememberedAccount());return;}
    for(const [key,value]of Object.entries(hint)){
      const field=form.current?.elements.namedItem(key);
      if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement)field.value=value;
    }
  },[]);
  const pinOnly=existingPin && !!remembered && !onAttendance;
  function choose(next:Mode) {
    setMode(next);setMessage('');
    for(const name of ['pin','confirmPin','code']){const input=form.current?.elements.namedItem(name);if(input instanceof HTMLInputElement)input.value='';}
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(pending.current)return;
    const formElement=event.currentTarget;
    const data=new FormData(formElement),field=(name:string)=>String(data.get(name)||'').trim();
    const memberId=field('memberId'),name=field('name'),dept=field('dept'),pin=field('pin');
    // QR은 이름·번호로 출석만 진행한다. 로그인 표/기억한 계정은 새로 만들지 않는다.
    if(onAttendance&&mode==='login'){
      const digits=memberId.replace(/\D/g,''),nm=name.replace(/\s/g,'');
      if(!nm||digits.length<5){setMessage('이름과 고유번호를 확인해 주세요.');return;}
      onAttendance({memberId:digits.padStart(13,'0'),name:nm});return;
    }
    if(!memberId||!name){
      const input=formElement.elements.namedItem(!memberId?'memberId':'name');
      if(input instanceof HTMLInputElement){
        input.classList.add('pd-err');
        setTimeout(()=>input.classList.remove('pd-err'),800);
        input.focus();
      }
      return;
    }
    if(mode!=='login' && (pin!==field('confirmPin')||!/^\d{6}$/.test(pin))){setMessage('새 PIN은 같은 숫자 6자리로 두 번 입력해 주세요.');return;}
    if(mode==='login'&&(pinOnly||pin)&&!/^\d{4,6}$/.test(pin)){setMessage('PIN을 입력해 주세요.');return;}
    const code=field('code');
    if(mode==='recover'&&code&&!dept){setMessage('부서를 골라 주세요.');return;}
    pending.current=true;setBusy(true);setMessage('');
    try {
      const r=await callApi<LoginResult>(mode==='register'?'registerPin':mode==='recover'?'recoverPin':'verifyLogin',{
        memberId,name,dept,pin,...(mode==='register'?{phone:field('phone')}:mode==='recover'?{code}:{})});
      if(r.ok&&r.token){
        if(!allowEducationOnly&&(r.eduOnly||r.token.startsWith('e'))){
          setMessage(EDUCATION_ONLY_ENTRY_NOTICE);return;
        }
        const session=saveSession(r.token,{memberId,name:r.name||name,dept},r.pinVer);
        onLogin(session);return;
      }
      if(mode==='login'&&r.notListed&&dept&&inviteCode){
        const guest=await callApi<LoginResult>('guestLogin',{memberId,name,dept,code:inviteCode});
        if(guest.ok&&guest.token){
          onLogin(saveGuestSession(guest.token,{memberId:'',name:guest.name||name,dept}));
          return;
        }
        setMessage(guest.error||'초대 링크를 확인해 주세요.');
        return;
      }
      if(mode==='login'&&r.needPin){
        setPinRequested(true);
        const input=formElement.elements.namedItem('pin');
        if(input instanceof HTMLInputElement)input.value='';
      }
      if(r.needsRegistration)choose('register');else if(r.needsRecovery)choose('recover');
      else if(pinOnly&&(r.notListed||r.mismatch||r.needDept)){clearSession();setRemembered(null);}
      setMessage(r.error||'입력한 정보를 확인해 주세요.');
    }catch{setMessage('서버에 연결하지 못했어요. 잠시 후 다시 눌러 주세요.');}
    finally{pending.current=false;setBusy(false);}
  }
  return <div className="classic-ui"><main id="loginPanel"><div id="pdSplash" className={'pd-screen pd-with-form '+book}><ClassicAuthCover/>
    <form id="pdForm" className="classic-auth-form" ref={form} noValidate onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy}><legend className="sr-only">로그인 정보</legend>
        {pinOnly&&<p className="help">이 기기에 저장된 계정으로 입장해요. PIN을 입력해 주세요. <button type="button" className="text-button" onClick={()=>{clearSession();setRemembered(null);choose('login');}}>다른 계정으로 입장</button></p>}
        <div key={remembered?.memberId||'new'} hidden={pinOnly}>
          <label className="pd-label" htmlFor="dept">부서</label><select className="pd-input" id="dept" name="dept" required={!onAttendance||mode!=='login'} defaultValue={remembered?.dept||''}><option value="" disabled>부서를 고르세요</option>{LOGIN_DEPTS.map(dept=><option key={dept}>{dept}</option>)}</select>
          <label className="pd-label" htmlFor="name">이름</label><input className="pd-input" id="name" name="name" autoComplete="name" maxLength={80} placeholder="이름 (한글)" defaultValue={remembered?.name} required />
          <label className="pd-label" htmlFor="memberId">고유번호</label><input className="pd-input" id="memberId" name="memberId" inputMode="numeric" autoComplete="username" minLength={onAttendance?5:8} maxLength={40} placeholder="13자리 숫자 (- 생략)" defaultValue={remembered?.memberId} required />
        </div>
        <div className="auth-tabs" aria-label="입장 방법">{(['login','register','recover'] as const).map(value=><button key={value} type="button" aria-pressed={mode===value} disabled={busy} onClick={()=>{choose(value);if(value==='login')setPinRequested(true);}}>{value==='login'?'PIN으로 입장':value==='register'?'처음 PIN 등록':'PIN 복구'}</button>)}</div>
        {mode==='register'?<><p className="help">부서·이름·고유번호를 확인합니다. 기존 전화번호가 있으면 대조하고, 없으면 입력한 번호와 PIN을 등록합니다.</p><label className="pd-label" htmlFor="phone">휴대전화 번호</label><input className="pd-input" id="phone" name="phone" type="tel" autoComplete="tel" maxLength={20} placeholder="본인 휴대전화 번호" required /></>:null}
        {mode==='recover'?<><p className="help">PIN을 잊었다면 교육·전도 담당자가 등록된 전화번호로 연락해 확인한 뒤 복구해 드립니다. 다른 사람이 먼저 등록했거나 번호가 바뀌었어도 담당자에게 문의해 주세요. 받은 복구 코드는 30분 동안 한 번 사용할 수 있어요.</p><label className="pd-label" htmlFor="code">담당자가 발급한 복구 코드</label><input className="pd-input" id="code" name="code" autoComplete="one-time-code" maxLength={30} placeholder="XXXX-XXXX-XXXX-XXXX" required /></>:null}
        {!existingPin?<p className="help">이 PIN은 다음에 로그인할 때 다시 써요. 꼭 기억해 주세요. 잊어버려 새 PIN을 정하려면 교육·전도 담당자의 본인 확인이 필요해요.</p>:null}
        {!existingPin||pinRequested||pinOnly?<><label className="pd-label" htmlFor="pin">{existingPin?'핀번호':'새 PIN (숫자 6자리)'}</label><input className="pd-input" key={mode} id="pin" name="pin" placeholder={existingPin?'숫자 4~6자리':undefined} type="password" inputMode="numeric" autoComplete={existingPin?'current-password':'new-password'} pattern={existingPin?'[0-9]{4,6}':'[0-9]{6}'} minLength={existingPin?4:6} maxLength={6} required={!existingPin||pinOnly} /></>:null}

        {mode!=='login'?<><label className="pd-label" htmlFor="confirmPin">새 PIN 한 번 더</label><input className="pd-input" id="confirmPin" name="confirmPin" type="password" inputMode="numeric" autoComplete="new-password" minLength={6} maxLength={6} required /></>:null}
      </fieldset>
      {message?<p className="error" role="alert">{message}</p>:null}
      <button className="pd-enter" disabled={busy} type="submit">{busy&&existingPin?'확인 중…':labels[mode]}</button><div className="pd-loading" style={{visibility:busy?'visible':'hidden'}} aria-hidden={!busy}><i/><span>{existingPin?'입장 중...':'명단 확인 중...'}</span></div>
      {inviteCode?<p className="help">피드백방 초대 링크로 오셨어요. 교사명단에 없는 분은 초대받은 방에 손님으로 들어가요.</p>:null}
      {onGuestEntry?<button className="text-button" type="button" disabled={busy} onClick={onGuestEntry}>초대받은 손님</button>:null}
    </form></div></main></div>;
}
