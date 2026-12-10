'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {useMember} from '../MemberArea';
import CardDetail from '../connect/CardDetail';
import {ContactActions} from '../presentation/ClassicContact';
import {useDialogHistory} from '../../lib/use-dialog-history';
import {rememberEntry} from '../../lib/entry-handoff';
import {useQuery} from '../../lib/use-query';
import {commentOrder,CONTEST_TAG,isCase,type PostData,type PlazaComment,type PlazaPost} from '../../lib/community';
import {imageSource} from '../../lib/activity-photo';
import {ErrorNote,Loading,Modal} from '../Ui';
import PostEditor from './PostEditor';
import type {DialogAddress} from '../../lib/dialog-history';

type ContactTarget={memberId:string;name:string;author:boolean;mine:boolean};
function Contact({person,onClose,onChat}:{person:ContactTarget;onClose:()=>void;onChat:(id:string,name:string)=>void}){
 const [showCard,setShowCard]=useState(person.mine);
 const lookup=useQuery<{phone:string}>('getMemberContact',{targetId:person.memberId},!showCard);
 const noPhone=!!lookup.data&&!lookup.data.phone;
 useEffect(()=>{
  if(!noPhone||person.author||showCard)return;
  const timer=window.setTimeout(onClose,3000);
  return ()=>window.clearTimeout(timer);
 },[noPhone,person.author,showCard,onClose]);
 if(showCard||person.author&&noPhone)return <CardDetail memberId={person.memberId} onClose={onClose} onChat={onChat}/>;
 if(lookup.error)return <Modal title="연락처 확인" onClose={onClose}><ErrorNote message={lookup.error} retry={lookup.reload}/></Modal>;
 if(lookup.data?.phone)return <ContactActions name={person.name} phone={lookup.data.phone} onClose={onClose} onCard={person.author?()=>setShowCard(true):undefined}/>;
 return noPhone?<p className="classic-post-contact-notice" role="status">{person.name} 님은 등록된 전화번호가 없어요.</p>:null;
}
function Lightbox({photos,initial,onClose}:{photos:string[];initial:number;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),track=useRef<HTMLDivElement>(null);
 const [index,setIndex]=useState(initial);
 const visited=useRef(new Set([initial]));
 useDialogHistory(onClose);
 useLayoutEffect(()=>{
  const box=dialog.current,strip=track.current;
  if(!box||!strip)return;
  box.showModal();
  strip.scrollLeft=initial*strip.clientWidth;
  return ()=>box.close();
 },[initial]);
 const move=useCallback((step:number)=>{
  const strip=track.current;
  if(!strip||!strip.clientWidth)return;
  const next=Math.max(0,Math.min(photos.length-1,Math.round(strip.scrollLeft/strip.clientWidth)+step));
  strip.scrollTo({left:next*strip.clientWidth,behavior:'smooth'});
 },[photos.length]);
 useEffect(()=>{
  function key(event:KeyboardEvent){
   if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
   event.preventDefault();move(event.key==='ArrowLeft'?-1:1);
  }
  document.addEventListener('keydown',key);
  return ()=>document.removeEventListener('keydown',key);
 },[move]);
 return <dialog ref={dialog} className="pz-lightbox" aria-label="게시글 사진" onCancel={event=>{
  event.preventDefault();event.stopPropagation();onClose();
 }}>
  <div className="pz-lb-track" ref={track} onScroll={event=>{
   const {scrollLeft,clientWidth}=event.currentTarget;
   if(!clientWidth)return;
   const next=Math.max(0,Math.min(photos.length-1,Math.round(scrollLeft/clientWidth)));
   visited.current.add(next);setIndex(next);
  }}>
   {photos.map((url,i)=>{
    const preview=imageSource(url,960),src=visited.current.has(i)?url:preview;
    return <div key={i} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
     <img src={appPath(src)} alt={`사진 ${i+1}`} onError={event=>{
      const img=event.currentTarget;
      if(src===url&&preview!==url&&img.getAttribute('src')===url)img.src=preview;
     }}/>
    </div>;
   })}
  </div>
  <button type="button" className="pz-lb-x" aria-label="사진 닫기" onClick={onClose}>✕</button>
  {photos.length>1&&<>
   <span className="pz-car-n">{index+1}/{photos.length}</span>
   <button type="button" className="pz-car-arrow prev" aria-label="이전 사진" hidden={index===0} onClick={()=>move(-1)}>‹</button>
   <button type="button" className="pz-car-arrow next" aria-label="다음 사진" hidden={index===photos.length-1} onClick={()=>move(1)}>›</button>
  </>}
 </dialog>;
}
const avatarColors=['#F59E0B','#10B981','#3B82F6','#8B5CF6','#EC4899','#14B8A6','#F97316'];
export function Avatar({name,photo,small=false,tiny=false}:{name:string;photo?:string;small?:boolean;tiny?:boolean}){
 const className='pz-ava'+(tiny?' xs':small?' sm':'');
 const hash=Array.from(name).reduce((value,character)=>(Math.imul(value,31)+character.charCodeAt(0))>>>0,0);
 return photo?<img className={className} src={appPath(imageSource(photo))} alt=""/>:
  <span aria-hidden="true" className={className} style={{background:avatarColors[hash%avatarColors.length]}}>{name.charAt(0)||'?'}</span>;
}
export function elapsed(value:string){
 const stamp=value.trim().replace(' ','T');
 const date=new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(stamp)?stamp:stamp+'+09:00');
 const minutes=Math.floor((Date.now()-date.getTime())/60000);
 if(!Number.isFinite(minutes))return value.slice(0,10);
 if(minutes<1)return '방금 전';
 if(minutes<60)return minutes+'분 전';
 if(minutes<1440)return Math.floor(minutes/60)+'시간 전';
 if(minutes<43200)return Math.floor(minutes/1440)+'일 전';
 return value.slice(0,10);
}
export function ActionIcon({like=false}:{like?:boolean}){
 return <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
  {like?<path d="M7 10v12m8-16.12L14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>:
   <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>}
 </svg>;
}
function PostPhotos({photos,onOpen}:{photos:string[];onOpen:(index:number)=>void}){
 const [index,setIndex]=useState(0);
 const track=useRef<HTMLDivElement>(null);
 const current=Math.min(index,photos.length-1);
 if(current<0)return null;
 function fallback(img:HTMLImageElement,url:string){if(img.getAttribute('src')!==url)img.src=url;}
 function move(next:number){if(track.current)track.current.scrollTo({left:track.current.clientWidth*next,behavior:'smooth'});}
 if(photos.length===1)return <div className="classic-post-photos">
  <button type="button" className="classic-post-hero" onClick={()=>onOpen(0)}><img src={appPath(imageSource(photos[0],960))} onError={e=>fallback(e.currentTarget,photos[0])} alt="게시글 사진 1"/></button>
 </div>;
 return <div className="classic-post-photos">
  <div ref={track} className="pz-d-track" onScroll={event=>{
   const {scrollLeft,clientWidth}=event.currentTarget;
   if(clientWidth)setIndex(Math.round(scrollLeft/clientWidth));
  }}>
   {photos.map((url,i)=><button type="button" key={i} className="classic-post-hero" onClick={()=>onOpen(i)}><img src={appPath(imageSource(url,960))} onError={e=>fallback(e.currentTarget,url)} alt={`게시글 사진 ${i+1}`} loading={i?'lazy':'eager'}/></button>)}
  </div>
  <span className="pz-car-n">{current+1}/{photos.length}</span>
  <button type="button" className="pz-car-arrow prev" aria-label="이전 사진" hidden={!current} onClick={()=>move(current-1)}>‹</button>
  <button type="button" className="pz-car-arrow next" aria-label="다음 사진" hidden={current>=photos.length-1} onClick={()=>move(current+1)}>›</button>
  <div className="pz-car-dots" aria-hidden="true">{photos.map((_,i)=><i key={i} className={i===current?'on':''}/>)}</div>
 </div>;
}

type CommentDraft={editing:boolean;text:string};
function Comment({comment,busy,onSave,onCancel,onDelete,onContact,drafts}:{comment:PlazaComment;busy:boolean;onSave:(text:string)=>Promise<boolean>;onCancel:()=>void;onDelete:()=>void;onContact:()=>void;drafts:Map<string,CommentDraft>}){
 const saved=drafts.get(comment.commentId);
 const [editing,updateEditing]=useState(saved?.editing||false);
 const [text,updateText]=useState(saved?.text??comment.text);
 const editor=useRef<HTMLTextAreaElement>(null);
 function fit(field:HTMLTextAreaElement){
  field.style.height='auto';
  field.style.height=Math.min(200,field.scrollHeight+2)+'px';
 }
 useLayoutEffect(()=>{
  if(!editing||!editor.current)return;
  const field=editor.current;
  fit(field);
  field.focus();
  field.setSelectionRange(field.value.length,field.value.length);
 },[editing]);
 function start(){updateEditing(true);updateText(comment.text);drafts.set(comment.commentId,{editing:true,text:comment.text});}
 function finish(){updateEditing(false);drafts.delete(comment.commentId);}
 return <article className="pz-cmt">
  <Avatar name={comment.name} small/>
  <div className="classic-post-comment-main">
   {!comment.isMine&&comment.memberId?<button type="button" className="pz-cmt-name classic-post-author-button" onClick={onContact}>{comment.name}<span aria-hidden="true">✈️</span></button>:<div className="pz-cmt-name">{comment.name}</div>}
   <div className="pz-cmt-meta">{[comment.region,elapsed(comment.createdAt)].filter(Boolean).join(' · ')}</div>
   {editing?<form className="pz-cmt-edit" onSubmit={async event=>{
    event.preventDefault();
    const value=text.trim();
    if(!value){editor.current?.focus();return;}
    if(value===comment.text||await onSave(value))finish();
   }}>
    <textarea ref={editor} aria-label="댓글 수정" value={text} maxLength={1000} required disabled={busy} onChange={event=>{fit(event.currentTarget);updateText(event.target.value);drafts.set(comment.commentId,{editing:true,text:event.target.value});}}/>
    <div><button type="button" disabled={busy} onClick={()=>{finish();onCancel();}}>취소</button><button data-ok disabled={busy||!text.trim()}>저장</button></div>
   </form>:comment.isMine?<button type="button" className="pz-cmt-text classic-post-own-comment" disabled={busy} title="누르면 고칠 수 있어요" onClick={start}>{comment.text}</button>:<p className="pz-cmt-text">{comment.text}</p>}
   {comment.isMine&&!editing&&<div className="classic-post-comment-actions">
    <button type="button" className="pz-cmt-del" disabled={busy} onClick={start}>수정</button>
    <button type="button" className="pz-cmt-del" disabled={busy} onClick={()=>{if(window.confirm('댓글을 지울까요?'))onDelete();}}>삭제</button>
   </div>}
  </div>
 </article>;
}

export default function PostDetail({postId,onClose,onChanged,onDeleted,address,related=[],onOpenRelated,onPostActivity,publishedNotice}:{
 postId:string;onClose:()=>void;onChanged:()=>void;onDeleted:()=>void;address?:DialogAddress;related?:PlazaPost[];onOpenRelated?:(id:string)=>void;onPostActivity?:(post:PlazaPost)=>void;publishedNotice?:string;
}){
 const {request,access,session}=useMember();
 const router=useRouter();
 const result=useQuery<PostData>('getPlazaPost',{postId});
 const [lastLoaded,setLastLoaded]=useState<PostData|null>(null);
 const [descending,setDescending]=useState(false);
 const [menu,setMenu]=useState(false),[editing,setEditing]=useState<'post'|'photos'|null>(null);
 const [saving,setSaving]=useState(false),[error,setError]=useState<{message:string;editedCommentId?:string}|null>(null),[message,setMessage]=useState('');
 const [saveNotice,setSaveNotice]=useState('');
 useEffect(()=>{
  if(!saveNotice)return;
  const timer=window.setTimeout(()=>setSaveNotice(''),2600);
  return ()=>window.clearTimeout(timer);
 },[saveNotice]);
 const [contact,setContact]=useState<ContactTarget|null>(null),[photo,setPhoto]=useState<number|null>(null);
 const pending=useRef(false),drafts=useRef(new Map<string,CommentDraft>()),input=useRef<HTMLTextAreaElement>(null),scrollBody=useRef<HTMLDivElement>(null);
 const scrollToNewComment=useRef(false);
 const hold=useRef<ReturnType<typeof setTimeout>|null>(null),held=useRef(false);
 function cancelHold(){if(hold.current!==null){clearTimeout(hold.current);hold.current=null;}}
 useEffect(()=>cancelHold,[]);
 function authorContact(p:PlazaPost){if(p.memberId)setContact({memberId:p.memberId,name:p.name,author:true,mine:p.isMine});}
 function openChat(id:string,name:string){
  rememberEntry({hints:session.account,chat:{id,name,text:''},coaching:null},session.token);
  router.push('/connect');
 }
 const data=result.data||(result.loading&&lastLoaded?.post.postId===postId?lastLoaded:null);
 const post=data?.post,loadedComments=data?.comments;
 const busy=saving||Boolean(post&&result.loading);
 const comments=useMemo(()=>loadedComments?commentOrder(loadedComments,descending):[],[loadedComments,descending]);
 const boardPost=post?.category==='전도부';
 const suggestions=related.filter(row=>row.postId!==postId&&(!boardPost||row.category!=='전도부')).slice(0,5);
 useEffect(()=>{
  if(!result.data)return;
  setLastLoaded(result.data);
  onPostActivity?.(result.data.post);
 },[result.data,onPostActivity]);
 useEffect(()=>{
  if(!result.data||!scrollToNewComment.current)return;
  scrollToNewComment.current=false;
  scrollBody.current?.scrollTo({top:scrollBody.current.scrollHeight});
 },[result.data]);
 async function change(action:string,body:Record<string,unknown>={},deleted=false){
  if(pending.current)return false;
  pending.current=true;
  setSaving(true);setError(null);setMessage('');
  try{
   await request(action,{postId,...body});
   if(deleted){onChanged();onDeleted();}
   else {result.reload();setMessage('저장했어요.');}
   return true;
  }catch(e){
   const editedCommentId=action==='editPlazaComment'&&typeof body.commentId==='string'?body.commentId:undefined;
   setError({message:(e as Error).message,editedCommentId});
   return false;
  }
  finally{pending.current=false;setSaving(false);}
 }
 if(editing&&post)return <PostEditor post={post} photosOnly={editing==='photos'} onClose={()=>setEditing(null)} onSaved={()=>{
  if(editing==='photos')setSaveNotice('사진을 바꿔 올렸어요.');
  else if(post.category==='전도부')setSaveNotice('글을 고쳤어요.');
  setEditing(null);result.reload();onChanged();
 }}/>;
 const contestPost=post?.title.startsWith(CONTEST_TAG);
 const label=post&&(contestPost?'🏷️ 이름 공모':boardPost?'📣 전도부 자유 게시판':isCase(post.category)?'🎯 성공 사례':post.category);
 const menuButton=post&&(post.isMine||access.isAdmin)?<button type="button" disabled={busy} aria-label="게시글 관리" onClick={()=>setMenu(true)}>⋯</button>:<span className="classic-post-bar-space" aria-hidden="true"/>;
 return <Modal address={address} title="교사광장" variant="plaza-detail" headingAction={menuButton} onClose={onClose} busy={busy}>
  <div className="pz-ov-body" ref={scrollBody}>
   <ErrorNote message={result.error} retry={result.reload}/>
   {!post&&result.loading?<Loading/>:null}
   {post&&<>
    <PostPhotos photos={post.photos||[]} onOpen={setPhoto}/>
    {label&&<span className={'pz-cat '+(boardPost&&!contestPost?'c-ad':'c-case')}>{label}</span>}
    <button type="button" className="pz-author classic-post-author-button" onPointerDown={event=>{
      held.current=false;cancelHold();
      if(event.pointerType==='touch')hold.current=setTimeout(()=>{held.current=true;authorContact(post);},500);
     }} onPointerUp={cancelHold} onPointerMove={cancelHold} onPointerCancel={cancelHold}
      onContextMenu={event=>event.preventDefault()} onClick={()=>{if(!held.current)authorContact(post);held.current=false;}}>
     <Avatar name={post.name} photo={post.authorPhoto}/>
     <span><b>{post.name}</b>{!post.isMine&&<span className="pz-author-hint">✈️ 연락 ›</span>}
      <span className="pz-cmt-meta">{[[post.region,post.dept].filter(Boolean).join(' '),elapsed(post.createdAt)].filter(Boolean).join(' · ')}{post.updatedAt&&post.updatedAt!==post.createdAt?' (수정됨)':''}</span>
     </span>
    </button>
    <h3 className="pz-d-title">{post.title}</h3>
    <div className="pz-d-body">{(post.body||'').split('\n').map((line,i)=>isCase(post.category)&&/^\s*\d+\.\s*\S/.test(line)&&line.length<=60?<strong key={i} className="pz-d-h">{line}</strong>:<span key={i}>{line||'\u00a0'}</span>)}</div>
    {post.tags.length>0&&<div className="pz-tags">{post.tags.map(tag=><span key={tag}>#{tag}</span>)}</div>}
    {post.likeCount>0&&<div className="pz-react">💜 교사 {post.likeCount}명이 공감했어요</div>}
    <div className="pz-actions">
     <button type="button" className={post.liked?'on':''} aria-pressed={post.liked} disabled={busy} onClick={()=>void change('togglePlazaLike')}><ActionIcon like/>공감 {post.likeCount}</button>
     <button type="button" onClick={()=>input.current?.focus()}><ActionIcon/>댓글 {comments.length}</button>
    </div>
    <nav className="pz-sort" aria-label="댓글 정렬">
     <button type="button" className={!descending?'on':''} aria-pressed={!descending} onClick={()=>setDescending(false)}>등록순</button>
     <button type="button" className={descending?'on':''} aria-pressed={descending} onClick={()=>setDescending(true)}>최신순</button>
    </nav>
    {comments.length?comments.map(comment=><Comment key={comment.commentId} comment={comment} busy={busy} drafts={drafts.current}
      onContact={()=>setContact({memberId:comment.memberId,name:comment.name,author:false,mine:false})}
      onSave={text=>change('editPlazaComment',{commentId:comment.commentId,text})}
      onCancel={()=>setError(current=>current?.editedCommentId===comment.commentId?null:current)}
      onDelete={()=>void change('deletePlazaComment',{commentId:comment.commentId})}/>):
     <p className="pz-empty">첫 댓글로 응원을 남겨주세요.</p>}
    {onOpenRelated&&suggestions.length>0&&<section className="pz-popular">
     <div className="classic-post-related-title"><strong>교사광장 인기글</strong><button type="button" className="text-button" disabled={busy} onClick={onClose}>더보기 ›</button></div>
     {suggestions.map(row=><button className="pz-row" type="button" key={row.postId} disabled={busy} onClick={()=>onOpenRelated(row.postId)}>
      <span className="pz-row-main"><b className="pz-title">{row.title}</b><span className="pz-sum">{row.summary}</span><span className="pz-cmt-meta">{[row.name,row.region,elapsed(row.createdAt)].filter(Boolean).join(' · ')}</span></span>
      {row.thumb&&<img className="pz-thumb" src={appPath(imageSource(row.thumb))} loading="lazy" alt=""/>}
     </button>)}
    </section>}
   </>}
  </div>
  {post&&<form className="pz-cmt-bar" onSubmit={async event=>{
   event.preventDefault();const text=input.current?.value.trim();if(!text)return;
   if(await change('addPlazaComment',{text})){
    if(input.current){input.current.value='';input.current.style.height='';}
    scrollToNewComment.current=!descending;
   }
  }}>
   <textarea ref={input} aria-label="댓글 쓰기" rows={1} placeholder="따뜻한 댓글을 남겨주세요" maxLength={1000} disabled={busy} required onChange={event=>{
    event.target.style.height='auto';event.target.style.height=Math.min(120,event.target.scrollHeight)+'px';
   }}/>
   <button disabled={busy}>등록</button>
  </form>}
  {message&&<span className="sr-only" role="status">{message}</span>}
  {saveNotice||publishedNotice?<div className="classic-app-toast" role="status">{saveNotice||publishedNotice}</div>:null}
  {!menu&&<ErrorNote message={error?.message||''}/>}
  {menu&&post&&<Modal title="게시글 관리" variant="sheet" onClose={()=>{setMenu(false);setError(null);}} busy={busy}>
   <div className="classic-post-menu">
    {access.isAdmin&&<button type="button" className="kko-btn-outline" onClick={()=>{setMenu(false);setEditing('photos');}}>🛡️ 사진 편집 (관리자) — 모자이크·삭제·교체</button>}
    {post.isMine&&<button type="button" className="kko-btn-outline" disabled={busy} onClick={()=>{setMenu(false);setEditing('post');}}>✏️ 글 수정하기</button>}
    {(post.isMine||post.canDelete)&&<button type="button" className="kko-btn-outline danger" disabled={busy} onClick={()=>{
     if(pending.current||!window.confirm('이 글을 지울까요? 되돌릴 수 없어요.'))return;
     setMenu(false);
     void change('deletePlazaPost',{},true);
    }}>🗑️ 글 삭제하기{post.isMine?'':' (관리자)'}</button>}
    <ErrorNote message={error?.message||''}/>
   </div>
  </Modal>}
  {contact&&<Contact key={contact.memberId+String(contact.author)} person={contact} onClose={()=>setContact(null)} onChat={openChat}/>}
  {photo!==null&&post?.photos&&<Lightbox photos={post.photos} initial={photo} onClose={()=>setPhoto(null)}/>}
 </Modal>;
}
