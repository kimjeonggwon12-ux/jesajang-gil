'use client';
import {Fragment, useRef, useState, type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote, Loading, Modal} from '../Ui';
import {useNotices} from '../home/NoticeProvider';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {useQuery} from '../../lib/use-query';
import type {CalendarAd, AdQuestion} from '../../lib/calendar';

type Preview = {total: number; recent: Pick<AdQuestion, 'authorName'|'text'|'answer'|'answererName'>[]};
type BoardAd = CalendarAd & {preview?: Preview};
type AdsResult = {rows: BoardAd[]; previewError?: string};

export default function CalendarAds({manage = false}: {manage?: boolean}) {
  const {access} = useMember();
  return manage && access.isAdmin ? <AdManagement/> : <AdBoard/>;
}

function AdBoard() {
  const ads = useQuery<AdsResult>('getCalendarAds', {questionPreviews: true});
  const notices = useNotices();
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<CalendarAd|null>(null);
  const rows = ads.data?.rows || [];
  return <>
    <div className="pz-sec-title c-ad"><span className="pz-sec-ic">📢</span><span className="pz-sec-txt">광고·공지</span></div>
    <div className="pz-box c-ad pz-board" id="calAds">
      <div className="pz-board-h"><span>📌 광고·공지</span><small>{rows.length ? '공지 '+rows.length+'건' : ''}</small></div>
      <ErrorNote message={ads.error || ads.data?.previewError || ''} retry={ads.reload}/>
      {ads.loading && <div className="pz-empty">불러오는 중...</div>}
      {ads.data && !rows.length && <div className="pz-empty">등록된 공지가 없어요.</div>}
      <div className="pz-board-list">
        {(expanded ? rows : rows.slice(0,3)).map(ad=><button type="button" key={ad.adId} className="pz-board-row" aria-label={ad.title} onClick={()=>setSelected(ad)}>
          <span className="pz-board-top"><span className="pz-board-tag">공지</span><b>{ad.title}{notices.isNew('board',ad.updatedAt) && <span className="pz-new">NEW</span>}</b><time>{ad.updatedAt.slice(5,10).replace('-','.')}</time></span>
          {ad.body && <span className="pz-board-body">{ad.body}</span>}
          {ad.preview && <span className="pz-board-qa">
            {ad.preview.recent.map((q,i)=><Fragment key={i}>
              <span className="pz-qa-q"><i>Q</i><span><b>{q.authorName || '익명'}</b> {q.text}</span></span>
              <span className={'pz-qa-a'+(q.answer ? '' : ' wait')}><i>A</i><span>{q.answer ? <><b>{q.answererName || '관리자'}</b> {q.answer}</> : '답변 대기 중'}</span></span>
            </Fragment>)}
            <span className="pz-qa-more">{ad.preview.total ? '💬 질문 '+ad.preview.total+'개'+(ad.preview.total>2?' 전체 보기':'')+' · 질문하기 ›' : '💬 궁금한 점이 있으면 질문하기 ›'}</span>
          </span>}
        </button>)}
      </div>
      {rows.length>3 && <button type="button" className="pz-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'접기 ︿':'더보기 ('+(rows.length-3)+'개 더) ›'}</button>}
    </div>
    {selected && <AdDetail key={selected.adId} ad={selected} onClose={()=>setSelected(null)} onChanged={ads.reload}/>}
  </>;
}

function AdManagement() {
  const {request} = useMember();
  const ads = useQuery<AdsResult>('getCalendarAds', {all:true});
  const [busy,setBusy] = useState(false);
  const [endDrafts,setEndDrafts] = useState<Record<string,string>>({});
  const pending = useRef(false);
  async function save(action:string, body:Record<string,unknown>) {
    if (pending.current) return false;
    pending.current=true; setBusy(true);
    try {
      const response=await request<{ok?:boolean}>(action,body);
      if(!response?.ok)throw new Error('응답이 없어요.');
      ads.reload();
      return true;
    }
    catch (e) { window.alert((e as Error).message); return false; }
    finally { pending.current=false; setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const values=new FormData(form);
    const title=String(values.get('title')||'').trim();
    if(!title){window.alert('제목을 입력해주세요.');return;}
    const body=String(values.get('body')||'').trim();
    const endDate=String(values.get('endDate')||'');
    if(await save('saveCalendarAd',{ad:{title,body,endDate}}))form.reset();
  }
  function clearEndDraft(adId:string){
    setEndDrafts(previous=>{
      const next={...previous};
      delete next[adId];
      return next;
    });
  }
  async function saveEnd(ad:CalendarAd,endDate:string){
    if(pending.current)return;
    setEndDrafts(previous=>({...previous,[ad.adId]:endDate}));
    if(await save('saveCalendarAd',{ad:{adId:ad.adId,title:ad.title,body:ad.body,sort:ad.sort,endDate}}))clearEndDraft(ad.adId);
  }
  async function erase(adId:string){
    if(pending.current||!window.confirm('이 광고를 삭제할까요?'))return;
    if(await save('deleteCalendarAd',{adId}))clearEndDraft(adId);
  }
  const rows=ads.data?.rows || [];
  return <div className="adq-admin">
    <form className="kko-card" noValidate onSubmit={submit}><fieldset disabled={busy}><strong className="adq-admin-heading">새 광고 등록</strong>
      <label>제목 *<input className="cal-inp" name="title" maxLength={60} required/></label>
      <label>내용<textarea className="cal-inp" name="body" maxLength={600}/></label>
      <label>게시 끝나는 날 <small>(이 날이 지나면 앱에서 자동으로 내려가요. 비우면 제목의 'O월 O일'로 봐요)</small><input className="cal-inp" name="endDate" type="date"/></label>
      <button className="primary" type="submit">등록</button>
    </fieldset></form>
    <section className="kko-card"><strong className="adq-admin-heading">등록된 광고 ({rows.length})</strong>
      <ErrorNote message={ads.error} retry={ads.reload}/>
      {ads.loading && <Loading/>}{ads.data && !rows.length && <p>등록된 광고가 없습니다.</p>}
      {rows.map(ad=><div className="ev-row" key={ad.adId}>
        <div className="grow"><b>{ad.title}</b>{ad.expired && <span className="pill">내려감</span>}
          <div className="muted">{ad.body.slice(0,60)}</div>
          <div style={{display:'flex',alignItems:'end',gap:6}}>
            <label>게시 끝 <input className="cal-inp end-date" type="date" aria-label={ad.title+' 게시 끝'} disabled={busy}
              value={endDrafts[ad.adId]??(ad.endSet?ad.endDate:'')} onChange={e=>void saveEnd(ad,e.target.value)}/>
              {!ad.endSet && ad.endDate && '(제목 날짜 '+ad.endDate.slice(5).replace('-','/')+')'}
            </label>
            {!busy&&endDrafts[ad.adId]!==undefined&&<button type="button" className="secondary" style={{height:30,minHeight:30,padding:'0 8px',fontSize:12}}
              onClick={()=>void saveEnd(ad,endDrafts[ad.adId])}>다시 저장</button>}
          </div>
        </div>
        <button type="button" className="text-button danger" disabled={busy} onClick={()=>void erase(ad.adId)}>삭제</button>
      </div>)}
    </section>

  </div>;
}

type Edit = {id:string; kind:'question'|'answer'; text:string};
function shortDate(date:string) {return (date||'').slice(5,16).replace('-','.');}

function AdDetail({ad,onClose,onChanged}:{ad:CalendarAd;onClose:()=>void;onChanged:()=>void}) {
  const {request,access}=useMember();
  const result=useQuery<{rows:AdQuestion[]}>('getAdQuestions',{adId:ad.adId});
  const [edit,setEdit]=useState<Edit|null>(null);
  const [remove,setRemove]=useState('');
  const [draft,setDraft]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const rows=result.data?.rows||[];
  async function write(action:string,body:Record<string,unknown>) {
    if(pending.current)return;
    pending.current=true;setBusy(true);setError('');
    try {
      await request(action,{...body,adId:ad.adId});
      if(action==='saveAdQuestion' && !body.questionId)setDraft('');
      setEdit(null);setRemove('');result.reload();onChanged();
    } catch(e){setError((e as Error).message);}
    finally {pending.current=false;setBusy(false);}
  }
  function start(q:AdQuestion,kind:Edit['kind']) {
    setEdit({id:q.questionId,kind,text:kind==='answer'?q.answer:q.text});setRemove('');
  }
  const editor = edit && <form className="adq-edit" onSubmit={e=>{
    e.preventDefault();
    const value=edit.text.trim();
    if(edit.kind==='question' && !value){setError('질문 내용을 입력해주세요.');return;}
    void write(edit.kind==='answer'?'answerAdQuestion':'saveAdQuestion',{questionId:edit.id,[edit.kind==='answer'?'answer':'text']:value});
  }}>
    <textarea className="cal-inp" autoFocus aria-label={edit.kind==='question'?'질문 내용':'답변 내용'} disabled={busy} maxLength={edit.kind==='question'?1000:1500}
      placeholder={edit.kind==='question'?'질문 내용':'답변을 입력하세요 (비우고 저장하면 답변 삭제)'} value={edit.text} onChange={e=>setEdit({...edit,text:e.target.value})}/>
    <div className="adq-acts"><button type="button" className="adq-link" disabled={busy} onClick={()=>setEdit(null)}>취소</button><button className="adq-save" disabled={busy}>{edit.kind==='answer'?'답변 저장':'수정 저장'}</button></div>
  </form>;
  return <Modal variant="sheet" title={ad.title} onClose={onClose} busy={busy}><div id="adqSheet">
    <div className="adq-head"><span className="pz-board-tag">공지</span><div className="adq-title">{ad.title}</div></div>
    <div className="adq-date">{ad.updatedAt.slice(0,10)} · 전도부</div>{ad.body && <div className="adq-body">{ad.body}</div>}
    <div className="adq-sec">💬 질문 {result.data?rows.length+'개':''}</div>
    <ErrorNote message={result.error} retry={result.reload}/>{result.loading && <Loading/>}
    {result.data && !rows.length && <div className="adq-wait">아직 질문이 없어요. 궁금한 점을 남겨주세요.</div>}
    {rows.map(q=><div className="adq-item" key={q.questionId}>
      <div className="adq-meta"><b>{q.authorName||'익명'}</b><span>{shortDate(q.createdAt)}{q.updatedAt && ' · 수정됨'}</span></div>
      {edit?.id===q.questionId && edit.kind==='question' ? editor : <div className="adq-text">{q.text}</div>}
      {access.isAdmin && !(edit?.id===q.questionId && edit.kind==='question') && <div className="adq-acts">
        <button type="button" className="adq-link" disabled={busy} onClick={()=>start(q,'answer')}>{q.answer?'답변 수정':'답변하기'}</button>
        <button type="button" className="adq-link" disabled={busy} onClick={()=>start(q,'question')}>질문 수정</button>
        <button type="button" className="adq-link adq-danger" disabled={busy} onClick={()=>{if(remove===q.questionId)void write('deleteAdQuestion',{questionId:q.questionId});else{setRemove(q.questionId);setEdit(null);}}}>{remove===q.questionId?'한 번 더 누르면 삭제':'삭제'}</button>
      </div>}
      {edit?.id===q.questionId && edit.kind==='answer' ? editor : q.answer ? <div className="adq-ans"><div className="adq-meta"><b>↳ 답변 · {q.answererName||'관리자'}</b><span>{shortDate(q.answeredAt)}</span></div><div className="adq-text">{q.answer}</div></div> : <div className="adq-wait">답변을 기다리고 있어요.</div>}
    </div>)}
    <ErrorNote message={error}/>
    <form className="adq-new" onSubmit={e=>{e.preventDefault();const text=draft.trim();if(text)void write('saveAdQuestion',{text});else setError('질문 내용을 입력해주세요.');}}>
      <textarea className="cal-inp" disabled={busy} maxLength={1000} aria-label="새 질문" placeholder="이 공지에 대해 궁금한 점을 남겨주세요" value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button type="submit" className="adq-save" disabled={busy}>질문 등록</button>
    </form>
    {!busy && <MobileMenuSlot className="adq-mobile-menu"/>}
  </div></Modal>;
}
