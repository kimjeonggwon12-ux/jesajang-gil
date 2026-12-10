import {useSyncExternalStore} from 'react';

const seenKey='nw_seen_gbguide';
const seenEvent='teacher-gospel-guide-seen';

function isGuideNew(){
 const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
 try{return today<='2026-12-31'&&!localStorage.getItem(seenKey);}catch{return false;}
}

function subscribe(notify:()=>void){
 const onStorage=(event:StorageEvent)=>{if(event.key===seenKey||event.key===null)notify();};
 window.addEventListener(seenEvent,notify);
 window.addEventListener('storage',onStorage);
 return ()=>{
  window.removeEventListener(seenEvent,notify);
  window.removeEventListener('storage',onStorage);
 };
}

export function useGospelGuideNew(){
 return useSyncExternalStore(subscribe,isGuideNew,()=>false);
}

export function markGospelGuideSeen(){
 try{localStorage.setItem(seenKey,'1');window.dispatchEvent(new Event(seenEvent));}catch{}
}
