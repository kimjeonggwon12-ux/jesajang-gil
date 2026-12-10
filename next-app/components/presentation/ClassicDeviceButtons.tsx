'use client';
import {useCallback,useId,useState,type ReactNode} from 'react';
import {useDevice} from '../entry/AppRuntime';
import {AppToast,Modal} from '../Ui';
import type {Device} from '../../lib/device';
import ClassicIcon from './ClassicIcon';

function DeviceHeading({children,id}:{children:ReactNode;id?:string}){
 return <h3 id={id} className="classic-device-title">{children}</h3>;
}

function headerInstallSteps(device:Device,kakao:boolean):ReactNode[]{
 if(device.installed)return [
  '이미 홈 화면에 설치된 교사광장으로 열려 있어요. 👍',
  <>다른 휴대폰에 설치하려면 그 휴대폰에서 교사광장을 열고 오른쪽 위 <b>앱 설치</b>를 눌러 주세요.</>,
 ];
 if(device.inApp)return [
  `지금은 ${kakao?'카카오톡':'다른 앱'} 안에서 열려 있어요.`,
  <>화면 {device.ios?<>아래의 <b>공유 단추(□↑)</b></>:<>오른쪽 위(또는 아래)의 <b>⋮</b></>} → <b>다른 브라우저로 열기</b></>,
  <>열린 {device.ios?'사파리':'크롬'}에서 오른쪽 위 <b>앱 설치</b>를 다시 눌러 주세요.</>,
 ];
 if(device.ios)return [
  <>사파리 아래 가운데 <b>공유 단추(□↑)</b>를 눌러요.</>,
  <>목록을 내려 <b>홈 화면에 추가</b>를 눌러요.</>,
  <>오른쪽 위 <b>추가</b>를 누르면 끝!</>,
 ];
 if(device.android)return [
  <>크롬 오른쪽 위 <b>⋮</b>(점 세 개)를 눌러요.</>,
  <><b>홈 화면에 추가</b>(또는 <b>앱 설치</b>)를 눌러요.</>,
  <><b>설치</b>를 누르면 홈 화면에 교사광장 아이콘이 생겨요.</>,
 ];
 return [
  <>주소창 오른쪽의 <b>설치 아이콘(⊕ / 모니터 모양)</b>을 눌러요.</>,
  <><b>설치</b>를 누르면 프로그램처럼 따로 열 수 있어요.</>,
 ];
}

export function ClassicInstallButton(){
 const {device,canInstall,installBusy,install}=useDevice();
 const headingId=useId();
 const [guide,setGuide]=useState<'kakao'|'browser'|null>(null);
 async function start(){
   if(canInstall&&!device.installed&&await install())return;
   setGuide(/KAKAOTALK/i.test(navigator.userAgent)?'kakao':'browser');
 }
 return <>
   <button type="button" className="hdr-inst" title="홈 화면에 앱 설치" disabled={installBusy} onClick={()=>void start()}>
     <ClassicIcon name="install"/>앱 설치
   </button>
   {guide?<Modal title="홈 화면에 교사광장 설치" sheetTitleId={headingId} variant="sheet" onClose={()=>setGuide(null)}>
     <div className="classic-device-sheet classic-install-guide">
       <DeviceHeading id={headingId}>📲 홈 화면에 교사광장 설치</DeviceHeading>
       <p className="classic-device-description">설치해 두면 앱처럼 아이콘 한 번으로 바로 들어오고, 알림도 받을 수 있어요.</p>
       <ol className="classic-install-steps">{headerInstallSteps(device,guide==='kakao').map((step,i)=><li key={i}>
         <span className="classic-install-number" aria-hidden="true">{i+1}</span><div>{step}</div>
       </li>)}</ol>
       <button type="button" className="classic-device-close" onClick={()=>setGuide(null)}>닫기</button>
     </div>
   </Modal>:null}
 </>;
}

export function ClassicNotificationButton(){
 const d=useDevice();
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);
 const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
 const dismissNotice=useCallback(()=>setNotice(current=>current===notice?null:current),[notice]);
 const allowed=d.permission==='granted',blocked=d.permission==='denied',canRequest=d.permission==='default';
 const title=blocked?'알림 차단됨':canRequest?'전도 일정 알림 받기':'알림 켜기';
 function show(){
   if(allowed){d.refresh();setNotice({message:'✅ 알림이 이미 켜져 있어요. 이번 주 일정을 예약합니다.'});}
   else{setNotice(null);setOpen(true);}
 }
 async function allow(){
   setBusy(true);
   try{
     const permission=await d.allow();
     setNotice(permission==='granted'?{message:'🔔 알림이 켜졌어요! 이번 주 일정을 예약합니다.'}:{message:'알림 허용이 필요해요.',error:true});
     setOpen(false);
   }
   finally{setBusy(false);}
 }
 return <>
   <button type="button" className="classic-notification-button" title="알림 설정" aria-label="알림 설정" onClick={show}><ClassicIcon name="bell"/></button>
   <AppToast message={notice?.message||''} error={notice?.error} onDismiss={dismissNotice}/>
   {open?<Modal title={title} variant="sheet" onClose={()=>setOpen(false)} busy={busy}>
     <div className="classic-device-sheet classic-notification-guide" data-request={canRequest}>
       {canRequest?<div className="classic-device-bell" aria-hidden="true">🔔</div>:null}
       <DeviceHeading>{canRequest?title:(blocked?'🔕 ':'🔔 ')+title}</DeviceHeading>
       <p className="classic-device-description">
         {blocked?<>브라우저에서 알림을 차단해 두셨어요.<br/>주소창 옆 자물쇠 아이콘 → 알림 → 허용으로 바꿔주세요.</>
          :canRequest?<>일정 하루 전 미리 알려드릴게요.<br/>앱을 닫아도 브라우저가 켜져 있으면 받을 수 있어요.</>
          :d.device.ios?<>아이폰은 <b>홈 화면에 설치한 교사광장</b>에서만 알림을 켤 수 있어요.<br/>오른쪽 위 <b>앱 설치</b>로 설치한 뒤, 설치된 앱에서 🔔을 다시 눌러 주세요.</>
          :'이 브라우저는 알림을 지원하지 않아요. 크롬에서 열어 주세요.'}
       </p>
       {canRequest&&<button type="button" className="classic-device-allow" disabled={busy} onClick={()=>void allow()}>✅ 알림 허용하기</button>}
       <button type="button" className="classic-device-close" disabled={busy} onClick={()=>setOpen(false)}>{canRequest?'나중에':'확인'}</button>
     </div>
   </Modal>:null}
 </>;
}
