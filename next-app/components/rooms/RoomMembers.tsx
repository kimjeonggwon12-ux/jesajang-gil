'use client';

import {useState,type FormEvent} from 'react';
import {roomInviteText,type Room,type Invitee} from '../../lib/rooms';

type Request=<T>(action:string,body:Record<string,unknown>)=>Promise<T>;
type Notify=(message:string,error?:boolean)=>void;

export default function RoomMembers({room,busy,request,run,notify,onExit}:{room:Room;busy:boolean;request:Request;run:(work:()=>Promise<void>,reload?:boolean)=>Promise<void>;notify:Notify;onExit:(message?:string)=>void}){
  const [input,setInput]=useState(''),[search,setSearch]=useState('');
  const [found,setFound]=useState<Invitee[]>([]),[searching,setSearching]=useState(false);
  function leave(key:number){
    if(!window.confirm('이 방에서 나갈까요? 다시 들어오려면 담당 교사가 초대해야 해요.'))return;
    void run(async()=>{
      await request('leaveRoom',{key});
      onExit('방에서 나왔어요.');
    },false);
  }

  async function find(event:FormEvent){
    event.preventDefault();
    const query=input.trim();
    if(searching||busy)return;
    if(query.length<2){notify('이름을 두 글자 이상 넣어 주세요.',true);return;}
    setSearching(true);
    notify('');
    setSearch(query);
    setFound([]);
    try{
      const result=await request<{rows:Invitee[]}>('searchRoomInvitees',{query});
      setFound(result.rows);
    }catch(error){notify((error as Error).message,true);}
    finally{setSearching(false);}
  }

  function invite(person:Invitee,query:string){
    void run(async()=>{
      const invited=await request<{name?:string}>('inviteToRoom',{key:person.key,query});
      setFound([]);setSearch('');
      notify((invited.name||person.name)+' 님을 초대했어요.');
    });
  }

  async function share(raw:string){
    const text=roomInviteText(location.origin,raw);
    notify('');
    if(navigator.share){
      try{
        await navigator.share({title:'피드백방 초대',text});
        return;
      }catch(error){if((error as Error).name==='AbortError')return;}
    }
    try{
      await navigator.clipboard.writeText(text);
      notify('초대 링크를 복사했어요. 카톡·텔레그램에 붙여 넣어 보내세요.');
    }catch{window.prompt('이 글을 복사해 보내세요',text);}
  }

  async function createInvite(){
    let raw='';
    await run(async()=>{raw=(await request<{raw:string}>('createRoomInvite',{})).raw;});
    if(raw)await share(raw);
  }

  return <section className="classic-room-members" aria-label="피드백방 초대">
    {room.canManage&&room.crew.length>0?<><h2 className="tr-sec">🤝 인교섬협 초대 <small>이 섭외자와 함께하는 분</small></h2>
      {room.crew.map((person,index)=><div className="tr-mem" key={person.key||person.name+index}>
        <span className="av" aria-hidden="true">{person.role?.charAt(0)}</span>
        <div className="m"><b>{person.name}</b><small>{[person.role,[person.dept,person.region].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}{person.missing?' · 명단에 없어요(초대 링크로)':''}</small></div>
        {person.joined?<button type="button" disabled>들어와 있음</button>:person.key?<button type="button" className="go" disabled={busy} onClick={()=>invite(person,person.query||person.name)}>초대</button>:null}
      </div>)}
    </>:null}
    <h2 className="tr-sec">👥 이 방에 있는 분 {room.members.length}명</h2>
    {room.members.map(member=><div className="tr-mem" key={member.key}>
      <span className="av" aria-hidden="true">{member.name.charAt(0)}</span>
      <div className="m"><b>{member.name}</b>{member.me?' (나)':''}<small>
        {member.role==='담당'?'담당 교사':member.role==='관리자'?'관리자 · 개강 피드백':/링크$/.test(member.by||'')?'초대 링크':'초대'} · {member.at}
      </small></div>
      {member.role!=='담당'&&member.me?<button type="button" className="red" disabled={busy} onClick={()=>leave(member.key)}>방 나가기</button>:null}
      {member.role!=='담당'&&!member.me&&room.canManage?<button type="button" className="red" disabled={busy} onClick={()=>{
        if(window.confirm(member.name+' 님을 내보낼까요?'))void run(async()=>{await request('leaveRoom',{key:member.key});setFound([]);setSearch('');});
      }}>내보내기</button>:null}
    </div>)}
    {room.canManage?<><h2 className="tr-sec">🔗 초대 링크 <small>교사명단에 없는 인도자·섬김이도</small></h2>
      <p className="tr-note">링크를 카톡·텔레그램으로 보내면, 받은 분이 <b>자기 고유번호·이름</b>으로 앱에 들어와 바로 이 방에 들어와요. <b>24시간</b> 동안 <b>최대 5명</b>까지, [끊기]를 누르면 바로 막혀요.</p>
      {room.invites.map(invite=><div className="tr-mem" key={invite.raw}>
        <span className="av" aria-hidden="true">🔗</span><div className="m"><b>{invite.code}</b><small>{invite.expires}까지 · {invite.uses}/{invite.max}명 들어옴</small></div>
        <button type="button" className="go" disabled={busy} onClick={()=>void share(invite.raw)}>보내기</button>
        <button type="button" className="red" disabled={busy} onClick={()=>{
          if(window.confirm('이 초대 링크를 끊을까요? 이미 들어온 분은 그대로 있어요.'))void run(async()=>{await request('revokeRoomInvite',{code:invite.raw});notify('링크를 끊었어요.');});
        }}>끊기</button>
      </div>)}
      <button type="button" className="er-o-main classic-room-wide" disabled={busy} onClick={()=>void createInvite()}>🔗 초대 링크 만들기</button>

      <h2 className="tr-sec">➕ 이름으로 초대 <small>교사·관리자 명단</small></h2>
      <form className="tr-search" onSubmit={find}>
        <input type="search" enterKeyHint="search" aria-label="초대할 사람 이름" maxLength={20} placeholder="이름 두 글자 이상" autoComplete="off" value={input} onChange={event=>setInput(event.target.value)}/>
        <button disabled={busy||searching}>{searching?'찾는 중…':'찾기'}</button>
      </form>
      {found.length?found.map(person=><div className="tr-mem" key={person.key}>
        <span className="av" aria-hidden="true">{person.name.charAt(0)}</span><div className="m"><b>{person.name}</b><small>{[person.dept,person.region,person.affiliation,person.position].filter(Boolean).join(' · ')}</small></div>
        <button type="button" className={person.joined?'':'go'} disabled={busy||person.joined} onClick={()=>invite(person,search)}>{person.joined?'들어와 있음':'초대'}</button>
      </div>):search&&!searching?<p className="tr-note">찾은 사람이 없어요.</p>:null}
      <p className="tr-note">초대받은 분은 <b>대화</b>와 이 섭외자의 <b>정보 기록·활동 이력</b>을 볼 수 있어요(고치기는 담당 교사만). 새 글은 앱 아래 <b>연결</b> 탭의 N으로 알려 드려요.</p>
    </>:null}
    {room.isOwner?<><h2 className="tr-sec">🗑 피드백방 없애기</h2><p className="tr-note">방의 <b>대화·사진·파일·초대 링크</b>가 모두 지워지고 들어온 분들도 방에서 빠져요. 섭외자와 활동 기록은 그대로예요. 지운 대화는 되살릴 수 없어요.</p>
      <button type="button" className="red classic-room-wide classic-room-delete" disabled={busy} onClick={()=>{
        const name=room.target.name?room.target.name+' 님의 ':'';
        if(window.confirm(`${name}피드백방을 없앨까요?\n대화·사진·파일이 모두 지워지고 되살릴 수 없어요.`))void run(async()=>{await request('deleteRoom',{});onExit('피드백방을 없앴어요.');},false);
      }}>이 피드백방 없애기</button>
    </>:null}
  </section>;
}
