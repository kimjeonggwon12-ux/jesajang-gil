'use client';
import {appStorage,appPath} from '../../../shared/app-path.mjs';

import {useEffect,useId,useState} from 'react';
import {useMember} from '../MemberArea';
import {Modal,ErrorNote,Loading} from '../Ui';
import {useLearningTask} from './useLearningTask';
import {VIDEO_PARTS,VT_AUTO_SKIP,vdDate} from '../../lib/learning-content.mjs';
import type {Requests,RequestRow,VideoMatches} from '../../lib/learning';
import {useLearningJobs} from './LearningJobs';
import styles from './LibraryRequests.module.css';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';

export function BookRequestForm({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}){
 const {request,session}=useMember(),task=useLearningTask(),[form,setForm]=useState({title:'',part:'',note:'',phone:''});
 const key='req_phone:'+session.account.memberId;
 const headingId=useId();
 useEffect(()=>{try{setForm(f=>({...f,phone:appStorage(localStorage).getItem(key)||''}));}catch{}},[key]);

 return <Modal variant="sheet" title="교재 신청" sheetTitleId={headingId} onClose={onClose} busy={task.busy}>
  <form className="catalog-editor" noValidate onSubmit={event=>{
   event.preventDefault();
   if(!form.title.trim()){task.setError('희망하는 교재를 적어 주세요.');return;}
   if(form.phone.replace(/\D/g,'').length<9){task.setError('연락받을 전화번호를 적어 주세요.');return;}
   void task.run(async()=>{
    await request('requestTextbook',{wish:form});
    if(task.alive.current){try{appStorage(localStorage).setItem(key,form.phone.trim());}catch{}onSaved();}
   });
  }}>
   <h3 id={headingId} className="att-title">교재 신청</h3><div className="att-muted catalog-request-intro">희망하는 교재를 알려 주시면 교육부·전도부에서 확인해요.</div>
   <fieldset disabled={task.busy}>
    <label className="cal-lbl" htmlFor="twTitle">희망하는 교재 <span className="cal-req">*</span></label><input className="cal-inp" id="twTitle" required maxLength={80} placeholder="예: 무신앙자 첫 만남 대화 교재" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
    <div className="cal-lbl" id="twPartLabel">분류 <span className="att-muted" style={{fontWeight:400}}>(고르지 않아도 돼요)</span></div>
    <div className="att-org-chips" role="group" aria-labelledby="twPartLabel">{VIDEO_PARTS.map(part=><button className={'att-opt'+(part===form.part?' on':'')} type="button" key={part} aria-pressed={part===form.part} onClick={()=>setForm({...form,part:part===form.part?'':part})}>{part}</button>)}</div>
    <label className="cal-lbl" htmlFor="twNote">어떤 내용이면 좋을까요? <span className="att-muted" style={{fontWeight:400}}>(300자 이내)</span></label><textarea className="cal-inp" id="twNote" rows={4} maxLength={300} style={{height:'auto',padding:'10px 12px',lineHeight:1.5}} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/>
    <label className="cal-lbl" htmlFor="twPhone">연락받을 전화번호 <span className="cal-req">*</span> <span className="att-muted" style={{fontWeight:400}}>(담당자만 봐요)</span></label><input className="cal-inp" id="twPhone" type="tel" inputMode="tel" placeholder="010-0000-0000" required maxLength={20} value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/>
    <ErrorNote message={task.error}/>
    <div className="vd-actions"><button type="button" className="kko-btn-outline" onClick={onClose}>취소</button><button className="kko-btn-main">{task.busy?'신청 중…':'신청하기'}</button></div>
   </fieldset>
  </form>{!task.busy&&<MobileMenuSlot className="video-editor-menu"/>}
 </Modal>;
}

export function DuplicateNotice({matches}:{matches?:VideoMatches}){
 if(matches?.same){
  const where=matches.same.pending?'승인을 기다리는 신청':'올라와 있는 영상';
  return <div className={styles.duplicate+' '+styles.same}><b>이미 {where}이에요.</b>「{matches.same.title}」<br/>제목을 다르게 적어도 같은 유튜브 영상이라 다시 올릴 수 없어요.</div>;
 }
 if(!matches?.similar.length)return null;
 return <div className={styles.duplicate}><b>비슷한 영상이 이미 있어요. 같은 내용인지 먼저 확인해 주세요.</b>
  {matches.similar.map((v,i)=><a key={i} href={appPath(`https://youtu.be/${encodeURIComponent(v.videoId)}`)} target="_blank" rel="noopener noreferrer">「{v.title}」 · {v.pending?'승인을 기다리는 신청':'올라와 있는 영상'} ↗</a>)}
 </div>;
}

const reviewNotice={
 approve:'승인했어요. 영상 목록에 올라갔어요.',
 reject:'반려했어요.',
 checked:'확인 처리했어요.',
 remove:'지웠어요.',
};

export default function LibraryRequests({data,loading,error,reload,onBook,onVideo,onApproved}:{data:Requests|null;loading:boolean;error:string;reload:()=>void;onBook:()=>void;onVideo:()=>void;onApproved:()=>void}){
 const {request}=useMember(),jobs=useLearningJobs(),task=useLearningTask();
 const [drafts,setDrafts]=useState<Record<string,string>>({}),[parts,setParts]=useState<Record<string,string[]>>({});
 const [confirm,setConfirm]=useState<{id:string;kind:'reject'|'remove'}|null>(null);
 const bookPending=data?.wishes.filter(row=>row.status==='신청').length||0;
 const videoPending=data?.requests.filter(row=>row.status==='신청').length||0;

 async function review(row:RequestRow,kind:'approve'|'reject'|'checked'|'remove'){
  if(kind==='reject'&&(confirm?.id!==row.id||confirm.kind!==kind)){setConfirm({id:row.id,kind});return;}
  const selected=parts[row.id]||row.part.split(',').filter(Boolean);
  if(kind==='approve'&&!selected.length){task.setError('코너를 하나 이상 골라 주세요.');return;}
  await task.run(async()=>{
   await request(row.videoId?'reviewVideoRequest':'reviewTextbookRequest',{id:row.id,approve:kind==='approve',parts:selected,remove:kind==='remove'});
   if(kind==='approve'&&row.videoId&&!VT_AUTO_SKIP.test(row.title))jobs.run({id:row.id,videoId:row.videoId,title:row.title,part:selected.join(','),description:row.description||'',uploadDate:row.requestDate});
   if(!task.alive.current)return;
   setConfirm(null);
   reload();
   task.setNotice(reviewNotice[kind]);
   if(kind==='approve')onApproved();
  });
 }

 function render(row:RequestRow){
  const allowed=data?.isApprover&&row.status==='신청',selected=parts[row.id]||row.part.split(',').filter(Boolean);
  const status=row.videoId?(row.status==='반려'?'반려':'승인 대기'):(row.status==='신청'?'확인 대기':'확인됨');
  return <article className={styles.entry} key={row.id}>
   {row.videoId?<a className={styles.thumbnail} href={appPath(`https://youtu.be/${encodeURIComponent(row.videoId)}`)} aria-label={`${row.title} 유튜브에서 미리 보기`} target="_blank" rel="noopener noreferrer">
    <img src={appPath(`https://i.ytimg.com/vi/${encodeURIComponent(row.videoId)}/hqdefault.jpg`)} loading="lazy" alt=""/>
   </a>:null}
   <div className={styles.entryBody}>
    <h4>{row.title}</h4>
    {row.note?<p className={styles.meta+' preserve-lines'} style={{color:'#444'}}>{row.note}</p>:null}
    <p className={styles.meta}>{!row.videoId&&row.part?`${row.part} · `:''}{row.createdBy} · {vdDate(row.requestDate)} 신청 {!allowed?<span className={styles.status} data-inactive={row.status!=='신청'}>{status}</span>:null}</p>
    {row.videoId?<div className={styles.choices} role="group" aria-label="게시할 코너">
     {allowed?VIDEO_PARTS.map(part=><button key={part} type="button" disabled={task.busy} aria-pressed={selected.includes(part)} onClick={()=>setParts({...parts,[row.id]:VIDEO_PARTS.filter(value=>value===part?!selected.includes(part):selected.includes(value))})}>{part}</button>):selected.map(part=><span className="vd-tag" key={part}>{part}</span>)}
    </div>:null}
    {allowed&&row.videoId?<DuplicateNotice matches={row.matches}/>:null}
    {row.phone?<p className={styles.meta}>연락처 <strong>{row.phone}</strong> <span className={styles.contacts}><a href={appPath('tel:'+row.phone.replace(/[^+\d]/g,''))}>📞 전화</a> <a href={appPath('sms:'+row.phone.replace(/[^+\d]/g,''))}>💬 문자</a> <a href={appPath('https://t.me/+'+row.phone.replace(/\D/g,'').replace(/^0/,'82'))} target="_blank" rel="noopener noreferrer">✈️ 텔레그램</a></span></p>:null}
    {!!data?.comments[row.id]?.length&&<div className={styles.thread}>{data.comments[row.id].map(comment=><div className={styles.comment} key={comment.id}><strong>{comment.name}{comment.staff&&<i>담당</i>}</strong> <time>{comment.at.slice(5).replace('-','/')}</time><p className="preserve-lines">{comment.text}</p></div>)}</div>}
    {row.mine||data?.isApprover?<form className={styles.commentForm} onSubmit={event=>{
     event.preventDefault();
     const text=(drafts[row.id]||'').trim();
     if(!text)return;
     void task.run(async()=>{
      await request('addRequestComment',{reqId:row.id,text});
      if(task.alive.current){setDrafts({...drafts,[row.id]:''});reload();}
     });
    }}><input aria-label={`${row.title} 댓글`} placeholder="댓글 남기기" maxLength={300} value={drafts[row.id]||''} disabled={task.busy} onChange={e=>setDrafts({...drafts,[row.id]:e.target.value})}/><button className="secondary" disabled={task.busy||!drafts[row.id]?.trim()}>등록</button></form>:null}
    {data?.isApprover?<div className={styles.review}>
     {allowed?<button className="primary" disabled={task.busy} onClick={()=>void review(row,row.videoId?'approve':'checked')}>{row.videoId?'승인':'확인'}</button>:null}
     {allowed&&row.videoId?<button className="secondary" disabled={task.busy} onClick={()=>void review(row,'reject')}>{confirm?.id===row.id&&confirm.kind==='reject'?'한 번 더 누르면 반려':'반려'}</button>:null}
     {!row.videoId?<button className="secondary" disabled={task.busy} onClick={()=>void review(row,'remove')}>{confirm?.id===row.id&&confirm.kind==='remove'?'삭제 확정':'지우기'}</button>:null}
    </div>:null}
   </div>
  </article>;
 }

 return <div className={styles.requests}>
  <ErrorNote message={error} retry={reload}/><ErrorNote message={task.error}/>{task.notice?<p role="status">{task.notice}</p>:null}
  <section>
   <header className={styles.heading}><h2>희망하는 교재가 있나요?</h2><p>이런 교재가 있으면 좋겠다 싶은 것을 알려 주세요. 교육부·전도부에서 확인하고 준비해요.</p></header>
   <button className={`kko-btn-main ${styles.requestButton}`} disabled={!data?.canRequest} onClick={onBook}>+ 교재 신청</button>
   {data?.wishes.length?<div className={styles.list}><h3>{data.isApprover?`확인을 기다리는 교재 신청 ${bookPending}건`:'내가 신청한 교재'}</h3>{data.wishes.map(render)}</div>:null}
  </section>
  <section>
   <header className={styles.heading}><h2>영상 신청</h2><p>좋은 영상을 발견하셨나요? 유튜브 주소와 넣을 코너(소양·상담·밭갈기·무신앙·복음방)를 골라 신청하면, 교육부·전도부에서 확인하고 승인한 뒤 올라가요.</p></header>
   <button className={`kko-btn-main ${styles.requestButton}`} disabled={!data?.canRequest} onClick={onVideo}>+ 영상 올리기 신청</button>
   {data?.requests.length?<div className={styles.list}><h3>{data.isApprover?`승인을 기다리는 영상 ${videoPending}건`:'내가 신청한 영상'}</h3>
    <p className={styles.listHint}>{data.isApprover?'넣을 코너를 확인하고 [승인]하면 바로 올라가요. 그림을 누르면 유튜브에서 미리 볼 수 있어요.':'교육부·전도부에서 승인하면 영상 목록에 올라가요.'}</p>
    {data.requests.map(render)}
   </div>:loading?<Loading/>:data?<p className={styles.noVideos}>{data.isApprover?'승인을 기다리는 영상이 없어요.':'아직 신청한 영상이 없어요.'}</p>:null}
  </section>
 </div>;
}
