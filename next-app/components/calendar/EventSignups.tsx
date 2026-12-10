'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote} from '../Ui';
import {CAL_DEPTS,CAL_STAGES,eventRange,type CalendarEvent,type Signups} from '../../lib/calendar';

const savedMessage={
 applyEventStaff:'신청했어요!',applyEventAttendee:'섭외자를 등록했어요!',
 cancelEventStaff:'취소했어요.',deleteEventAttendee:'삭제했어요.',
} as const;
type SignupAction=keyof typeof savedMessage;
const roles=[['인','인도자'],['교','교사'],['섬','섬김이'],['협','협력교사']];
const attendeeRequired=[
 ['applicantDept','신청자 부서를 선택해주세요.'],
 ['applicantRole','신청자 역할을 선택해주세요.'],
 ['guestName','섭외자 이름을 입력해주세요.'],
 ['guestDept','섭외자 부서를 선택해주세요.'],
 ['guestAge','섭외자 나이를 입력해주세요.'],
 ['guestStage','섭외자 전도단계를 선택해주세요.'],
] as const;
function Options({name,label,options,value=''}:{name:string;label:string;options:readonly (string|readonly string[])[];value?:string}){
 const [chosen,setChosen]=useState(value);
 return <div className="classic-signup-options" role="group" aria-label={label+' *'}>
  <div className="cal-lbl">{label} <span className="cal-req">*</span></div>
  <div className="cal-seg">{options.map(option=>{
   const [key,text]=typeof option==='string'?[option,option]:option;
   return <label key={key} data-selected={key===chosen}>
    <input name={name} type="radio" value={key} required checked={key===chosen} onChange={()=>setChosen(key)}/>
    {text}
   </label>;
  })}</div>
 </div>;
}

export default function EventSignups({headingId,mode,data,event,busy,onBusy,onBack,onChanged,onError}:{headingId:string;mode:'staff'|'attendees';data:Signups;event:CalendarEvent;busy:boolean;onBusy:(value:boolean)=>void;onBack:()=>void;onChanged:(message:string)=>void;onError:(message:string)=>void}){
 const {request,session}=useMember();
 const pending=useRef(false);
 const [error,setError]=useState('');
 const staff=mode==='staff';
 const last=data.attendees.at(-1);
 async function run(action:SignupAction,body:Record<string,unknown>={}){
  if(pending.current||busy)return;
  pending.current=true;
  onBusy(true);
  setError('');
  try{
   await request(action,{...body,eventId:event.eventId});
   onChanged(savedMessage[action]);
  }catch(e){
   const message=(e as Error).message;
   if(action==='cancelEventStaff')setError(message);
   else onError(message);
  }
  finally{pending.current=false;onBusy(false);}
 }
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const values=Object.fromEntries(Array.from(new FormData(e.currentTarget),([name,value])=>[name,String(value).trim()]));
  if(staff){
   if(!values.dept)return onError('부서를 선택해주세요.');
   void run('applyEventStaff',values);
   return;
  }
  const missing=attendeeRequired.find(([name])=>!values[name]);
  if(missing)return onError(missing[1]);
  void run('applyEventAttendee',{...values,applicantId:session.account.memberId});
 }

 return <section className="classic-event-signup">
  <h3 id={headingId}>{staff?'스탭·기능자 신청':'참석자 신청'}</h3>
  <p className="cal-hint">{event.title} · {staff?eventRange(event):<>섭외된 전도 대상자를 등록해요. 총 참석 예정 <b>{data.totalAttendees}명</b></>}</p>
  {!staff&&data.attendees.length>0&&<div className="classic-signed-guests">
   <p className="cal-hint">내가 등록한 섭외자</p>
   {data.attendees.map(guest=>(
    <div className="cal-guest" key={guest.id}>
     <b>{guest.guestName}</b><span>{guest.guestDept} · {guest.guestAge}세 · {guest.guestStage}</span>
     <button type="button" disabled={busy} aria-label={guest.guestName+' 신청 삭제'}
      onClick={()=>{if(window.confirm('이 섭외자 등록을 삭제할까요?'))void run('deleteEventAttendee',{id:guest.id});}}>삭제</button>
    </div>
   ))}
  </div>}
  <form noValidate onSubmit={submit}>
   <fieldset className="classic-signup-options" disabled={busy}>
    {staff?<>
     <Options name="dept" label="부서" options={CAL_DEPTS} value={data.staff?.dept}/>
     <label className="cal-lbl">가능한 역할·메모 <small>(선택)</small>
      <input name="note" className="cal-inp" maxLength={100} defaultValue={data.staff?.note||''} placeholder="예: 안내, 사진, 음향, 찬양 가능"/>
     </label>
    </>:<>
     <h4>신청자</h4>
     <Options name="applicantDept" label="신청자 부서" options={CAL_DEPTS} value={last?.applicantDept||data.staff?.dept}/>
     <Options name="applicantRole" label="신청자 역할" options={roles} value={last?.applicantRole}/>
     <h4>섭외자 정보</h4>
     <label className="cal-lbl">이름 <span className="cal-req">*</span><input name="guestName" className="cal-inp" required maxLength={30}/></label>
     <Options name="guestDept" label="부서" options={CAL_DEPTS}/>
     <label className="cal-lbl">나이 <span className="cal-req">*</span>
      <input name="guestAge" className="cal-inp classic-signup-age" type="number" inputMode="numeric" required min={1} max={120}/>
     </label>
     <Options name="guestStage" label="전도단계" options={CAL_STAGES}/>
    </>}
    <div className="classic-signup-actions">
     <button type="button" className="kko-btn-outline" onClick={onBack}>뒤로</button>
     <button type="submit" className="kko-btn-main">{staff?(data.staff?'수정':'신청'):'섭외자 등록'}</button>
    </div>
   </fieldset>
  </form>
  {staff&&data.staff&&<div className="classic-event-dismiss">
   <button type="button" className="text-button danger" disabled={busy}
    onClick={()=>{if(window.confirm('스탭·기능자 신청을 취소할까요?'))void run('cancelEventStaff');}}>신청 취소</button>
   <ErrorNote message={error}/>
  </div>}
 </section>;
}
