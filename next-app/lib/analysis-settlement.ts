import {appStorage} from '../../shared/app-path.mjs';
import {useEffect} from 'react';
import {useMember} from '../components/MemberArea';
import type {Settlement} from './status';

type Scope='summary'|'detail';
const key='ts_analysis_settlement_view';
let entered=false;

// A는 같은 관리자 화면에서 이미 연 결산만 분석에 넣는다.
// B의 문서 이동 동안 열람 단계만 넘긴다. 명단, 집계 값, 로그인 표는 저장하지 않는다.
function prepareTab(){
  if(entered)return;
  entered=true;
  const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
  if(navigation?.type==='reload'||!document.referrer||new URL(document.referrer).origin!==location.origin){
    appStorage(sessionStorage).removeItem(key);
  }
}

async function sessionTag(token:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

export async function analysisSettlementScope(token:string):Promise<Scope|false>{
  try{
    prepareTab();
    const stored=appStorage(sessionStorage).getItem(key);
    if(!stored)return false;
    const [tag,scope]=stored.split(':');
    return (scope==='summary'||scope==='detail')&&tag===await sessionTag(token)?scope:false;
  }catch{return false;}
}

export function useRememberSettlement(data:Settlement|null){
  const {session}=useMember();
  useEffect(()=>{
    if(!data)return;
    let active=true;
    (async()=>{
      prepareTab();
      const tag=await sessionTag(session.token);
      if(!active)return;
      if(data.details===false&&appStorage(sessionStorage).getItem(key)===tag+':detail')return;
      appStorage(sessionStorage).setItem(key,tag+(data.details===false?':summary':':detail'));
    })().catch(()=>{ /* 저장 공간이 없으면 현재 화면의 결산만 표시한다. */ });
    return ()=>{active=false;};
  },[data,session.token]);
}
