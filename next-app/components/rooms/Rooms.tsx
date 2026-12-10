'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {useRoomQuery,useRoomSession} from './RoomArea';
import {AppToast,ErrorNote,Loading,Modal} from '../Ui';
import {type RoomRow,type OpeningRoom,type OpeningFilter} from '../../lib/rooms';
import type {Target} from '../../lib/activities';
import type {TierStatus} from '../../lib/contracts';
import RoomView from './RoomView';
import RoomFeedbackNotice from './RoomFeedbackNotice';
import ActivityAds from '../calendar/ActivityAds';
import ClassroomHeader from '../presentation/ClassroomHeader';
import ClassicContact from '../presentation/ClassicContact';
import {ClassicTierIntro,useClassicTierIntro} from '../presentation/ClassicTierProgress';
import OpeningRooms from './OpeningRooms';
type JoinedRoom={targetId:string};
const inviteRequests=new Map<string,Promise<JoinedRoom>>();
function joinFromLink(sessionToken:string,code:string,send:()=>Promise<JoinedRoom>){
  const key=JSON.stringify([sessionToken,code]);
  const active=inviteRequests.get(key);
  if(active)return active;
  const pending=send().finally(()=>inviteRequests.delete(key));
  inviteRequests.set(key,pending);
  return pending;
}
export default function Rooms({targetId,code,openingRequested,navigate}:{targetId:string;code:string;openingRequested:boolean;navigate:(id:string,replace?:boolean,departedTarget?:string)=>void}){
  const [filter,setFilter]=useState<OpeningFilter>({dept:'전체',regions:[],stages:[],query:'',only:false});
  const {request,session,isAdmin,accessReady}=useRoomSession(),[choose,setChoose]=useState(false),[revision,setRevision]=useState(0),[joinCode,setJoinCode]=useState(''),[busy,setBusy]=useState(false),[joinError,setJoinError]=useState<{message:string}|null>(null),pending=useRef(false);
  const [exitNotice,setExitNotice]=useState('');
  const dismissExitNotice=useCallback(()=>setExitNotice(''),[]);
  useEffect(()=>{
    if(!joinError||session.account.guest)return;
    const timer=window.setTimeout(()=>setJoinError(null),2600);
    return ()=>window.clearTimeout(timer);
  },[joinError,session.account.guest]);
  const showOpening=openingRequested&&isAdmin;
  const openTarget=targetId&&(!openingRequested||isAdmin);
  const showMine=!openTarget&&(!openingRequested||accessReady&&!isAdmin);
  const my=useRoomQuery<{rows:RoomRow[]}>('listMyRooms',{_revision:revision},showMine),targets=useRoomQuery<{rows:Target[]}>('getMyTargets',{includeHistory:false,_revision:revision},showMine&&!session.account.guest),opening=useRoomQuery<{rows:OpeningRoom[]}>('listOpeningRooms',{_revision:revision},!targetId&&showOpening);
  const tierIntro=useClassicTierIntro(!session.account.guest);
  const showTierIntro=showMine&&!openingRequested&&!code&&!busy&&!choose&&!!my.data&&tierIntro.pending;
  const tier=useRoomQuery<TierStatus>('getMyTierStatus',{},showTierIntro);
  const join=useCallback(async (value:string,fromLink=false)=>{
    if(pending.current)return;
    const inviteCode=value.replace(/[^A-Za-z0-9]/g,'');
    if(inviteCode.length!==8){
      if(fromLink)navigate('',true);
      setJoinError({message:'초대 코드 8자리를 넣어 주세요.'});
      return;
    }
    pending.current=true;
    setBusy(true);
    setJoinError(null);
    try{
      const send=()=>request<JoinedRoom>('joinRoomByCode',{code:inviteCode});
      const result=await (fromLink?joinFromLink(session.token,inviteCode,send):send());
      setJoinCode('');
      navigate(result.targetId,fromLink);
    }catch(error){
      if(fromLink)navigate('',true);
      setJoinError({message:(error as Error).message});
    }finally{
      setBusy(false);
      pending.current=false;
    }
  },[request,navigate,session.token]);
  const openedCode=useRef('');
  useEffect(()=>{
    if(!code||targetId||openedCode.current===code)return;
    openedCode.current=code;
    void join(code,true);
  },[code,targetId,join]);
  function submitCode(event:FormEvent){
    event.preventDefault();
    void join(joinCode);
  }
  const missing=(targets.data?.rows||[]).filter(t=>!my.data?.rows.some(r=>r.id===t.targetId));
  function createRoom(){if(missing.length===1)navigate(missing[0].targetId);else setChoose(true);}
  // 12/1(사용자): 섭외자 등록만 해도 피드백방이 뜨게 — 방 없는 내 섭외자는 처음 열 때와 같은 길(getTargetRoom)로 조용히 만든다(한 사람당 한 번)
  const autoTried=useRef(new Set<string>());
  useEffect(()=>{
    if(session.account.guest||!my.data||!targets.data)return;
    const need=missing.filter(t=>!autoTried.current.has(t.targetId));
    if(!need.length)return;
    void (async()=>{let made=0;for(const t of need){autoTried.current.add(t.targetId);try{await request('getTargetRoom',{targetId:t.targetId});made++;}catch{}}if(made)setRevision(v=>v+1);})();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[my.data,targets.data,session.account.guest]);
  if(openingRequested&&!accessReady)return <Loading/>;
  if(openTarget)return <RoomView key={targetId} targetId={targetId} onClose={message=>{
    if(message)setExitNotice(message);
    setRevision(v=>v+1);
    navigate('',!!message,message?targetId:undefined);
  }}/>;
  if(showOpening)return <OpeningRooms result={opening} navigate={navigate} filter={filter} onFilter={patch=>setFilter(old=>({...old,...patch}))}/>;
  return <section id="sec-activity"><AppToast message={exitNotice} onDismiss={dismissExitNotice}/>{!session.account.guest?<RoomFeedbackNotice rooms={my.data?.rows} onOpen={navigate}/>:null}{!session.account.guest?<><ClassroomHeader rooms/><ClassicContact part="roster"/></>:null}<div className={session.account.guest?'classic-guest-room-body':'classic-room-body'}>{session.account.guest?<div className="page-title"><div><p className="eyebrow">함께 이어가는 기록</p><h1>피드백방</h1><p className="muted">초대받은 방의 대화와 기록을 볼 수 있어요.</p></div><button className="secondary" onClick={()=>setRevision(v=>v+1)}>목록 새로고침</button></div>:null}
    {!session.account.guest?<><ActivityAds/>{missing.length&&my.data?<button className="fbh-go" style={{margin:'10px 0 12px'}} onClick={createRoom}>지금 피드백방 만들기 <i>{missing.length}명 기다리는 중</i></button>:null}</>:null}
    {!session.account.guest?<form className="tr-search" onSubmit={submitCode}><input aria-label="초대 코드" value={joinCode} maxLength={9} autoComplete="off" autoCapitalize="characters" onChange={e=>{setJoinCode(e.target.value);setJoinError(null);}} placeholder="초대 코드 (예: K7P2-9QXM)"/><button type="submit" disabled={busy}>{busy?'입장 중…':'들어가기'}</button></form>:null}
    {session.account.guest?<ErrorNote message={joinError?.message||''}/>:joinError?<p className="classic-room-invite-toast" role="alert">{joinError.message}</p>:null}
    <ErrorNote message={my.error} retry={my.reload}/>{my.loading?<Loading/>:<div className="classic-room-list">{my.data?.rows.map(room=><button className="tr-list-item" key={room.id} onClick={()=>navigate(room.id)}><span className="classic-room-avatar">{room.name.charAt(0)}</span><span className="m"><b>{room.name}</b><i>{room.stage} · {room.members}명{room.isOwner?' · 내 섭외자':' · 담당 '+room.teacher}</i><small>{room.last?[room.last.from,room.last.text].filter(Boolean).join(': '):'아직 글이 없어요'}</small></span>{room.unread?<span className="tr-n">{room.unread>99?'99+':room.unread}</span>:null}</button>)}{my.data&&!my.data.rows.length?<p className="tr-note">{session.account.guest?'들어가 있는 대화방이 없어요. 담당 교사에게 초대 링크를 받아 주세요.':'아직 들어가 있는 피드백방이 없어요.'}</p>:null}</div>}
  {!session.account.guest?<div className="page-title classic-room-refresh"><button type="button" className="secondary" onClick={()=>setRevision(v=>v+1)}>목록 새로고침</button></div>:null}
  {choose?<Modal title="💬 피드백방 만들기" variant="activity" onClose={()=>setChoose(false)}><p>누구의 피드백방을 만들까요? 누르면 방이 바로 열리고, 함께할 분을 초대할 수 있어요.</p>{missing.map(t=><button className="tr-list-item" key={t.targetId} onClick={()=>navigate(t.targetId)}>💬 {t.targetName}<span>{t.stage}</span></button>)}</Modal>:null}
  {tier.data?.tier?<ClassicTierIntro tier={tier.data} onConfirm={tierIntro.confirm} onDismiss={tierIntro.dismiss}/>:null}</div></section>;
}
