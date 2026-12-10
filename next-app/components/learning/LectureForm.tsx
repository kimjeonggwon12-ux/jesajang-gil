'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {Modal,ErrorNote} from '../Ui';
import {LC_PARTS,vdNorm} from '../../lib/learning-content.mjs';
import type {Lecture,Video} from '../../lib/learning';
import {useLearningTask} from './useLearningTask';

export default function LectureForm({lecture,videos,onClose,onSaved}:{lecture:Lecture|null;videos:Video[];onClose:()=>void;onSaved:(id:string)=>void}) {
  const {request}=useMember(),task=useLearningTask(),[query,setQuery]=useState('');
  const [form,setForm]=useState({lectureId:lecture?.lectureId||'',title:lecture?.title||'',part:lecture?.part||'',
    instructor:lecture?.instructor||'',description:lecture?.description||'',featured:lecture?.featured||false,
    hidden:lecture?.hidden||false,lessons:lecture?.lessons.map(x=>x.id)||[]});
  const picks=videos.filter(v=>!form.lessons.includes(v.id)&&(!query.trim()||vdNorm(v.title).includes(vdNorm(query)))).slice(0,30);
  function move(index:number,offset:number) {
    const lessons=[...form.lessons];
    [lessons[index],lessons[index+offset]]=[lessons[index+offset],lessons[index]];
    setForm({...form,lessons});
  }
  function submit(event:FormEvent) {
    event.preventDefault();
    if(!form.title.trim()){task.setError('강좌 이름을 적어 주세요.');return;}
    if(!form.lessons.length){task.setError('강의 영상을 하나 이상 넣어 주세요.');return;}
    void task.run(async()=>{
      const result=await request<{lectureId:string}>('saveLecture',{lecture:form});
      if(task.alive.current)onSaved(result.lectureId);
    });
  }
  const title=lecture?'강좌 고치기':'강좌 만들기';
  return <Modal title={title} variant="sheet" onClose={onClose} busy={task.busy}>
    <form className="lecture-editor" onSubmit={submit}><fieldset disabled={task.busy}>
      <h3 className="att-title">{title}</h3>
      <label className="cal-lbl" htmlFor="lcFTitle">강좌 이름 *</label>
      <input className="cal-inp" id="lcFTitle" maxLength={80} aria-required="true" placeholder="예: 상담 기초 5강" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
      <div className="lc-f-fields"><div><label className="cal-lbl" htmlFor="lcFPart">분류</label>
        <select className="cal-inp" id="lcFPart" value={form.part} onChange={e=>setForm({...form,part:e.target.value})}><option value="">선택 안 함</option>{LC_PARTS.map(p=><option key={p}>{p}</option>)}</select></div>
        <div><label className="cal-lbl" htmlFor="lcFInst">강사</label>
          <input className="cal-inp" id="lcFInst" maxLength={40} placeholder="예: 김OO 교관" value={form.instructor} onChange={e=>setForm({...form,instructor:e.target.value})}/></div></div>
      <label className="cal-lbl" htmlFor="lcFDesc">소개</label>
      <textarea className="cal-inp" id="lcFDesc" maxLength={1000} placeholder="이 강좌에서 배우는 것" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/>
      <label className="cal-hl-opt"><input type="checkbox" id="lcFBest" checked={form.featured} onChange={e=>setForm({...form,featured:e.target.checked})}/>🏅 우수 강의 <small>목록 맨 앞에 표시</small></label>
      <label className="cal-hl-opt lc-hidden-opt"><input type="checkbox" id="lcFHide" checked={form.hidden} onChange={e=>setForm({...form,hidden:e.target.checked})}/>숨기기 <small>교육부·전도부만 보임(준비 중일 때)</small></label>
      <div className="cal-lbl">강의 순서 ({form.lessons.length}강)</div>
      <div className="lc-f-list">{form.lessons.length?form.lessons.map((id,i)=><div key={id} className="lc-f-row">
        <b>{i+1}강</b><span>{videos.find(v=>v.id===id)?.title||lecture?.lessons.find(v=>v.id===id)?.title||'(지워진 영상)'}</span>
        <button type="button" aria-label={`${i+1}강 위로`} disabled={i===0} onClick={()=>move(i,-1)}>↑</button>
        <button type="button" aria-label={`${i+1}강 아래로`} disabled={i===form.lessons.length-1} onClick={()=>move(i,1)}>↓</button>
        <button type="button" aria-label={`${i+1}강 빼기`} onClick={()=>setForm({...form,lessons:form.lessons.filter(x=>x!==id)})}>✕</button>
      </div>):<div className="cal-hint">아래에서 영상을 눌러 강의를 넣어 주세요.</div>}</div>
      <label className="cal-lbl" htmlFor="lcFQ">영상 넣기 <small>— 영상 탭에 등록된 영상에서 골라요</small></label>
      <input className="cal-inp" id="lcFQ" placeholder="영상 제목으로 찾기" value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="lc-f-picks">{picks.length?picks.map(v=><button type="button" key={v.id} disabled={form.lessons.length>=50} onClick={()=>setForm({...form,lessons:[...form.lessons,v.id]})}>
        <img alt="" loading="lazy" src={appPath(`https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/hqdefault.jpg`)}/>
        <span>{v.title}<small>{v.part.split(',').filter(Boolean).join('·')}</small></span><b>＋</b>
      </button>):<div className="cal-hint">맞는 영상이 없어요. 새 영상은 영상 탭에서 먼저 등록해 주세요.</div>}</div>
      <ErrorNote message={task.error}/><div className="lc-f-actions"><button type="button" className="kko-btn-outline" onClick={onClose}>취소</button>
        <button type="submit" className="kko-btn-main" id="lcFSave">{task.busy?'저장 중…':lecture?'저장':'강좌 만들기'}</button></div>
    </fieldset></form>
    {!task.busy&&<MobileMenuSlot className="lecture-editor-menu"/>}
  </Modal>;
}
