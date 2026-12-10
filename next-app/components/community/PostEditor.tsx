'use client';
import {useCallback,useId,useRef,useState,type FormEvent} from 'react';
import {CASE_SECTIONS,caseCompose,caseParse,isCase,postTags,type PlazaPost} from '../../lib/community';
import {plazaPhoto} from '../../lib/community-photo';
import {useMember} from '../MemberArea';
import {AppToast,ErrorNote,Modal} from '../Ui';
import PostPhotos from './PostPhotos';
import BragEditor from './BragEditor';
function StandardPostEditor({post,category='사례',draft,fromRoomCase=false,photosOnly=false,onClose,onSaved}:{post?:PlazaPost;category?:string;draft?:{title:string;body:string;basis:string};fromRoomCase?:boolean;photosOnly?:boolean;onClose:()=>void;onSaved:(id:string)=>void}){
 const {request}=useMember(),initial=post?.body||draft?.body||'',parsed=caseParse(initial);
 const [cat,setCat]=useState(isCase(post?.category||category)?'사례':post?.category||category),[title,setTitle]=useState(post?.title||draft?.title||''),[body,setBody]=useState(initial),[sections,setSections]=useState(parsed||CASE_SECTIONS.map(()=>'')),[structured,setStructured]=useState(!!parsed||!initial),[tags,setTags]=useState(post?.tags.join(' ')||''),[photos,setPhotos]=useState(post?.photos||[]),[photoBusy,setPhotoBusy]=useState(false),[busy,setBusy]=useState(false),pending=useRef(false),[error,setError]=useState('');
 const formId=useId();
 const text=cat==='사례'&&structured?caseCompose(sections):body,locked=busy||photoBusy;
 const board=!photosOnly&&cat==='전도부',casePost=!photosOnly&&cat==='사례';
 const [photosChanged,setPhotosChanged]=useState(false);
 const [showCaseNotice,setShowCaseNotice]=useState(fromRoomCase);
 const dismissCaseNotice=useCallback(()=>setShowCaseNotice(false),[]);
 const dismissError=useCallback(()=>setError(''),[]);
 function changePhotos(next:string[]){setPhotos(next);if(photosOnly)setPhotosChanged(true);}
 function cancelPhotos(){if(!photosChanged||window.confirm('바꾼 내용을 버리고 나갈까요?'))onClose();}
 function toggle(){setError('');if(structured){setBody(caseCompose(sections));setStructured(false);}else{const found=caseParse(body);if(body.trim()&&!found){setShowCaseNotice(false);setError('이미 쓴 내용은 틀로 옮길 수 없어요. 내용을 비우면 틀로 쓸 수 있어요.');return;}setSections(found||CASE_SECTIONS.map(()=>''));setStructured(true);}}
 async function save(event:FormEvent){
  event.preventDefault();
  if(pending.current||photoBusy)return;
  if(photosOnly&&!photosChanged){onClose();return;}
  setError('');
  setShowCaseNotice(false);
  if(!photosOnly&&(!title.trim()||!text.trim())){
   if(board||casePost)setError(!title.trim()?'제목을 입력해주세요.':casePost&&structured?'사례 틀에서 한 칸 이상 채워주세요.':'내용을 입력해주세요.');
   else setError('제목과 내용을 입력해 주세요.');
   return;
  }
  if(!photosOnly&&text.length>5000){setError('전체 내용을 5,000자 이내로 줄여 주세요. 작성한 내용은 그대로 남아 있어요.');return;}
  pending.current=true;
  setBusy(true);
  try{
   const thumb=photos.length?photos[0]===post?.photos?.[0]&&post.thumb?post.thumb:await plazaPhoto(photos[0],true):'';
   const result=await request<{postId:string}>(photosOnly?'adminSetPlazaPhotos':'savePlazaPost',photosOnly?{postId:post?.postId,photos,thumb}:{data:{postId:post?.postId,category:cat,title,body:text,tags:postTags(tags),photos,thumb}});
   onSaved(result.postId);
  }catch(e){setError((e as Error).message);}
  finally{pending.current=false;setBusy(false);}
 }
 const titleText=photosOnly?'사진 편집 (관리자)':post?'글 수정':draft&&!fromRoomCase?'사례 초안 검토':cat==='사례'?'✍️ 성공 사례 쓰기':cat==='전도부'?'전도부 게시판 글쓰기':cat==='소감'?'💬 사용 소감 및 건의 사항 쓰기':'질문·불편신고 글쓰기';
 return <Modal title={titleText} variant="plaza" onClose={onClose} busy={locked} plazaClose={photosOnly?{label:'취소',action:cancelPhotos}:undefined}
   headingAction={<button type="submit" form={formId} className="classic-post-submit" disabled={locked}>{photosOnly?(busy?'저장 중...':'저장'):(busy?'올리는 중…':'완료')}</button>}>
   <AppToast message={showCaseNotice?'AI가 쓴 사례 초안이에요. 사실과 다른 곳은 고친 뒤 [완료]로 올려 주세요.':''} onDismiss={dismissCaseNotice}/>
   {casePost?<AppToast message={error} error onDismiss={dismissError}/>:null}
   <form id={formId} className={'pz-ov-body'+(board||casePost?' classic-wide-post-form':'')} onSubmit={save}>
     {error&&!casePost?<div className="classic-post-error"><ErrorNote message={error}/></div>:null}
     {draft&&!fromRoomCase?<aside className="notice"><p>AI가 작성한 초안입니다. 사실과 공개할 내용을 확인한 뒤 게시해 주세요.</p><details><summary>참고한 기록</summary><p className="pre-wrap">{draft.basis}</p></details></aside>:null}
     {!photosOnly?<>{(board||casePost)&&!post?<p className="pz-f-hint" style={{marginTop:4}}>공감을 많이 받으면 🔥 지금 뜨는 사례에 오르고, 매달 공감 TOP 3는 ☕ 커피 쿠폰을 받아요.</p>:null}
       {['질문','불편신고'].includes(cat)?<label className="pz-f-lbl">주제<select value={cat} disabled={locked} onChange={e=>setCat(e.target.value)}><option>질문</option><option>불편신고</option></select></label>:null}
       <label className="pz-f-lbl" htmlFor={formId+'-title'}>제목</label>
       <input id={formId+'-title'} className="pz-f-input" maxLength={80} value={title} disabled={locked}
         placeholder={cat==='사례'||board?'예: 세 번 거절당한 분이 복음방에 오시기까지':undefined} onChange={e=>setTitle(e.target.value)}/>
       <div className="pz-f-lbl">내용 {cat==='사례'?<>
         {structured?<small> (사례 틀 — 해당하는 칸만 채워도 돼요)</small>:null}
         <button type="button" className="pz-case-sw" disabled={locked} onClick={toggle}>{structured?'자유 형식으로 쓰기':'사례 틀로 쓰기'}</button>
       </>:null}</div>
       {cat==='사례'&&structured?CASE_SECTIONS.map((section,i)=><div key={section.t}>
         <label className="pz-case-q" htmlFor={formId+'-section-'+i}><b>{i+1}. {section.t}</b><small>{section.s}</small></label>
         <textarea id={formId+'-section-'+i} className={'pz-f-input'+(i===CASE_SECTIONS.length-1?' classic-post-short':'')} rows={i===CASE_SECTIONS.length-1?2:3} maxLength={1500} disabled={locked} value={sections[i]} placeholder={section.h}
           onChange={e=>setSections(values=>values.map((v,n)=>n===i?e.target.value:v))}/>
       </div>):<textarea className="pz-f-input classic-post-body" aria-label="내용" rows={board||casePost?2:10} maxLength={5000} value={body} disabled={locked} onChange={e=>setBody(e.target.value)} placeholder={cat==='사례'?'전도하며 열매 맺은 성공 사례를 들려주세요.\n어떤 상황이었고, 무엇을 했고, 어떻게 됐는지 적으면 다음 교사들께 큰 도움이 돼요.':'내용을 적어 주세요.'}/>}
       {text.length>5000?<ErrorNote message={`전체 내용 ${text.length.toLocaleString()}자. 5,000자 이내로 줄여 주세요.`}/>:null}
     </>:null}
     {photosOnly&&post?<><div className="pz-d-title" style={{fontSize:16,marginTop:4}}>{post.title}</div><div className="pz-cmt-meta" style={{marginBottom:12}}>{post.name} 교사 글 · 사진만 바뀌고 글 내용은 그대로예요.</div></>:null}
     <PostPhotos photos={photos} onChange={changePhotos} disabled={busy} onBusy={setPhotoBusy} admin={photosOnly}/>
     {!photosOnly?<><label className="pz-f-lbl" htmlFor={formId+'-tags'}>해시태그</label>
       <input id={formId+'-tags'} className="pz-f-input" value={tags} maxLength={200} disabled={locked} onChange={e=>setTags(e.target.value)} placeholder="#복음방 #섭외 #청년"/></>:null}
   </form>
 </Modal>;
}

export default function PostEditor(props:Parameters<typeof StandardPostEditor>[0]){return (props.post?.category||props.category)==='만남자랑'&&!props.photosOnly?<BragEditor {...props}/>:<StandardPostEditor {...props}/>;}
