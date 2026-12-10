'use client';
import Link from 'next/link';
import {FULL_MENU_PATH} from '../../lib/classic-navigation.mjs';
import {useSearchParams} from 'next/navigation';
import type {DialogAddress} from '../../lib/dialog-history';
import {Suspense,createContext,useCallback,useContext,useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {callApi,readApi,SessionExpired,type ReadAction} from '../../lib/api';
import {clearSession,EDUCATION_ONLY_ENTRY_NOTICE,expireSession,loadSession,saveGuestSession,MEMBER_KEY,TOKEN_KEY,type Session} from '../../lib/session';
import {ROOT_HISTORY_KEY} from '../../lib/root-history';
import {LOGIN_DEPTS} from '../../../shared/login-options.js';
import {cleanRoomCode} from '../../lib/rooms';
import LoginForm from '../LoginForm';
import AccountSettings from '../AccountSettings';
import {MemberContext,useMember} from '../MemberArea';
import {acceptPinSession} from '../../lib/account-settings';
import {requireCurrentSession,sameMemberAccess,useMemberSession} from '../../lib/use-member-session';
import type {MemberAccess} from '../../lib/contracts';
import {AppToast,ErrorNote,Loading,ExitNotice} from '../Ui';
import Rooms from './Rooms';
import RoomView from './RoomView';
import {ClassicAdminLayout} from '../presentation/ClassicAdminFrame';
import {OwnerBackupStatus} from '../backup/BackupStatus';
import type {EmAccess} from '../../lib/edu-mgmt';
import ClassicNavigation from '../presentation/ClassicNavigation';
import {ClassicIdentity} from '../presentation/ClassicIdentity';

type Request=<T>(action:string,body?:Record<string,unknown>)=>Promise<T>;
type Query=<T>(action:ReadAction,body?:Record<string,unknown>)=>Promise<T>;
const Context=createContext<{request:Request;query:Query;session:Session;isAdmin:boolean;canManageCourses:boolean;accessReady:boolean}|null>(null);
export function useRoomSession(){const value=useContext(Context);if(!value)throw Error('로그인을 확인해 주세요.');return value;}
export function OpeningRoomDialog({targetId,onClose,address,onRecordsChanged,initialTab}:{targetId:string;onClose:(message?:string)=>void;address?:DialogAddress;onRecordsChanged?:()=>void;initialTab?:'plans'|'hearts'}){
  const {session,access,request,query}=useMember();
  return <Context.Provider value={{session,request,query,isAdmin:access.isAdmin,canManageCourses:!!access.permissions.canManageCourses,accessReady:true}}>
    <RoomView targetId={targetId} onClose={onClose} address={address} onRecordsChanged={onRecordsChanged} initialTab={initialTab} inDialog/>
  </Context.Provider>;
}
export function useRoomQuery<T>(action:ReadAction,body:Record<string,unknown>={},enabled=true){
  const {query,session}=useRoomSession(),params=JSON.stringify(body),[version,setVersion]=useState(0);
  const key=JSON.stringify([session.token,action,params,version]),[result,setResult]=useState<{key:string;data:T|null;error:string;errorStatus?:number}>({key:'',data:null,error:''});
  useEffect(()=>{if(!enabled)return;let active=true;query<T>(action,JSON.parse(params)).then(data=>{if(active)setResult({key,data,error:''});}).catch(error=>{
    if(active)setResult({key,data:null,error:error.message,errorStatus:typeof error.status==='number'?error.status:error instanceof TypeError?0:undefined});
  });return()=>{active=false;};},[action,params,key,enabled,query]);
  const current=enabled&&result.key===key?result:null;
  return {data:current?.data??null,error:current?.error??'',errorStatus:current?.errorStatus,loading:enabled&&result.key!==key,reload:()=>setVersion(v=>v+1)};
}
function RoomAdminFrame({children,canViewBackup}:{children:ReactNode;canViewBackup:boolean}){
  const {isAdmin,canManageCourses,query}=useRoomSession(),params=useSearchParams(),opening=params.get('view')==='opening';
  const education=useRoomQuery<EmAccess>('eduMgmtAccess',{},isAdmin&&opening);
  return <ClassicAdminLayout isAdmin={isAdmin} showCourses={canManageCourses} showEducationReport={!!(education.data?.enabled&&education.data.visible)}>{opening&&!params.get('target')&&canViewBackup?<OwnerBackupStatus query={query}/>:null}{children}</ClassicAdminLayout>;
}
function SignedIn({session,logout,onRenewed,resetSessionView,pinNotice,dismissPinNotice,children}:{session:Session;logout:(message?:string)=>void;onRenewed:(expected:Session,next:Session)=>void;resetSessionView:(token:string)=>void;pinNotice:string;dismissPinNotice:()=>void;children:ReactNode}){
  const [verified,setVerified]=useState<{token:string;access:MemberAccess}|null>(null),[accountOpen,setAccountOpen]=useState(false),[accessReady,setAccessReady]=useState(false);
  const [accessError,setAccessError]=useState(''),[attempt,setAttempt]=useState(0);
  const access=verified?.access;
  const verifying=!!verified&&verified.token!==session.token;
  const isAdmin=!!access?.isAdmin,canManageCourses=!!access?.permissions.canManageCourses,tier=access?.roster?.tier;
  const request=useCallback<Request>(async<T,>(action:string,body:Record<string,unknown>={})=>{try{requireCurrentSession(session.token);const data=await callApi<T>(action,body,session.token);requireCurrentSession(session.token);if(data.error)throw Error(data.error);return data;}catch(error){requireCurrentSession(session.token);if(error instanceof SessionExpired)logout(error.message);throw error;}},[session.token,logout]);
  const query=useCallback<Request>(async<T,>(action:string,body:Record<string,unknown>={})=>{try{requireCurrentSession(session.token);const data=await readApi<T>(action as ReadAction,session.token,body);requireCurrentSession(session.token);if(data.error)throw Error(data.error);return data;}catch(error){requireCurrentSession(session.token);if(error instanceof SessionExpired)logout(error.message);throw error;}},[session.token,logout]);
  useEffect(()=>{
    if(session.account.guest||verified?.token===session.token)return;
    let active=true;setAccessError('');
    query<MemberAccess>('checkAdmin').then(result=>{
      if(!active||loadSession()?.token!==session.token)return;
      if(verified&&!sameMemberAccess(verified.access,result)){resetSessionView(session.token);return;}
      setVerified({token:session.token,access:result});
    }).catch(error=>{if(active&&verifying&&loadSession()?.token===session.token)setAccessError(error.message);}).finally(()=>{if(active)setAccessReady(true);});
    return()=>{active=false;};
  },[query,session.account.guest,session.token,verified,verifying,resetSessionView,attempt]);
  const refreshAccess=async()=>setVerified({token:session.token,access:await query<MemberAccess>('checkAdmin')});
  const renewPinSession=(result:{ok?:boolean;token?:string;pinVer?:string;ver?:string})=>{
    acceptPinSession(session,result,next=>onRenewed(session,next));
  };
  return <>{verifying?<main className="overview"><p role="status">로그인 정보를 확인하고 있어요.</p><ErrorNote message={accessError} retry={()=>setAttempt(n=>n+1)}/><button className="text-button" onClick={()=>logout()}>로그아웃</button></main>:null}<Context.Provider value={{request,query,session,isAdmin,canManageCourses,accessReady:accessReady||!!session.account.guest}}><ClassicIdentity name={session.account.name} tier={tier} logout={()=>logout()} openAccount={access?()=>setAccountOpen(true):undefined}><div className="classic-ui" hidden={verifying} style={verifying?{display:'none'}:undefined}><ExitNotice token={session.token}/><AppToast message={verifying?'':pinNotice} onDismiss={dismissPinNotice}/><a className="skip-link" href="#main-content">본문으로 이동</a>{!session.account.guest?<Suspense fallback={<div className="classic-nav-loading"/>}><ClassicNavigation name={session.account.name} tier={tier} isAdmin={isAdmin} logout={()=>logout()}/></Suspense>:<header className="site-header"><Link href="/rooms" className="brand">✦ 피드백방</Link><nav aria-label="주 메뉴">{!session.account.guest?<><Link href={FULL_MENU_PATH}>전체 메뉴</Link><Link href="/activities">활동 보고</Link></>:<span>{session.account.name}님 · 손님</span>}<button className="text-button" onClick={()=>logout()}>로그아웃</button></nav></header>}<main id="main-content" className="workspace classic-workspace"><Suspense fallback={<Loading/>}><RoomAdminFrame canViewBackup={access?.permissions.canViewBackupStatus===true}>{access?<MemberContext.Provider value={{session,access,request,query,refreshAccess,renewPinSession}}>{children}</MemberContext.Provider>:children}</RoomAdminFrame></Suspense></main>{accountOpen&&access?<MemberContext.Provider value={{session,access,request,query,refreshAccess,renewPinSession}}><AccountSettings onClose={()=>setAccountOpen(false)}/></MemberContext.Provider>:null}</div></ClassicIdentity></Context.Provider></>;
}
function GuestEntry({onBack,onLogin}:{onBack:()=>void;onLogin:(session:Session,code:string)=>void}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),pending=useRef(false),active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending.current)return;pending.current=true;const form=new FormData(event.currentTarget);setBusy(true);setError('');try{const data=await callApi<{token?:string;name:string}>('guestLogin',{memberId:form.get('memberId'),name:form.get('name'),dept:form.get('dept'),code:cleanRoomCode(String(form.get('code')||''))});if(data.error||!data.token)throw Error(data.error||'입장 정보를 확인해 주세요.');if(!active.current)return;onLogin(saveGuestSession(data.token,{memberId:'',name:data.name,dept:String(form.get('dept')||'')}),cleanRoomCode(String(form.get('code')||'')));}catch(error){setError((error as Error).message);}finally{pending.current=false;setBusy(false);}}
  return <main className="login-page"><section className="login-card"><h1>초대받은 손님 입장</h1><p>교사명단에 없는 분은 초대받은 방만 이용할 수 있어요.</p><form onSubmit={submit}><label>초대 코드<input name="code" required maxLength={9}/></label><label>부서<select name="dept" required><option value="">부서 선택</option>{LOGIN_DEPTS.map(dept=><option key={dept}>{dept}</option>)}</select></label><label>이름<input name="name" maxLength={20} required autoComplete="name"/></label><label>고유번호<input name="memberId" required inputMode="numeric" minLength={8} maxLength={40}/></label><ErrorNote message={error}/><button className="primary" disabled={busy}>{busy?'확인 중…':'손님으로 입장'}</button><button className="text-button" type="button" disabled={busy} onClick={onBack}>교사 입장</button></form></section></main>;
}
export default function RoomArea(){
  const [ready,setReady]=useState(false),[guest,setGuest]=useState(false),[message,setMessage]=useState('');
  const {session,viewKey,changeSession:setSession,renewSession,resetSessionView}=useMemberSession();
  const [route,setRoute]=useState({target:'',code:'',opening:false}),[pinNotice,setPinNotice]=useState('');
  const departedRooms=useRef(new Set<string>()),sessionToken=useRef('');
  const changeSession=useCallback((value:Session|null)=>{
    const token=value?.token||'';
    if(token!==sessionToken.current)departedRooms.current.clear();
    sessionToken.current=token;
    setSession(value);
  },[setSession]);
  const dismissPinNotice=useCallback(()=>setPinNotice(''),[]);
  const onRenewed=useCallback((expected:Session,next:Session)=>{sessionToken.current=next.token;renewSession(expected,next);setPinNotice('핀번호를 바꿨어요.');},[renewSession]);
  const logout=useCallback((message='')=>{if(message)expireSession();else clearSession();changeSession(null);setMessage(message);setPinNotice('');},[changeSession]);
  useEffect(()=>{
    const locationChanged=()=>{
      const url=new URL(location.href),target=url.searchParams.get('target')||'';
      // 직접 연 방의 앱 종료 안내용 기록에도 같은 방 주소가 남을 수 있다.
      if(target&&departedRooms.current.has(target)){
        url.searchParams.delete('target');
        url.searchParams.delete('code');
        if(url.hash.startsWith('#room='))url.hash='';
        const rootMarker=history.state?.[ROOT_HISTORY_KEY];
        history.replaceState(rootMarker?{[ROOT_HISTORY_KEY]:rootMarker}:null,'',url);
      }
      setRoute({target:url.searchParams.get('target')||'',code:cleanRoomCode(url.searchParams.get('code')||url.hash.match(/^#room=([^&]+)/)?.[1]||''),opening:url.searchParams.get('view')==='opening'});
    };
    const sync=()=>{
      const current=loadSession();
      if(current?.token.startsWith('e')){logout(EDUCATION_ONLY_ENTRY_NOTICE);setReady(true);return;}
      changeSession(current);setReady(true);
    };
    const changed=(e:StorageEvent)=>{if([TOKEN_KEY,MEMBER_KEY,null].includes(e.key))sync();};
    locationChanged();sync();window.addEventListener('storage',changed);window.addEventListener('popstate',locationChanged);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('popstate',locationChanged);};
  },[changeSession,logout]);
  const navigate=useCallback((target:string,replace=false,departedTarget?:string)=>{
    if(departedTarget)departedRooms.current.add(departedTarget);
    if(target)departedRooms.current.delete(target);
    const params=new URLSearchParams();
    if(new URLSearchParams(location.search).get('view')==='opening')params.set('view','opening');
    if(target)params.set('target',target);
    const url='/rooms'+(params.size?'?'+params.toString():'');
    if(replace)history.replaceState(null,'',url);
    else history.pushState(null,'',url);
    setRoute({target,code:'',opening:params.get('view')==='opening'});
  },[]);
  if(!ready)return <Loading/>;
  if(!session){
    if(guest&&!route.code)return <GuestEntry onBack={()=>setGuest(false)} onLogin={(value,code)=>{setRoute(previous=>({...previous,target:'',code}));changeSession(value);}}/>;
    return <LoginForm initialMessage={message} inviteCode={route.code} onGuestEntry={route.code?undefined:()=>setGuest(true)} onLogin={changeSession}/>;
  }
  return <SignedIn key={viewKey} session={session} logout={logout} onRenewed={onRenewed} resetSessionView={resetSessionView} pinNotice={pinNotice} dismissPinNotice={dismissPinNotice}><Rooms targetId={route.target} code={route.code} openingRequested={route.opening} navigate={navigate}/></SignedIn>;
}
