'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {LEGACY_STANDALONE,resolveLegacyEntry} from '../../lib/legacy-entry.mjs';
import {rememberEntry} from '../../lib/entry-handoff';
import {loadSession} from '../../lib/session';
import LegacySurfaces,{type LegacySurface} from './LegacySurfaces';
import {appRelativePath} from '../../../shared/app-path.mjs';

export default function LegacyEntry({onHome}:{onHome?:()=>void}={}){
 const router=useRouter();
 const started=useRef(false);
 const [error,setError]=useState('');
 const [surface,setSurface]=useState<LegacySurface|null>(null);
 useEffect(()=>{
  if(started.current)return;
  started.current=true;
  const {pathname:externalPathname,search,hash}=location;
  const pathname=appRelativePath(externalPathname);
  const result=resolveLegacyEntry(pathname,search,hash);
  if(!result){router.replace('/');return;}
  if(search||hash)history.replaceState(null,'',externalPathname);
  if(result.error){setError(result.error);return;}
  // 구주소 사이를 이동할 때 같은 탭에서 작성한 활동과 코칭 입력을 이어서 쓴다.
  if(result.chat||result.coaching||Object.values(result.hints).some(Boolean))rememberEntry(result,loadSession()?.token||'');
  if(result.href===pathname&&Object.hasOwn(LEGACY_STANDALONE,pathname)){
   setSurface(LEGACY_STANDALONE[pathname as keyof typeof LEGACY_STANDALONE] as LegacySurface);
  }else if(result.href==='/'&&pathname==='/'&&onHome){
   onHome();
  }else{
   router.replace(result.coaching&&result.href==='/coaching'?'/coaching?tab=student':result.href);
  }
 },[router,onHome]);

 if(surface)return <LegacySurfaces surface={surface}/>;
 return <main className="login-page">
  <section className="login-card">
   <h1>교사광장</h1>
   {error?<><p role="alert">{error}</p><Link href="/attendance">모임 출석</Link> · <Link href="/rooms">피드백방</Link> · <Link href="/">홈</Link></>
    :<p role="status">화면을 여는 중이에요.</p>}
  </section>
 </main>;
}
