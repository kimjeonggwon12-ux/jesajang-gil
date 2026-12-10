'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useDialogHistory} from '../../lib/use-dialog-history';
import {AppToast,ErrorNote,Loading,Modal} from '../Ui';
import type {CoachDelivery} from '../../lib/coach-conversation';
import {createPrivateChat} from '../../lib/private-chat.mjs';
type Message={id:number;message:string;sentAt:string;read:boolean;isMine:boolean;isIncoming:boolean};
type ChatState={rows:Message[];loaded:boolean;error:string;hasOlder:boolean;loadingOlder:boolean};
export default function PrivateChat({otherId,chatId,name,initialText='',delivery,onClose,inline=false}:{inline?:boolean;otherId:string;chatId?:string;name:string;initialText?:string;delivery?:Promise<CoachDelivery>;onClose:()=>void}){
 const {request}=useMember();
 const [data,setData]=useState<ChatState>({rows:[],loaded:false,error:'',hasOlder:false,loadingOlder:false}),[text,setText]=useState(initialText),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const dismissError=useCallback(()=>setError(''),[]);
 const [deliveryState,setDeliveryState]=useState<CoachDelivery|'pending'|null>(delivery?'pending':null);
 const controller=useRef<ReturnType<typeof createPrivateChat>|null>(null),alive=useRef(false),writing=useRef(false),pane=useRef<HTMLDivElement>(null),bottom=useRef(true),olderOffset=useRef<{top:number;height:number}|null>(null);
 useEffect(()=>{alive.current=true;const chat=createPrivateChat({request,conversation:chatId?{chatId}:{toId:otherId},onChange:(next:ChatState)=>setData(next),visible:()=>!document.hidden});controller.current=chat;chat.start();const visibility=()=>chat.visibility();document.addEventListener('visibilitychange',visibility);window.addEventListener('focus',visibility);return()=>{alive.current=false;chat.dispose();controller.current=null;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('focus',visibility);};},[request,chatId,otherId]);
 useEffect(()=>{
  if(!delivery)return;
  let active=true;
  void delivery.then(value=>{
   if(!active)return;
   setDeliveryState(value);
   if(value==='sent')void controller.current?.refresh();
  });
  return()=>{active=false;};
 },[delivery]);
 useEffect(()=>{const el=pane.current;if(!el)return;if(olderOffset.current&&!data.loadingOlder){el.scrollTop=olderOffset.current.top+el.scrollHeight-olderOffset.current.height;olderOffset.current=null;}else if(bottom.current&&!olderOffset.current)el.scrollTop=el.scrollHeight;},[data.rows,data.loadingOlder]);
 async function send(){
  if(writing.current||!data.loaded||!text.trim())return;
  writing.current=true;setBusy(true);setError('');
  try{await request('sendMessage',{toId:otherId,...(chatId?{chatId}:{}),message:text.trim()});if(!alive.current)return;setText('');bottom.current=true;await controller.current?.refresh();}
  catch(e){if(alive.current)setError('전송하지 못했어요: '+(e as Error).message);}
  finally{writing.current=false;if(alive.current)setBusy(false);}
 }
 async function preview(){
  if(writing.current||!data.loaded)return;
  if(!window.confirm((name||'상대')+' 교사님께 내 전화번호를 공유할까요?'))return;
  writing.current=true;setBusy(true);setError('');
  try{
   const recipient={toId:otherId,...(chatId?{chatId}:{})};
   const value=await request<{phone:string}>('shareContact',{...recipient,preview:true});
   if(!alive.current)return;
   await request('shareContact',{...recipient,expectedPhone:value.phone});
   if(alive.current){bottom.current=true;await controller.current?.refresh();}
  }catch(e){if(alive.current)setError((e as Error).message);}
  finally{writing.current=false;if(alive.current)setBusy(false);}
 }
 useDialogHistory(onClose,busy,inline);
 const content=<>
  <div className="classic-chat-heading"><button className="classic-chat-back" aria-label="대화 닫기" onClick={onClose}>←</button><strong>{name||'교사'}</strong><button className="cn-pill cn-pill-tag classic-chat-share" disabled={busy||!data.loaded} onClick={()=>void preview()}>연락처 공개하기</button></div>
  {deliveryState==='pending'?<p role="status" className="cn-hint">교관에게 내용을 전달하고 있어요.</p>:null}
  {deliveryState==='unknown'?<ErrorNote message="전달 결과를 확인하지 못했어요. 대화에서 같은 내용이 도착했는지 확인해 주세요." retry={()=>void controller.current?.refresh()}/>:null}
  <ErrorNote message={data.error} retry={()=>void controller.current?.refresh()}/>
  {!data.loaded&&!data.error?<Loading>대화를 불러오는 중…</Loading>:null}
  <div className="private-chat-log cn-chat-log" ref={pane} role="log" aria-label="개인 대화 내용" aria-live="polite" onScroll={()=>{const el=pane.current;if(el)bottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}}>
   {data.hasOlder?<button className="cn-pill classic-chat-older" disabled={data.loadingOlder} onClick={()=>{const el=pane.current;if(el)olderOffset.current={top:el.scrollTop,height:el.scrollHeight};void controller.current?.older();}}>{data.loadingOlder?'불러오는 중…':'이전 대화 보기'}</button>:null}
   {data.rows.map(row=><article className="classic-chat-row" data-mine={row.isMine} key={row.id}><div className={'cn-bubble '+(row.isMine?'mine':'other')}>{row.message}</div><div className="cn-btime">{row.sentAt.slice(5,16)}</div></article>)}
   {data.loaded&&!data.rows.length?<p className="cn-hint classic-chat-empty">아직 대화가 없어요.<br/>메시지를 보내 대화를 시작해보세요.</p>:null}
  </div>
  <form className="classic-private-compose" onSubmit={e=>{e.preventDefault();void send();}}><label><span className="sr-only">대화 메시지</span><textarea className="kko-input" value={text} disabled={busy} rows={1} placeholder="메시지를 입력하세요" onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/></label><button className="classic-chat-send" aria-label="보내기" disabled={busy||!text.trim()||!data.loaded}>➤</button></form>
  <AppToast message={error} error onDismiss={dismissError}/>
 </>;

 return inline?<div className="cn-chat-wrap">{content}</div>:<Modal title={`${name||'교사'}님과 대화`} onClose={onClose} busy={busy}>{content}</Modal>;
}
