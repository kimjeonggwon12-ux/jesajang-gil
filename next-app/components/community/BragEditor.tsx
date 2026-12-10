'use client';
import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote,Modal} from '../Ui';
import type {PlazaPost} from '../../lib/community';
import {plazaPhoto} from '../../lib/community-photo';
import PostPhotos from './PostPhotos';
const departments=['교역자','자문회','장년회','부녀회','청년회'];
const keys=[['dept','🏢 부서'],['region','📍 지역'],['name','🙋 이름'],['with','🤝 함께한 사람']] as const;
type Fields={dept:string;region:string;name:string;with:string;story:string};
export function parseBrag(body:string,name=''):Fields{const value:Fields={dept:'',region:'',name,with:'',story:''};for(const line of body.split('\n'))for(const [key,label] of keys)if(line.startsWith(label+':'))value[key]=line.slice(label.length+1).trim();const index=body.indexOf('💬 만남 이야기');value.story=index<0?body.trim():body.slice(index+'💬 만남 이야기'.length).trim();return value;}
export function composeBrag(value:Fields){return keys.filter(([key])=>value[key].trim()).map(([key,label])=>label+': '+value[key].trim()).join('\n')+'\n\n💬 만남 이야기\n'+value.story.trim();}
export default function BragEditor({post,onClose,onSaved}:{post?:PlazaPost;onClose:()=>void;onSaved:(id:string)=>void}){
 const {access,request}=useMember(),id=useId(),pending=useRef(false),[fields,setFields]=useState(()=>parseBrag(post?.body||'',access.name)),[photos,setPhotos]=useState((post?.photos||[]).slice(0,3)),[photoBusy,setPhotoBusy]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const form=useRef<HTMLFormElement>(null);
 const restoreTopAfterMosaic=useRef(false);
 useEffect(()=>{
  if(!restoreTopAfterMosaic.current)return;
  restoreTopAfterMosaic.current=false;
  // 중첩 대화창이 닫히며 초점을 돌려준 뒤 작성 양식의 시작을 다시 보여 준다.
  const frame=requestAnimationFrame(()=>{
   const body=form.current;
   if(!body)return;
   body.focus({preventScroll:true});
   body.scrollTop=0;
  });
  return ()=>cancelAnimationFrame(frame);
 },[photos]);
 const locked=busy||photoBusy;function update(key:keyof Fields,value:string){setFields(current=>({...current,[key]:value}));}
 async function save(event:FormEvent){event.preventDefault();if(pending.current||photoBusy)return;setError('');for(const [key,message] of [['dept','부서를 골라 주세요.'],['region','지역을 적어 주세요.'],['name','이름을 적어 주세요.'],['story','간단한 이야기를 적어 주세요.']] as const)if(!fields[key].trim()){setError(message);return;}pending.current=true;setBusy(true);try{const thumb=photos[0]?photos[0]===post?.photos?.[0]&&post.thumb?post.thumb:await plazaPhoto(photos[0],true):'';const result=await request<{postId:string}>('savePlazaPost',{data:{postId:post?.postId||'',category:'만남자랑',title:`[만남 사진 자랑] ${fields.dept} ${fields.region.trim()} ${fields.name.trim()}`.slice(0,80),body:composeBrag(fields),tags:['720이벤트',fields.dept,fields.region.trim()],photos,thumb}});onSaved(result.postId);}catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);}}
 return <Modal title={post?'만남 사진 자랑 고치기':'🤝 만남 사진 자랑하기'} variant="plaza" busy={locked} onClose={onClose}
  headingAction={<button type="submit" form={id} className="classic-post-submit" disabled={locked}>{busy?'올리는 중...':'올리기'}</button>}>
  <form id={id} ref={form} tabIndex={-1} onSubmit={save} className="pz-ov-body classic-wide-post-form">
   <ErrorNote message={error}/>
   <div className="pz-brag-hd">
    <b>전도 30일 720 이벤트</b>
    <span><b style={{display:'inline',color:'inherit',fontSize:'inherit'}}>첫 만남부터 만남 단계까지</b>의 이야기를 자랑해 주세요! 생생할수록 다른 교사들에게 큰 힘이 돼요 💪 (상담부터 시온산까지는 사례에 적어 주세요)</span>
   </div>
   <fieldset disabled={locked}>
    <div className="pz-brag-row">
     <div>
      <label className="pz-f-lbl" htmlFor={id+'-dept'}>부서</label>
      <select id={id+'-dept'} className="pz-f-input" style={{height:'auto'}} value={fields.dept} onChange={e=>update('dept',e.target.value)}>
       <option value="">고르기</option>{departments.map(dept=><option key={dept}>{dept}</option>)}
      </select>
     </div>
     <div>
      <label className="pz-f-lbl" htmlFor={id+'-region'}>지역</label>
      <input id={id+'-region'} className="pz-f-input" style={{height:'auto'}} maxLength={20} placeholder="예: 03지역" value={fields.region} onChange={e=>update('region',e.target.value)}/>
     </div>
    </div>
    <label className="pz-f-lbl" htmlFor={id+'-name'}>이름</label>
    <input id={id+'-name'} className="pz-f-input" style={{height:'auto'}} maxLength={20} value={fields.name} onChange={e=>update('name',e.target.value)}/>
    <label className="pz-f-lbl" htmlFor={id+'-with'}>함께한 사람 <small>(인도자·섬김이·협력자 등)</small></label>
    <input id={id+'-with'} className="pz-f-input" style={{height:'auto'}} maxLength={100} placeholder="예: 김OO 인도자, 이OO 섬김이" value={fields.with} onChange={e=>update('with',e.target.value)}/>
    <label className="pz-f-lbl" htmlFor={id+'-story'}>간단한 이야기</label>
    <div id={id+'-story-hint'} className="pz-f-hint">언제, 어디서, 어떤 만남이었는지 짧게 적어 주세요. 두세 줄이면 충분해요 😊</div>
    <textarea id={id+'-story'} aria-describedby={id+'-story-hint'} className="pz-f-input" maxLength={2000} style={{minHeight:130,lineHeight:1.6}}
     placeholder={'예) 오늘 카페에서 사랑이와 처음 만났어요. 아이 키우는 고민을 한참 들어 드렸더니 "다음 주에 또 봬요!" 하셨어요 ☕'} value={fields.story} onChange={e=>update('story',e.target.value)}/>
   </fieldset>
   <PostPhotos maxPhotos={3} photos={photos} onChange={setPhotos} disabled={busy} onBusy={setPhotoBusy}
    onMosaicApplied={()=>{restoreTopAfterMosaic.current=true;}}
    photoHint={<div className="pz-brag-mz">🙈 <b>사랑이는 꼭 모자이크!</b> 사진 아래 <b>[모자이크]</b>를 누르고 얼굴을 문질러 가려 주세요. 함께한 선생님들은 활짝 웃는 얼굴 그대로 좋아요 😄</div>}/>
  </form>
 </Modal>;
}
