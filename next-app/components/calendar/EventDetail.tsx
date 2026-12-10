'use client';
import {appStorage} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {AppToast,ErrorNote,Loading,Modal} from '../Ui';
import {CAL_VIEWS,calendarRegionNumber,canEditEvent,eventHost,eventRange,intentKey,isNewEvent,repeats,type CalendarEvent,type CalendarData,type Signups} from '../../lib/calendar';
import EventCheers from './EventCheers';
import EventSignups from './EventSignups';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {ContactActions} from '../presentation/ClassicContact';
import styles from './CalendarAdmin.module.css';

const intents=[['yes','✅ 참석'],['maybe','🤔 미정'],['no','❌ 불참']];
const intentMessages:Record<string,string>={yes:'✅ 참석 예정으로 저장했어요',maybe:'🤔 미정으로 저장했어요',no:'❌ 불참으로 저장했어요'};
const categories:Record<string,string>={'공식':'#2f6fde','부서':'#2d9b6f','내일정':'#e8590c'};

export default function EventDetail({event,data,onClose,onEdit,onChanged,onDeleted,initialTab='info'}:{event:CalendarEvent;data:CalendarData;initialTab?:string;onClose:()=>void;onEdit:()=>void;onChanged:()=>void;onDeleted:()=>void}){
 const {session,request}=useMember();
 const [busy,setBusy]=useState(false);
 const [contact,setContact]=useState(false);
 const [intent,setIntent]=useState('');
 const [notice,setNotice]=useState<{message:string;error:boolean}|null>(null);
 const dismissNotice=useCallback(()=>setNotice(null),[]);
 const official=event.category==='공식';
 const accepting=official&&event.type==='행사';
 const [tab,setTab]=useState<'info'|'staff'|'attendees'>(()=>accepting&&initialTab==='attendees'?'attendees':accepting&&initialTab==='signup'?'staff':'info');
 const signups=useQuery<Signups>('getMyEventSignups',{eventId:event.eventId},accepting);
 const detail=useRef<HTMLDivElement>(null);
 const retryingSignups=useRef(false);
 useLayoutEffect(()=>{
  if(!retryingSignups.current||signups.loading)return;
  retryingSignups.current=false;
  if(!signups.data||signups.error)return;
  const sheet=detail.current?.closest('dialog');
  if(sheet)sheet.scrollTop=0;
 },[signups.data,signups.error,signups.loading]);
 function retrySignups(){
  retryingSignups.current=true;
  signups.reload();
 }
 const signupBlocked=busy||signups.loading||Boolean(signups.error)||!signups.data;
 const host=eventHost(event);
 const phone=event.contactPhone.replace(/[^0-9]/g,'');
 const editable=!official&&canEditEvent(event,data,session.account.memberId);
 const dept=CAL_VIEWS.find(([value])=>value&&value===event.dept.trim().charAt(0))?.[1]||event.dept;
 const regionNumber=calendarRegionNumber(event.region);
 const dayDescription=['📅 '+eventRange(event),event.place&&'📍 '+event.place,event.dept&&!official&&event.dept].filter(Boolean).join(' · ');
 const title=tab==='staff'?'스탭·기능자 신청':tab==='attendees'?'참석자 신청':event.title;
 const headingId=useId();
 const sheetTitleId=tab==='info'||signups.data?headingId:undefined;
 const pending=useRef(false);

 useEffect(()=>{
  try{setIntent(appStorage(localStorage).getItem(intentKey(event))||'');}catch{}
 },[event]);
 function chooseIntent(value:string){
  try{
   appStorage(localStorage).setItem(intentKey(event),value);
   setIntent(value);
   setNotice({message:intentMessages[value]||'저장했어요',error:false});
  }catch{setNotice({message:'기기에 참석 예정 표시를 저장하지 못했어요.',error:true});}
 }
 async function erase(){
  if(!editable||pending.current||!window.confirm(repeats(event)?'매주 반복 일정 전체를 삭제할까요?':'이 일정을 삭제할까요?'))return;
  pending.current=true;
  setBusy(true);
  setNotice(null);
  try{await request('deleteCalendarEvent',{eventId:event.eventId});onDeleted();}
  catch(e){setNotice({message:(e as Error).message,error:true});}
  finally{pending.current=false;setBusy(false);}
 }

 return <Modal title={title} sheetTitleId={sheetTitleId} variant="sheet" busy={busy} onClose={onClose}>
  <div ref={detail} hidden={tab!=='info'} className={'classic-calendar-detail '+styles.detail}>
   <span className="cal-pill" style={{background:categories[event.category]||categories['공식']}}>
    {official?'전도부 · '+event.type:event.category==='부서'?[dept,regionNumber&&regionNumber+'지역'].filter(Boolean).join(' · '):'내 일정'}
   </span>
   <h3 id={tab==='info'?headingId:undefined} className="classic-event-detail-title">{event.title}{isNewEvent(event)&&<span className="pz-new"> NEW</span>}</h3>
   <p className="cal-hint">{dayDescription}</p>
   {(host||event.contactName||event.contactPhone)&&<div className="cal-host">
    {host&&<div>🏢 주관 <b>{host}</b></div>}
    {(event.contactName||event.contactPhone)&&<div>📞 문의) <b>{event.contactName}</b>
     {phone&&<button type="button" className="cal-tel" onClick={()=>setContact(true)}>{event.contactPhone}</button>}
    </div>}
   </div>}
   {[['🎯 대상자',event.audience],['🛠 어떻게',event.method],['💡 목적',event.purpose]].map(([label,value])=>value&&(
    <div className="cal-plan-v" key={label}><span>{label}</span><b>{value}</b></div>
   ))}
   {event.desc&&<p className="pre-wrap classic-event-description">{event.desc}</p>}
   {event.category!=='내일정'&&<div className="classic-event-intents">
    <h4>참석 예정</h4>
    <div>{intents.map(([key,label])=>(
     <button type="button" key={key} aria-pressed={intent===key} disabled={busy} onClick={()=>chooseIntent(key)}>{label}</button>
    ))}</div>
   </div>}
   {accepting?(
    <div className="classic-event-actions">
     <button type="button" className="kko-btn-main" disabled={signupBlocked} onClick={()=>setTab('staff')}>
      🙋 스탭·기능자 신청{signups.data?.staff&&' (신청됨 · '+signups.data.staff.dept+')'}
     </button>
     <button type="button" className="kko-btn-outline" disabled={signupBlocked} onClick={()=>setTab('attendees')}>
      👥 참석자 신청 <span>· 총 {signups.data?.totalAttendees??event.attendeeCount}명
       {!!signups.data?.attendees.length&&' (내 섭외 '+signups.data.attendees.length+'명)'}</span>
     </button>
     {signups.error?<ErrorNote message={signups.error} retry={retrySignups}/>:signups.loading&&<p className="cal-hint">내 신청 내역 확인 중…</p>}
    </div>
   ):official&&<p className="cal-hint classic-event-description">개강일은 안내용이에요.</p>}
   {editable&&<div className="classic-event-actions">
    <button type="button" className="kko-btn-outline" disabled={busy} onClick={onEdit}>✏️ 이 일정 수정</button>
    <button type="button" className="kko-btn-outline classic-calendar-danger" disabled={busy} onClick={()=>void erase()}>이 일정 삭제</button>
   </div>}
   {official?<div className="cal-lock">🔒 공식 일정은 여기서 고칠 수 없어요. 수정은 <b>관리자 페이지</b>에서 해요.</div>:
    event.category==='부서'&&!editable&&<div className="cal-lock">✏️ 부서 일정은 그 부서 관리자가 이 화면에서 고칠 수 있어요.</div>}
   {event.category!=='내일정'&&<EventCheers eventId={event.eventId} busy={busy} onBusy={setBusy} onChanged={onChanged} onNotice={(message,error=false)=>setNotice({message,error})}/>}
   <div className="classic-event-dismiss"><button type="button" className="text-button" disabled={busy} onClick={onClose}>닫기</button></div>
  </div>
  {accepting&&tab!=='info'&&<>
   <ErrorNote message={signups.error} retry={retrySignups}/>
   {signups.loading?<Loading/>:signups.data&&<EventSignups
    key={tab+JSON.stringify(signups.data)} headingId={headingId} mode={tab} data={signups.data} event={event} busy={busy} onBusy={setBusy}
    onError={message=>setNotice({message,error:true})}
    onBack={()=>setTab('info')} onChanged={message=>{
     setNotice({message,error:false});
     if(tab==='staff')setTab('info');
     signups.reload();
     onChanged();
    }}
   />}
  </>}
  {contact&&<ContactActions name={event.contactName||'담당자 문의'} phone={event.contactPhone} onClose={()=>setContact(false)}/>}
  <AppToast message={notice?.message||''} error={notice?.error} onDismiss={dismissNotice}/>
  {!busy&&!contact&&<MobileMenuSlot className={styles.sheetMenu}/>}
 </Modal>;
}
