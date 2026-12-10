'use client';
import {useCallback,useRef,useState} from 'react';
import {useConnectionView,useMember} from '../MemberArea';
import {useNoticeOpened} from '../home/NoticeProvider';
import {useQuery} from '../../lib/use-query';
import {AppToast,ErrorNote,Loading,Modal} from '../Ui';
import {CONNECT_DEPTS,CONNECT_ROLES,connectItemsForRoles,filterHelps,type HelpPost} from '../../lib/connect';

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format();
const deptOptions=CONNECT_DEPTS.map(([code])=>code);

function isOpen(post:HelpPost){return post.status==='진행'&&!post.expired;}
function deadlineLabel(post:HelpPost){
 if(!isOpen(post))return '마감';
 if(!post.endDate)return '';
 const days=(Date.parse(post.endDate)-Date.parse(today()))/86400000;
 return days>0?'D-'+days:'D-day';
}
function SelectOptions({empty,options}:{empty:string;options:string[]}){
 return <><option value="">{empty}</option>{options.map(option=><option key={option}>{option}</option>)}</>;
}

function HelpEditor({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}){
 const {request}=useMember();
 const [role,setRole]=useState('');
 const [startDate,setStart]=useState(today);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const dismissError=useCallback(()=>setError(''),[]);
 const pending=useRef(false);

 return <Modal title="도와주세요 글 등록" variant="sheet" busy={busy} onClose={onClose}>
  <h3 className="classic-help-editor-title">도와주세요 글 등록</h3>
  <p className="cn-sec-sub">어떤 대상자에게 어떤 사람이 필요한지 적어주세요. 조건에 맞는 교사가 찾아옵니다.</p>
  <form noValidate onSubmit={async e=>{
   e.preventDefault();
   if(pending.current)return;
   const {role,item,...data}=Object.fromEntries(new FormData(e.currentTarget));
   const missing=[
    [role,'필요한 역할을 선택해주세요.'],
    [item,'필요한 항목을 선택해주세요.'],
    [data.dept,'부서를 선택해주세요.'],
    [data.startDate&&data.endDate,'날짜를 선택해주세요.'],
    [String(data.oneLiner||'').trim(),'한 줄 요약을 입력해주세요.'],
    [String(data.target||'').trim(),'어떤 대상자인지 적어주세요.'],
    [String(data.need||'').trim(),'어떤 분이 필요한지 적어주세요.'],
   ].find(([value])=>!value);
   if(missing){setError(String(missing[1]));return;}
   pending.current=true;
   setBusy(true);
   setError('');
   try{
    await request('saveHelpPost',{data:{...data,type:role+' · '+item}});
    onSaved();
   }catch(e){setError((e as Error).message);}
   finally{pending.current=false;setBusy(false);}
  }}>
   <fieldset disabled={busy} className="connect-form classic-help-form">
    <label className="cn-lbl">어떤 역할이 필요한가요? <span className="cn-req">*</span>
     <select name="role" className="kko-input" required value={role} onChange={e=>setRole(e.target.value)}>
      <SelectOptions empty="4역할 중 선택" options={CONNECT_ROLES}/>
     </select>
    </label>
    <label className="cn-lbl">어떤 항목인가요? <span className="cn-req">*</span>
     <select key={role} name="item" className="kko-input" required>
      <SelectOptions empty="항목 중 선택" options={connectItemsForRoles(role?[role]:[])}/>
     </select>
    </label>
    <label className="cn-lbl">부서 <span className="cn-req">*</span>
     <select name="dept" className="kko-input" required><SelectOptions empty="부서 선택" options={deptOptions}/></select>
    </label>
    <label className="cn-lbl">언제부터 <span className="cn-req">*</span>
     <input name="startDate" className="kko-input" type="date" required value={startDate} onChange={e=>setStart(e.target.value)}/>
    </label>
    <label className="cn-lbl">마감일 <span className="cn-req">*</span>
     <input name="endDate" className="kko-input" type="date" required min={startDate}/>
    </label>
    <label className="cn-lbl">한 줄 요약 <span className="cn-req">*</span>
     <input name="oneLiner" className="kko-input" required maxLength={80} placeholder="예: 목요일 저녁 복음방 섬김이 한 분 구합니다"/>
    </label>
    <p className="cn-hint">목록에 이 문장이 제목처럼 보여요.</p>
    <label className="cn-lbl">어떤 대상자인가요? <span className="cn-req">*</span>
     <textarea name="target" className="kko-input" required maxLength={1000} placeholder="예) 30대 직장인 자매, 지난달 섭외해서 만남2까지 왔어요. 주중 저녁만 가능하고 교회 이야기에 거부감은 없습니다."/>
    </label>
    <p className="cn-hint">성별·연령대·현재 단계·성향·가능한 시간처럼 아는 만큼 적어주세요.</p>
    <label className="cn-lbl">어떤 분이 필요한가요? <span className="cn-req">*</span>
     <textarea name="need" className="kko-input" required maxLength={1000} placeholder="예) 같은 또래 자매 섬김이면 좋겠어요. 3주간 목요일 19시에 동행해 주실 분을 찾습니다."/>
    </label>
    <p className="cn-hint">원하는 조건과 해주셨으면 하는 일을 적어주세요.</p>
    <label className="cn-lbl">그 밖에 하고 싶은 말 <small>(선택)</small>
     <textarea name="desc" className="kko-input" maxLength={1000}/>
    </label>
    <AppToast message={error} error onDismiss={dismissError}/>
    <div className="classic-help-actions">
     <button className="kko-btn-outline" type="button" onClick={onClose}>취소</button>
     <button className="kko-btn-main" type="submit">{busy?'등록하는 중…':'등록하기'}</button>
    </div>
   </fieldset>
  </form>
 </Modal>;
}

export default function HelpBoard({onChat,active=true}:{onChat:(id:string,name:string,text?:string)=>void;active?:boolean}){
 const {request,access}=useMember();
 const {view:{helpKeyword:keyword,helpFilters},setView}=useConnectionView();
 const {expanded:filters,dept,role,item,region}=helpFilters;
 const updateFilters=(next:Partial<typeof helpFilters>)=>setView(view=>({...view,helpFilters:{...view.helpFilters,...next}}));
 const list=useQuery<{rows:HelpPost[]}>('getHelpPosts',{dept,includeClosed:access.permissions.canManageBackup??!!access.permissions.canViewBackupStatus});
 const [editing,setEditing]=useState(false);
 const [selected,setSelected]=useState<HelpPost|null>(null);
 const [notice,setNotice]=useState('');
 const dismissNotice=useCallback(()=>setNotice(''),[]);
 const [confirm,setConfirm]=useState<'delete'|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const dismissError=useCallback(()=>setError(''),[]);
 const pending=useRef(false);

 useNoticeOpened('helps',active&&!!list.data&&!list.error);
 const rows=filterHelps(list.data?.rows||[],{role,item,region,keyword});
 const regions=[...new Set((list.data?.rows||[]).map(post=>post.region).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));
 const filterCount=[role,item,region,dept].filter(Boolean).length;

 async function change(kind:'close'|'delete'){
  if(!selected||pending.current)return;
  pending.current=true;
  setBusy(true);
  setError('');
  try{
   await request(kind==='delete'?'deleteHelpPost':'closeHelpPost',{helpId:selected.helpId});
   setSelected(null);
   setConfirm(null);
   setNotice(kind==='delete'?'글을 삭제했어요.':'마감했어요.');
   list.reload();
  }catch(e){
   setConfirm(null);
   setError((e as Error).message);
  }
  finally{pending.current=false;setBusy(false);}
 }

 function contact(post:HelpPost){
  void request('recordMatch',{kind:'도와주세요',refId:post.helpId,toId:post.memberId,toName:post.name}).catch(()=>{});
  setSelected(null);
  onChat(post.memberId,post.name,`[도와주세요] "${post.oneLiner}" (${post.type}) 글을 보고 연락드려요. 도와드리고 싶습니다!`);
 }

 return <section className="classic-help-board">
  <div className="cn-banner warm">
   <div className="cn-banner-eye">도와주세요</div>
   <div className="cn-banner-t">도움을 기다리는 교사들 <span>- 연결을 기다립니다.</span></div>
   <div className="cn-banner-s">도움이 필요한 전도 활동을 올리고, 도와줄 교사를 만나보세요.</div>
   <span className="cn-banner-art" aria-hidden="true">🙋</span>
  </div>
  <div className="cn-lbl">도와주세요 글 검색</div>
  <div className="cn-fbar">
   <input className="kko-input" type="search" aria-label="도움 글 검색" placeholder="이름·소개·대상자·요구 내역 검색" value={keyword}
    onChange={e=>{const helpKeyword=e.target.value;setView(view=>({...view,helpKeyword}));}}/>
   <button className={'cn-ftg'+(filters?' on':'')+(filterCount?' has':'')} aria-expanded={filters} onClick={()=>updateFilters({expanded:!filters})}>
    필터{filterCount>0&&<em>{filterCount}</em>} {filters?'▴':'▾'}
   </button>
  </div>
  {filters&&<div className="cn-fbox classic-help-filters">
   <select className="kko-input" aria-label="역할" value={role} onChange={e=>{
    const value=e.target.value;
    updateFilters({role:value,item:connectItemsForRoles(value?[value]:[]).includes(item)?item:''});
   }}><SelectOptions empty="4역할 전체" options={CONNECT_ROLES}/></select>
   <select className="kko-input" aria-label="항목" value={item} onChange={e=>updateFilters({item:e.target.value})}>
    <SelectOptions empty="항목 전체" options={connectItemsForRoles(role?[role]:[])}/>
   </select>
   <select className="kko-input" aria-label="작성자 지역" value={region} onChange={e=>updateFilters({region:e.target.value})}>
    <SelectOptions empty="지역 전체" options={regions}/>
   </select>
   <select className="kko-input" aria-label="대상 부서" value={dept} onChange={e=>updateFilters({dept:e.target.value})}>
    <SelectOptions empty="부서 전체" options={deptOptions}/>
   </select>
  </div>}
  <button className="cn-fab" onClick={()=>setEditing(true)}>+ 도와주세요 글 등록</button>
  <ErrorNote message={list.error} retry={list.reload}/>
  {list.loading?<Loading/>:list.data&&<>
   <div className="cn-hint classic-help-count">{rows.length}건</div>
   <div className="classic-help-cards">{rows.map(post=>(
    <button className="kko-card kko-card-in classic-help-card" data-closed={!isOpen(post)} key={post.helpId} onClick={()=>{
     setSelected(post);
     setError('');
     setConfirm(null);
    }}>
     <span className="classic-help-badges">
      <span className="cn-pill cn-pill-tag">{post.type}</span>
      <span className="cn-pill cn-pill-tool">{post.dept}</span>
      <span className={'cn-badge'+(isOpen(post)?' cn-badge-hot':'')}>{deadlineLabel(post)}</span>
     </span>
     <strong>{post.oneLiner}</strong>
     <span className="cn-hint">{post.startDate} ~ {post.endDate} · {post.name}{post.isMine?' (내 글)':''}</span>
    </button>
   ))}</div>
   {!rows.length&&<div className="kko-card classic-empty-card">등록된 글이 없어요.</div>}
  </>}
  <AppToast message={notice} onDismiss={dismissNotice}/>
  {editing&&<HelpEditor onClose={()=>setEditing(false)} onSaved={()=>{setEditing(false);setNotice('요청서를 올렸어요!');list.reload();}}/>}
  {selected&&<Modal title={selected.oneLiner} variant="sheet" onClose={()=>setSelected(null)} busy={busy}>
   <div className="classic-help-badges">
    <span className="cn-pill cn-pill-tag">{selected.type}</span>
    <span className="cn-pill cn-pill-tool">{selected.dept}</span>
    <span className="cn-badge cn-badge-hot">{deadlineLabel(selected)}</span>
   </div>
   <h3 className="classic-help-title">{selected.oneLiner}</h3>
   {[
    ['기간',selected.startDate+' ~ '+selected.endDate],
    ['어떤 대상자인가요',selected.target],
    ['어떤 도움이 필요한가요',selected.need],
    ['상세 설명',selected.desc],
    ['등록자',[selected.name,selected.region].filter(Boolean).join(' · ')],
   ].filter(([,value])=>value).map(([label,value])=>(
    <section className="classic-help-detail" key={label}><h4 className="cn-hint">{label}</h4><p className="pre-wrap">{value}</p></section>
   ))}
   <AppToast message={error} error onDismiss={dismissError}/>
   <div className="classic-help-actions">
    {isOpen(selected)?
     selected.isMine?<button className="kko-btn-main" disabled={busy} onClick={()=>{if(window.confirm('이 글을 마감할까요?'))void change('close');}}>마감하기</button>:
     <button className="kko-btn-main" onClick={()=>contact(selected)}>💬 채팅으로 신청</button>:
     <p className="cn-hint">마감된 글입니다.</p>}
   </div>
   {selected.canDelete&&<button className="classic-help-delete" data-armed={confirm==='delete'} disabled={busy} onClick={()=>confirm==='delete'?void change('delete'):setConfirm('delete')}>
    {confirm==='delete'?(busy?'삭제하는 중...':'한 번 더 누르면 영구 삭제돼요'):<>🗑 이 글 삭제{selected.isMine?'':' (관리자)'}</>}
   </button>}
   <div className="classic-connect-sheet-footer"><button className="text-button" disabled={busy} onClick={()=>setSelected(null)}>닫기</button></div>
  </Modal>}
 </section>;
}
