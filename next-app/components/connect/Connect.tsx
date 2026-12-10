'use client';
import ClassicSectionHeader from '../presentation/ClassicSectionHeader';
import ClassicContact from '../presentation/ClassicContact';
import {useCallback,useEffect,useState} from 'react';
import dynamic from 'next/dynamic';
import {useSearchParams} from 'next/navigation';
import {useConnectionView,useMember,type ConnectionTab} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {AppToast,ErrorNote,Loading} from '../Ui';
import {emptyConnectCard,type ConnectCard} from '../../lib/connect';
import CardEditor from './CardEditor';
import CardSearch from './CardSearch';
import CardDetail from './CardDetail';
import HelpBoard from './HelpBoard';
import ConnectionAdmin from './ConnectionAdmin';
import PrivateChat from './PrivateChat';
import {takeEntry,type ChatDraft} from '../../lib/entry-handoff';
import {useNotices} from '../home/NoticeProvider';
const LegacyChatList=dynamic(()=>import('../entry/LegacyChatList'),{loading:()=> <Loading/>});
type Tab=ConnectionTab|'admin'|'chat';
function MyCard({onChanged}:{onChanged:()=>void}){
 const {access,session}=useMember();
 const result=useQuery<{card:ConnectCard|null;name?:string;dept?:string;region?:string}>('getConnectCard',{memberId:session.account.memberId});
 const [saved,setSaved]=useState<ConnectCard|null>(null),[removed,setRemoved]=useState(false);
 const dismissNotice=useCallback(()=>setRemoved(false),[]);
 return <><AppToast message={removed?'명함을 내렸어요.':''} onDismiss={dismissNotice}/><ErrorNote message={result.error} retry={result.reload}/>{result.loading?<Loading/>:result.data?<CardEditor initial={saved||result.data.card||{...emptyConnectCard(result.data.name||access.name),dept:result.data.dept||'',region:result.data.region||''}} exists={!!(saved||result.data.card)} onChanged={onChanged} onSaved={card=>{setSaved(card);onChanged();}} onRemoved={()=>{setSaved(null);setRemoved(true);result.reload();onChanged();}}/>:null}</>;
}
export default function Connect({legacy=false}:{legacy?:boolean}={}){
 const params=useSearchParams(),{access,session}=useMember(),{view}=useConnectionView();
 const requested=params.get('tab');
 const requestedTab:Tab|null=requested==='mine'||requested==='helps'||requested==='admin'&&access.isAdmin?requested:requested?'find':null;
 const target=params.get('with')||'';
 const initialTab=requestedTab??(target?'find':legacy?'mine':view.tab);
 return <ConnectionTabs key={JSON.stringify([session.account.memberId,requestedTab,target])} initialTab={initialTab} target={target} legacy={legacy}/>;
}
function ConnectionTabs({initialTab,target,legacy}:{initialTab:Tab;target:string;legacy:boolean}){
 const notices=useNotices();
 const {setView}=useConnectionView();
 const {access,session}=useMember(),[revision,setRevision]=useState(0),[tab,setTab]=useState<Tab>(initialTab),[visited,setVisited]=useState<Tab[]>([initialTab]),[profile,setProfile]=useState(target),[chat,setChat]=useState<ChatDraft|null>(null);
 useEffect(()=>{const draft=takeEntry('chat',session.token);if(draft)setChat(draft);},[session.token]);
 function change(value:Tab){if(legacy)setChat(null);setTab(value);setVisited(v=>v.includes(value)?v:[...v,value]);if(value!=='chat'&&value!=='admin')setView(view=>view.tab===value?view:{...view,tab:value});}
 function openChat(id:string,name:string,text?:string){setProfile('');setChat({id,name,text});}
 const tabs: [Tab,string][] = legacy?[['mine','활동 신청'],['find','교사 찾기'],['helps','도와주세요'],['chat','대화함']]:[['mine','내 명함'],['find','활동신청자'],['helps','도와주세요']];
 return <section id="sec-connect">{legacy?null:<ClassicSectionHeader title="연결"/>}<nav id="topTabs" className="kko-tabs l2 fit" aria-label="연결 메뉴">{tabs.map(([key,label])=><button key={key} className={tab===key?'on':''} aria-pressed={tab===key} onClick={()=>change(key)}>{label}{key==='find'&&notices.counts?.find||key==='helps'&&notices.counts?.helps?' N':''}</button>)}</nav><ClassicContact part="apply"/><div className="cn-wrap">{!chat&&visited.includes('mine')?<div hidden={tab!=='mine'}><MyCard onChanged={()=>setRevision(v=>v+1)}/></div>:null}{!chat&&visited.includes('find')?<div hidden={tab!=='find'}><CardSearch onOpen={setProfile} revision={revision} active={tab==='find'}/></div>:null}{!chat&&visited.includes('helps')?<div hidden={tab!=='helps'}><HelpBoard onChat={openChat} active={tab==='helps'}/></div>:null}{!chat&&visited.includes('admin')&&access.isAdmin?<div hidden={tab!=='admin'}><ConnectionAdmin onCard={setProfile}/></div>:null}{!chat&&tab==='chat'?<LegacyChatList/>:null}{chat?<PrivateChat inline key={chat.id} otherId={chat.id} name={chat.name} initialText={chat.text} delivery={chat.delivery} onClose={()=>setChat(null)}/>:null}</div>{profile?<CardDetail key={profile} memberId={profile} onClose={()=>setProfile('')} onChat={openChat}/>:null}</section>;
}
