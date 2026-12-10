'use client';
import {appStorage,appPath} from '../../../shared/app-path.mjs';
import {useEffect,useId,useState} from 'react';
import {useMember} from '../MemberArea';
import {Modal,ErrorNote} from '../Ui';
import {VIDEO_PARTS,VT_AUTO_SKIP,vdIdFrom,vdSimilarTitle} from '../../lib/learning-content.mjs';
import type {Video,RequestRow} from '../../lib/learning';
import {useLearningJobs} from './LearningJobs';
import {useLearningTask} from './useLearningTask';
import styles from './LibraryRequests.module.css';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {DuplicateNotice} from './LibraryRequests';
const partIcons: Record<string,string> = {소양:'🌱', 상담:'💬', 밭갈기:'🌾', 무신앙:'🧭', 복음방:'📖'};

export default function VideoForm({video,asRequest,part,videos,requests,onClose,onSaved}:{video:Video|null;asRequest:boolean;part:string;videos:Video[];requests:RequestRow[];onClose:()=>void;onSaved:(v:Video,changed:boolean)=>void}){
 const titleId=useId();
 const {request,query,session}=useMember(),task=useLearningTask(),jobs=useLearningJobs(),[form,setForm]=useState({url:video?'https://youtu.be/'+video.videoId:'',title:video?.title||'',parts:video?.part.split(',').filter(Boolean)||(part?[part]:[]),description:video?.description||'',uploadDate:video?.uploadDate||new Date(Date.now()+9*3600e3).toISOString().slice(0,10),phone:''}),[preview,setPreview]=useState(''),[confirm,setConfirm]=useState(false),[serverSimilar,setServerSimilar]=useState<{title:string;videoId:string}[]>([]);
 const key='req_phone:'+session.account.memberId,id=vdIdFrom(form.url),pool=[...videos,...requests.filter(r=>r.status==='신청')].filter(v=>v.id!==video?.id),same=pool.find(v=>v.videoId===id),similar=pool.filter(v=>v.videoId!==id&&vdSimilarTitle(v.title,form.title)).slice(0,3),duplicates=serverSimilar.length?serverSimilar:similar;
 useEffect(()=>{try{setForm(f=>({...f,phone:appStorage(localStorage).getItem(key)||''}));}catch{}},[key]);
 useEffect(()=>{let active=true;setPreview('');if(!id)return;const timer=setTimeout(()=>{void query<{title:string;author?:string;warning?:string}>('getVideoInfo',{url:id}).then(r=>{if(active){setPreview(r.warning||(r.author?'채널: '+r.author:''));setForm(f=>({...f,title:f.title.trim()?f.title:r.title||''}));}}).catch(e=>{if(active)setPreview(e.message);});},400);return()=>{active=false;clearTimeout(timer);};},[id,query]);
 function change(p:Partial<typeof form>){setForm(f=>({...f,...p}));setConfirm(false);setServerSimilar([]);}
 async function save(){if(!id){task.setError('유튜브 주소를 확인해 주세요.');return;}if(same){task.setError('이미 등록되거나 신청된 영상이에요.');return;}if(!form.parts.length){task.setError('코너를 하나 이상 골라 주세요.');return;}if(asRequest&&form.phone.replace(/\D/g,'').length<9){task.setError('연락받을 전화번호를 적어 주세요.');return;}if(duplicates.length&&!confirm){setConfirm(true);return;}await task.run(async()=>{const r=await request<{id:string;title?:string;needConfirm?:boolean;similar?:{title:string;videoId:string}[]}>(asRequest?'requestVideo':'saveVideo',{video:{...form,id:video?.id||'',url:id,title:/^https?:|youtu.?be/i.test(form.title.trim())?'':form.title.trim(),force:confirm}});const saved={id:r.id,videoId:id,title:r.title||form.title,part:form.parts.join(','),description:form.description,uploadDate:form.uploadDate},changed=!video||video.videoId!==id;if(!r.needConfirm&&!asRequest&&changed&&!VT_AUTO_SKIP.test(saved.title))jobs.run(saved,{restart:!!video});if(!task.alive.current)return;if(r.needConfirm){setServerSimilar(r.similar||[]);setConfirm(true);return;}if(asRequest){try{appStorage(localStorage).setItem(key,form.phone.trim());}catch{}}onSaved(saved,changed);});}
 const title=video?'영상 수정':asRequest?'영상 올리기 신청':'영상 등록';
 return <Modal variant="sheet" title={title} sheetTitleId={titleId} onClose={onClose} busy={task.busy}>
  <form className="catalog-editor" onSubmit={e=>{e.preventDefault();void save();}}>
   <h3 id={titleId} className="att-title">{title}</h3>
   {asRequest&&<div className="att-muted catalog-request-intro">유튜브 주소와 넣을 코너를 골라 신청하면, 교육부·전도부에서 확인하고 승인한 뒤 영상 목록에 올라가요.</div>}
   <fieldset disabled={task.busy}>
    <label className="cal-lbl" htmlFor="vdFUrl">유튜브 주소 <span className="cal-req">*</span></label>
    <input className="cal-inp" id="vdFUrl" placeholder="https://youtu.be/... 또는 youtube.com/watch?v=..." autoComplete="off" required value={form.url} onChange={e=>change({url:e.target.value})}/>
    <div className="vd-prev">{id?<><img src={appPath(`https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`)} alt=""/><small className="att-muted">{preview}</small></>:form.url.trim()&&<span className="att-muted">유튜브 주소가 아니에요.</span>}</div>
    {same&&<DuplicateNotice matches={{same:{title:same.title,pending:'status' in same&&same.status==='신청'},similar:[]}}/>}
    {duplicates.length>0&&<div className={styles.duplicate}><b>비슷한 영상이 있어요. 같은 내용인지 확인해 주세요.</b>
     {duplicates.map((item,i)=><a key={i} href={appPath(`https://youtu.be/${encodeURIComponent(item.videoId||'')}`)} target="_blank" rel="noopener noreferrer">{item.title}</a>)}</div>}
    <div className="cal-lbl" id="vdPartLabel">{asRequest?'넣을 코너':'파트'} <span className="cal-req">*</span> <small className="att-muted">(여러 개 고를 수 있어요)</small></div>
    <div className="att-org-chips" role="group" aria-labelledby="vdPartLabel">{VIDEO_PARTS.map(p=><button type="button" key={p}
     className={'att-opt'+(form.parts.includes(p)?' on':'')} aria-pressed={form.parts.includes(p)}
     onClick={()=>change({parts:VIDEO_PARTS.filter(x=>x===p?!form.parts.includes(p):form.parts.includes(x))})}>{partIcons[p]} {p}</button>)}</div>
    <label className="cal-lbl" htmlFor="vdFTitle">제목 <span className="cal-req">*</span></label>
    <input className="cal-inp" id="vdFTitle" placeholder="주소를 넣으면 자동으로 채워져요" maxLength={120} value={form.title} onChange={e=>change({title:e.target.value})}/>
    <label className="cal-lbl" htmlFor="vdFDesc">간단 설명 <small className="att-muted">(50자 이내)</small></label>
    <input className="cal-inp" id="vdFDesc" maxLength={50} value={form.description} onChange={e=>change({description:e.target.value})}/>
    {asRequest?<><label className="cal-lbl" htmlFor="vdFPhone">연락받을 전화번호 <span className="cal-req">*</span> <small className="att-muted">(담당자만 봐요)</small></label>
     <input className="cal-inp" id="vdFPhone" placeholder="010-0000-0000" type="tel" inputMode="tel" required maxLength={20} value={form.phone} onChange={e=>change({phone:e.target.value})}/></>:<>
     <label className="cal-lbl" htmlFor="vdFDate">등록일</label><input className="cal-inp" id="vdFDate" type="date" value={form.uploadDate} onChange={e=>change({uploadDate:e.target.value})}/></>}
    <ErrorNote message={task.error}/>
    <div className="vd-actions"><button type="button" className="kko-btn-outline" onClick={onClose}>취소</button>
     <button className="kko-btn-main" disabled={!!same}>{task.busy?'저장 중…':confirm?'다른 영상이 맞아요 · 저장':video?'수정 저장':asRequest?'신청하기':'등록하기'}</button></div>
   </fieldset>
  </form>{!task.busy&&<MobileMenuSlot className="video-editor-menu"/>}
 </Modal>;
}
