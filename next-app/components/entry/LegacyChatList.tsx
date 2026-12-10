'use client';
import {useState} from 'react';
import {useQuery} from '../../lib/use-query';
import PrivateChat from '../connect/PrivateChat';
import {ErrorNote,Loading} from '../Ui';

type Chat={chatId:string;otherId:string;otherName:string;lastMessage:string;lastAt:string;unreadCount:number};
export default function LegacyChatList(){
 const result=useQuery<{rows:Chat[]}>('getChatList');
 const [selected,setSelected]=useState<Chat|null>(null);
 const [limit,setLimit]=useState(30);
 const rows=result.data?.rows||[];
 if(selected)return <PrivateChat inline key={selected.chatId} chatId={selected.chatId} otherId={selected.otherId} name={selected.otherName} onClose={()=>{setSelected(null);result.reload();}}/>;
 return <section className="panel" aria-label="대화함">
  <ErrorNote message={result.error} retry={result.reload}/>
  {result.loading?<Loading/>:<>
   {rows.length?<div className="activity-cards">{rows.slice(0,limit).map(chat=><button className="activity-card" type="button" key={chat.chatId} onClick={()=>setSelected(chat)}>
    <b>{chat.otherName||'교사'}{chat.unreadCount?' · 안 읽은 글 '+chat.unreadCount+'개':''}</b><span>{chat.lastMessage}</span><small>{chat.lastAt}</small>
   </button>)}</div>:!result.error?<p>아직 대화가 없어요.</p>:null}
   {rows.length>limit?<button type="button" className="secondary" onClick={()=>setLimit(limit+30)}>더 보기</button>:null}
  </>}
 </section>;
}
