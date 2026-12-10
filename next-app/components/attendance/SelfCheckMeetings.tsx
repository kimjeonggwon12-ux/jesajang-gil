'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useQuery} from '../../lib/use-query';
import {useMember} from '../MemberArea';
import {AppToast,ErrorNote} from '../Ui';

type Meeting={meetingId:string;title:string;date:string;place:string;open:boolean;ended:boolean;reason:string;doneAt:string;start:string;end:string;needCode:boolean};
type Submission={ok?:boolean;already?:boolean};

function meetingTime({start,end}:Meeting){return start?start+(end?'~'+end:''):'하루 종일';}

export function useSelfCheckMeetings(enabled:boolean,attend:boolean){
 const {session,request}=useMember();
 const {data,error,reload}=useQuery<{meetings:Meeting[]}>('getSelfCheckMeetings',{},enabled);
 const lastMeetings=useRef<Meeting[]>([]);
 const wasAttending=useRef(attend);
 useEffect(()=>{if(data)lastMeetings.current=data.meetings;},[data]);
 useEffect(()=>{if(attend&&!wasAttending.current)reload();wasAttending.current=attend;},[attend,reload]);
 const [codes,setCodes]=useState<Record<string,string>>({});
 const [pending,setPending]=useState('');
 const locked=useRef(false);
 const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
 const dismiss=useCallback(()=>setNotice(current=>current===notice?null:current),[notice]);

 async function submit(meeting:Meeting){
  if(locked.current||!meeting.open||meeting.doneAt)return;
  const {meetingId,needCode}=meeting;
  const code=(codes[meetingId]||'').replace(/\D/g,'');
  if(needCode&&!code){setNotice({message:'사회자가 알려 준 출석 번호를 넣어 주세요.',error:true});return;}

  locked.current=true;
  setPending(meetingId);
  try{
   const {memberId,name}=session.account;
   const response=await request<Submission>('submitAttendance',{meetingId,memberId,name,answers:{},method:'self',code,pickOrg:'',pickDistrict:'',dept24:''});
   if(response?.ok){
    setNotice({message:response.already?'이미 출석했어요':'출석했어요'});
    setCodes(current=>({...current,[meetingId]:''}));
   }else setNotice({message:'출석하지 못했어요',error:true});
  }catch(failure){
   const message=failure instanceof Error&&!(failure instanceof TypeError||failure instanceof SyntaxError)?failure.message:'출석하지 못했어요';
   setNotice({message,error:true});
  }finally{
   locked.current=false;
   setPending('');
   reload();
  }
 }

 return {meetings:data?.meetings??lastMeetings.current,error,reload,codes,setCodes,pending,notice,dismiss,submit};
}

export default function SelfCheckMeetings({state,onOpenAttendance}:{state:ReturnType<typeof useSelfCheckMeetings>;onOpenAttendance?:()=>void}){
 const {meetings,error,reload,codes,setCodes,pending,notice,dismiss,submit}=state;
 if(onOpenAttendance)return <div className="self-check-banners">
  <ErrorNote message={error} retry={reload}/>
  {meetings.filter(meeting=>meeting.open&&!meeting.doneAt).map(meeting=><article className="ex-self-card self-check-banner" key={meeting.meetingId}>
   <div className="ex-self-t">📣 지금 출석 받는 모임</div>
   <div className="ex-self-sub"><b>{meeting.title}</b> · {meetingTime(meeting)}</div>
   <button type="button" className="ex-self-btn" onClick={onOpenAttendance}>출석하러 가기</button>
  </article>)}<AppToast message={notice?.message||''} error={notice?.error} onDismiss={dismiss}/>
 </div>;
 return <section className="self-check-meetings">
  <ErrorNote message={error} retry={reload}/>
  {meetings.filter(meeting=>!meeting.ended||meeting.doneAt).map(meeting=><article className="ex-self-card self-check-meeting" key={meeting.meetingId}>
   <div className="ex-self-t">🙋 {meeting.title}</div>
   <div className="ex-self-sub">{meeting.date.slice(5).replace('-','/')} · {meetingTime(meeting)}{meeting.place?' · '+meeting.place:''}</div>
   {meeting.doneAt?<div className="ex-self-sub self-check-completed">✅ 출석했어요 · {meeting.doneAt.slice(11,16)}</div>:!meeting.open?<div className="ex-self-sub">{meeting.reason||'지금은 출석 시간이 아니에요.'}</div>:<>
    {meeting.needCode?<label className="ex-self-sub self-check-code">사회자가 알려 준 출석 번호<input inputMode="numeric" maxLength={6} autoComplete="off" value={codes[meeting.meetingId]||''} onChange={event=>{const value=event.target.value;setCodes(current=>({...current,[meeting.meetingId]:value}));}}/></label>:null}
    <button type="button" className="ex-self-btn" disabled={!!pending} onClick={()=>void submit(meeting)}>{pending===meeting.meetingId?'출석하는 중…':'출석하기'}</button>
   </>}
  </article>)}
  <AppToast message={notice?.message||''} error={notice?.error} onDismiss={dismiss}/>
 </section>;
}
