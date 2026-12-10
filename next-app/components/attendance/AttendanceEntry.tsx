'use client';
import {appStorage} from '../../../shared/app-path.mjs';
import Link from 'next/link';
import {useSearchParams,useRouter} from 'next/navigation';
import MemberArea from '../MemberArea';
import LoginForm from '../LoginForm';
import ClassicNavigation,{MobileMenuPlacement,MobileMenuSlot} from '../presentation/ClassicNavigation';
import {ClassicIdentity,ClassicAccountActions} from '../presentation/ClassicIdentity';
import Activities from '../activities/Activities';
import {Modal} from '../Ui';
import {useCallback,useEffect,useId,useState} from 'react';
import {readApi,SessionExpired} from '../../lib/api';
import {loadSession,MEMBER_KEY,TOKEN_KEY,type Session} from '../../lib/session';
import {rememberEntry} from '../../lib/entry-handoff';
import type {MemberAccess} from '../../lib/contracts';
import {ATTENDANCE_RECORDS_PATH,attendanceId,attendanceMemberId,type AttendanceIdentity} from '../../lib/attendance';
import AttendanceCheck from './AttendanceCheck';
// QR 안의 재입장 입력 보조일 뿐, 인증 표나 PIN은 저장하지 않는다.
const QR_HINT='ts_attendance_entry_v1';
function forgetQrHint(){try{appStorage(sessionStorage).removeItem(QR_HINT);}catch{}}
function qrHint():AttendanceIdentity|null{try{const v=JSON.parse(appStorage(sessionStorage).getItem(QR_HINT)||'null');return v&&typeof v.name==='string'&&v.name.length>0&&v.name.length<=80&&typeof v.memberId==='string'&&/^\d{13,40}$/.test(v.memberId)?{name:v.name,memberId:v.memberId,token:''}:null;}catch{return null;}}

export default function AttendanceEntry(){const params=useSearchParams(),id=attendanceId(params.get('meeting')||params.get('attend')||''),method=params.get('method')==='scan'?'scan':params.get('method')==='self'?'self':'qr';return <div className="classic-ui classic-attendance-entry">{id?<Entry key={id+'|'+method} meetingId={id} method={method}/>:<section className="panel"><h1>출석 QR을 확인해 주세요</h1><p>모임 화면의 QR을 다시 찍거나 출석 링크를 열어 주세요.</p><Link href={ATTENDANCE_RECORDS_PATH}>내 출석으로 이동</Link></section>}</div>;}
function Entry({meetingId,method}:{meetingId:string;method:string}){
 const router=useRouter();
 const titleId=useId();
 const [snapshot,setSnapshot]=useState<{key:string;session:Session|null}|null>(null),[identity,setIdentity]=useState<AttendanceIdentity|null>(null),[ready,setReady]=useState(false),[loadedKey,setLoadedKey]=useState<string|null>(null),[message,setMessage]=useState(''),[guestClosed,setGuestClosed]=useState(false);
 useEffect(()=>{
  const sync=()=>{const session=loadSession(),key=session?.token||'';setSnapshot(old=>old&&old.key===key?old:{key,session});};
  const changed=(e:StorageEvent)=>{if(e.key===TOKEN_KEY||e.key===MEMBER_KEY||e.key===null)sync();};
  sync();window.addEventListener('storage',changed);window.addEventListener('focus',sync);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('focus',sync);};
 },[]);
 useEffect(()=>{
  if(!snapshot)return;let active=true;setReady(false);setLoadedKey(snapshot.key);setIdentity(null);setMessage('');setGuestClosed(false);
  const session=snapshot.session;
  if(!session||session.account.guest||!session.token.startsWith('m')){setIdentity(qrHint());setReady(true);return;}
  readApi<MemberAccess>('checkAdmin',session.token).then(r=>{if(!active||(loadSession()?.token||'')!==snapshot.key)return;if(r.error)throw Error(r.error);const value={name:r.name,memberId:attendanceMemberId(session.account.memberId),token:session.token};setIdentity(value);setReady(true);}).catch(e=>{if(!active)return;setMessage(e instanceof SessionExpired?'로그인이 만료됐어요. 출석만 하려면 이름과 고유번호를 입력해 주세요.':(e instanceof Error?e.message:'로그인 정보를 확인하지 못했어요.'));setReady(true);});return()=>{active=false;};
 },[snapshot]);
 const current=useCallback(()=>snapshot!==null&&(loadSession()?.token||'')===snapshot.key,[snapshot]);
 if(!ready||!snapshot||loadedKey!==snapshot.key)return <p role="status">출석 정보를 확인하고 있어요.</p>;
 if(identity){
  const close=()=>{
   forgetQrHint();
   if(identity.token){router.replace('/activities');return;}
   setGuestClosed(true);
  };
  const goHome=()=>{
   forgetQrHint();
   rememberEntry({attendanceExit:true},'');
   router.replace('/');
  };
  const sheet=<Modal title="모임 출석" sheetTitleId={titleId} variant="sheet" focusContent onClose={close}><AttendanceCheck key={snapshot.key+'|'+identity.memberId+'|'+identity.token} titleId={titleId} meetingId={meetingId} method={method} identity={identity} current={current} onChange={()=>{forgetQrHint();setIdentity(null);setMessage('이름과 고유번호를 다시 확인해 주세요.');}}/><MobileMenuSlot className="att-mobile-menu"/></Modal>;
  if(identity.token)return <MemberArea><Activities/>{sheet}</MemberArea>;
  return <MobileMenuPlacement><ClassicIdentity name={identity.name} logout={goHome}><div className="classic-attendance-empty"><ClassicNavigation name={identity.name} isAdmin={false} logout={goHome}/><header className="classic-attendance-header"><b>교사광장</b><ClassicAccountActions/></header>{guestClosed?null:sheet}</div></ClassicIdentity></MobileMenuPlacement>;
 }
 return <LoginForm initialMessage={message} onAttendance={value=>{if(current()){try{appStorage(sessionStorage).setItem(QR_HINT,JSON.stringify(value));}catch{}setIdentity({...value,token:''});}}} onLogin={session=>setSnapshot({key:session.token,session})}/>;
}
