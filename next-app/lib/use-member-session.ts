'use client';
import {useCallback,useState} from 'react';
import {loadSession,type Session} from './session';
import type {MemberAccess} from './contracts';

type SessionView={session:Session|null;viewKey:string};

export function useMemberSession() {
 const [{session,viewKey},setView]=useState<SessionView>({session:null,viewKey:''});
 const changeSession=useCallback((next:Session|null)=>{
  setView(current=>current.session?.token===next?.token?current:{session:next,viewKey:next?.token||''});
 },[]);
 // acceptPinSession calls this after storage succeeds and before its synchronous event.
 const renewSession=useCallback((expected:Session,next:Session)=>{
  setView(current=>current.session?.token===expected.token?{...current,session:next}:current);
 },[]);
 const resetSessionView=useCallback((token:string)=>{
  setView(current=>current.session?.token===token?{...current,viewKey:token}:current);
 },[]);
 return {session,viewKey,changeSession,renewSession,resetSessionView};
}

export function requireCurrentSession(token:string) {
 if(loadSession()?.token!==token)throw Error('로그인 상태가 바뀌었어요. 화면을 다시 열어 주세요.');
}

export function sameMemberAccess(before:MemberAccess,after:MemberAccess) {
 return !!before.scopeRevision && before.scopeRevision===after.scopeRevision;
}
