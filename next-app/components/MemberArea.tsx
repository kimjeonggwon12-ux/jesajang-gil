'use client';
import {useAppPathname as usePathname} from '../lib/use-app-pathname';
import {appPath,appStorageKey} from '../../shared/app-path.mjs';
import {Suspense,createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type Dispatch,type ReactNode,type SetStateAction} from 'react';

import {callApi,readApi,SessionExpired,type ReadAction} from '../lib/api';
import {clearSession,EDUCATION_ONLY_ENTRY_NOTICE,expireSession,loadSession,MEMBER_KEY,TOKEN_KEY,type Session} from '../lib/session';
import type {MemberAccess} from '../lib/contracts';
import {orgAnalysisScope,retainOrgAnalysisScope} from '../lib/org-analysis-view';
import LoginForm from './LoginForm';
import {AppToast,ExitNotice} from './Ui';
import AccountSettings from './AccountSettings';
import {ClassicIdentity} from './presentation/ClassicIdentity';
import {acceptPinSession,logVisitOnce} from '../lib/account-settings';
import {requireCurrentSession,sameMemberAccess,useMemberSession} from '../lib/use-member-session';
import ClassicAdminFrame from './presentation/ClassicAdminFrame';
import ClassicNavigation,{MobileMenuPlacement} from './presentation/ClassicNavigation';
import ExcusedSelfCard from './home/ExcusedSelfCard';
import legacySurfaceStyles from './entry/LegacySurfaces.module.css';

type Request = <T>(action:string,body?:Record<string,unknown>)=>Promise<T>;
type Query = <T>(action:ReadAction,body?:Record<string,unknown>)=>Promise<T>;
export type CoachingTab='student'|'teacher'|'requests'|'inbox';
type MemberView={coachingTab?:CoachingTab;teacherDraft?:string;reportRoom?:{dept:string;region:string}};
type MemberContextValue={session:Session;access:MemberAccess;request:Request;query:Query;refreshAccess:()=>Promise<void>;renewPinSession:(result:{ok?:boolean;token?:string;pinVer?:string;ver?:string})=>void;view?:MemberView};
export const MemberContext=createContext<MemberContextValue|null>(null);
export function useMember(){const value=useContext(MemberContext);if(!value)throw Error('인증 화면 안에서 사용해야 합니다.');return value;}

export type ConnectionTab='mine'|'find'|'helps';
type ConnectionView={tab:ConnectionTab;helpKeyword:string;helpFilters:{expanded:boolean;role:string;item:string;region:string;dept:string}};
const ConnectionViewContext=createContext<{view:ConnectionView;setView:Dispatch<SetStateAction<ConnectionView>>}|null>(null);
export function useConnectionView(){const value=useContext(ConnectionViewContext);if(!value)throw Error('인증 화면 안에서 사용해야 합니다.');return value;}

function VerifiedArea({session,logout,children,onRenewed,resetSessionView,notice,dismissNotice,standalone}:{standalone:boolean;session:Session;logout:(message?:string)=>void;children:ReactNode;onRenewed:(expected:Session,next:Session)=>void;resetSessionView:(token:string)=>void;notice:string;dismissNotice:()=>void}) {
  const eduOnly=session.token.startsWith('e');
  const pathname=usePathname();
  const bibleOpen=pathname==='/bible';
  const [bibleVisited,setBibleVisited]=useState(bibleOpen);
  useEffect(()=>{if(bibleOpen)setBibleVisited(true);},[bibleOpen]);
  useEffect(()=>{document.getElementById('main-content')?.scrollTo(0,0);},[pathname]);
  const [accountOpen,setAccountOpen]=useState(false);
  const savedView=useRef<MemberView>({});
  // 이 로그인 화면 트리가 살아 있는 동안만 연결과 검색어를 기억한다.
  const [connectionView,setConnectionView]=useState<ConnectionView>({tab:'find',helpKeyword:'',helpFilters:{expanded:false,role:'',item:'',region:'',dept:''}});
  const connectionViewValue=useMemo(()=>({view:connectionView,setView:setConnectionView}),[connectionView]);
  const [verified,setVerified]=useState<{token:string;access:MemberAccess}|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  const access=verified?.access;
  const verifying=!!access&&verified.token!==session.token;
  useEffect(()=>{if(access&&!verifying)retainOrgAnalysisScope(session.token,orgAnalysisScope(access));},[access,session.token,verifying]);
  const request=useCallback<Request>(async<T,>(action:string,body:Record<string,unknown>={})=>{
    try {requireCurrentSession(session.token);const result=await callApi<T>(action,body,session.token);requireCurrentSession(session.token);if(result.error)throw Error(result.error);return result;}
    catch(error){requireCurrentSession(session.token);if(error instanceof SessionExpired)logout(error.message);throw error;}
  },[session.token,logout]);
  const query=useCallback<Query>(async<T,>(action:ReadAction,body:Record<string,unknown>={})=>{
    try {requireCurrentSession(session.token);const result=await readApi<T>(action,session.token,body);requireCurrentSession(session.token);if(result.error)throw Error(result.error);return result;}
    catch(error){requireCurrentSession(session.token);if(error instanceof SessionExpired)logout(error.message);throw error;}
  },[session.token,logout]);
  const refreshAccess=useCallback(async()=>{const result=await request<MemberAccess>('checkAdmin');setVerified({token:session.token,access:result});},[request,session.token]);
  useEffect(()=>{
    if(eduOnly||verified?.token===session.token)return;
    let active=true;setError('');
    readApi<MemberAccess>('checkAdmin',session.token).then(result=>{
      if(!active||loadSession()?.token!==session.token)return;
      if(result.error)throw Error(result.error);
      if(verified&&!sameMemberAccess(verified.access,result)){resetSessionView(session.token);return;}
      setVerified({token:session.token,access:result});
    }).catch(error=>{if(!active||loadSession()?.token!==session.token)return;if(error instanceof SessionExpired)logout(error.message);else setError(error.message);});
    return()=>{active=false;};
  },[session.token,attempt,logout,eduOnly,verified,resetSessionView]);
  const renewPinSession=useCallback((result:{ok?:boolean;token?:string;pinVer?:string;ver?:string})=>{acceptPinSession(session,result,next=>onRenewed(session,next));},[session,onRenewed]);
  useEffect(()=>{if(access&&!verifying)logVisitOnce(session.account,()=>callApi('logVisit',{memberId:session.account.memberId,name:session.account.name},session.token));},[access,session,verifying]);
  const value=useMemo(()=>access?{session,access,request,query,refreshAccess,renewPinSession,view:savedView.current}:null,[session,access,request,query,refreshAccess,renewPinSession]);
  if(eduOnly){
    const limitedAccess={name:session.account.name,dept:session.account.dept,position:'',isAdmin:false,permissions:{canManageRoster:false,canExportTeachers:false,canChangeTier:false}};
    return <MemberContext.Provider value={{session,access:limitedAccess,request,query,refreshAccess,renewPinSession}}>
      <main className="overview"><h1>공무 결석 보고</h1><button className="secondary" onClick={()=>logout()}>로그아웃</button>
      <p>교육 출석은 현장에서 안내하는 QR로 진행해 주세요.</p><ExcusedSelfCard/></main>
    </MemberContext.Provider>;
  }
  const verification=<main className="overview"><p role="status">로그인 정보를 확인하고 있어요.</p>{error?<p className="error" role="alert">{error} <button onClick={()=>setAttempt(v=>v+1)}>다시 확인</button></p>:null}<button className="text-button" onClick={()=>logout()}>로그아웃</button></main>;
  if(!value)return verification;
  return <>{verifying?verification:null}<MemberContext.Provider value={value}><MobileMenuPlacement><ClassicIdentity name={value.access.name} tier={value.access.roster?.tier} logout={()=>logout()} openAccount={()=>setAccountOpen(true)}><div className="classic-ui" hidden={verifying} style={verifying?{display:'none'}:undefined}><ExitNotice token={session.token}/><a className="skip-link" href="#main-content">본문으로 이동</a>{!standalone&&<Suspense fallback={<div className="classic-nav-loading"/>}><ClassicNavigation name={value.access.name} tier={value.access.roster?.tier} isAdmin={value.access.isAdmin} logout={()=>logout()}/></Suspense>}<main id="main-content" className={'workspace classic-workspace'+(bibleOpen?' bible-workspace':'')+(standalone?' '+legacySurfaceStyles.workspace:'')}><AppToast message={verifying?'':notice} onDismiss={dismissNotice}/>
    {bibleOpen||bibleVisited?<section className="classic-bible-shell" hidden={!bibleOpen}><iframe title="성경" src={appPath("/bible/bible.html")}/></section>:null}
    <Suspense fallback={<p role="status">화면을 여는 중이에요.</p>}><ConnectionViewContext.Provider value={connectionViewValue}>{standalone?children:<ClassicAdminFrame isAdmin={value.access.isAdmin}>{children}</ClassicAdminFrame>}</ConnectionViewContext.Provider></Suspense></main>{accountOpen?<AccountSettings onClose={()=>setAccountOpen(false)}/>:null}</div></ClassicIdentity></MobileMenuPlacement></MemberContext.Provider></>;
}

export default function MemberArea({children,allowEducationOnly=false,standalone=false}:{children:ReactNode;allowEducationOnly?:boolean;standalone?:boolean}) {
  const [ready,setReady]=useState(false),[message,setMessage]=useState(''),[notice,setNotice]=useState('');
  const {session,viewKey,changeSession,renewSession,resetSessionView}=useMemberSession();
  const logout=useCallback((message='')=>{if(message)expireSession();else clearSession();changeSession(null);setMessage(message);setNotice('');},[changeSession]);
  const onRenewed=useCallback((expected:Session,next:Session)=>{renewSession(expected,next);setNotice('핀번호를 바꿨어요.');},[renewSession]);
  const dismissNotice=useCallback(()=>setNotice(''),[]);
  useEffect(()=>{
    const sync=()=>{
      const current=loadSession();
      if(current?.account.guest||current?.token.startsWith('g')){location.replace(appPath('/rooms'));return;}
      if(!allowEducationOnly&&current?.token.startsWith('e')){
        logout(EDUCATION_ONLY_ENTRY_NOTICE);setReady(true);return;
      }
      changeSession(current);setReady(true);
    };
    const changed=(event:StorageEvent)=>{if(event.key===appStorageKey(TOKEN_KEY)||event.key===appStorageKey(MEMBER_KEY)||event.key===null){setNotice('');sync();}};
    sync();window.addEventListener('storage',changed);window.addEventListener('ts-session-change',sync);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('ts-session-change',sync);};
  },[allowEducationOnly,logout,changeSession]);
  if(!ready)return <main className="login-page"><p role="status">교사광장을 여는 중이에요.</p></main>;
  return session?<VerifiedArea key={viewKey} session={session} logout={logout} onRenewed={onRenewed} resetSessionView={resetSessionView} notice={notice} dismissNotice={dismissNotice} standalone={standalone}>{children}</VerifiedArea>:<LoginForm key={message} initialMessage={message} allowEducationOnly={allowEducationOnly} onLogin={value=>{setMessage('');changeSession(value);}}/>;
}
