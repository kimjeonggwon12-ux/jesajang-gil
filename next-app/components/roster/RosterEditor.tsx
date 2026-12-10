'use client';
import {useCallback,useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {ROSTER_DEPTS,ROSTER_REGIONS,FIELD_LABELS,type RosterPerson,type AdminRecord,type RosterReview} from '../../lib/roster-admin';
import {useMember} from '../MemberArea';
import {AppToast,Modal} from '../Ui';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';

const EMPTY:RosterPerson={memberId:'',name:'',dept:'',region:'',affiliation:'',position:'',note:'',tier:'활동교사',inRoster:false,admin:null};
export default function RosterEditor({person,onClose,onSaved}:{person:RosterPerson|null;onClose:()=>void;onSaved:(message:string,query:string)=>void}) {
 const {request,refreshAccess}=useMember(),initial=person||EMPTY,isNew=!person;
 const headingId=useId(),title=isNew?'교사 추가':initial.name;
 const assignments=initial.admins||[],newAdmin={name:initial.name,dept:initial.dept,region:initial.region,position:'',phone:''};
 const [fields,setFields]=useState(initial),[assignmentId,setAssignmentId]=useState<number|'new'>(assignments[0]?.assignmentId||'new'),[admin,setAdmin]=useState<AdminRecord>(assignments[0]||newAdmin);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const dismissError=useCallback(()=>setError(''),[]);
 const pending=useRef(false);
 const [removeReady,setRemoveReady]=useState(false),[removeAdminReady,setRemoveAdminReady]=useState(false);
 useEffect(()=>{if(!removeReady)return;const timer=setTimeout(()=>setRemoveReady(false),4000);return()=>clearTimeout(timer);},[removeReady]);
 useEffect(()=>{if(!removeAdminReady)return;const timer=setTimeout(()=>setRemoveAdminReady(false),4000);return()=>clearTimeout(timer);},[removeAdminReady]);
 const change=(field:keyof RosterPerson,value:string)=>setFields(current=>({...current,[field]:value}));
 async function perform(action:string,body:Record<string,unknown>,message:string){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{
   const result=await request<{unchanged?:boolean}>(action,body);
   // 자기 보직을 수정한 경우 메뉴도 다시 확인한다. 저장 성공을 재조회 실패로 오인해 중복 실행하지 않는다.
   await refreshAccess().catch(()=>{});
   onSaved(result.unchanged?'바뀐 내용이 없어요.':message,fields.name);
  }catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);}
 }
 async function preview(mode:'create'|'update'|'remove'){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  const member={memberId:fields.memberId,name:fields.name,dept:fields.dept,region:fields.region,affiliation:fields.affiliation,position:fields.position,note:fields.note,isNew};
  const body={...(mode==='remove'?{targetId:initial.memberId}:{member}),expectedRevision:initial.rosterRevision};
  try{const result=await request<RosterReview>('previewRosterChange',{...body,mode});
   const changes=Object.entries(FIELD_LABELS).filter(([key])=>key!=='phone'&&(!result.before||result.before[key]!==result.after?.[key])).map(([key,label])=>label+': '+(result.before?(result.before[key]||'(빈칸)')+' → ':'')+(result.after?.[key]||'(빈칸)')).join('\n');
   if(!window.confirm(mode==='remove'?`${result.name}님을 교사 명단에서 뺍니다. 활동·출석, 별도 관리자 보직과 PIN은 남습니다.`:`${result.name} · 명단 변경\n${changes}`))return;
   const saved=await request<{unchanged?:boolean}>(mode==='remove'?'removeRosterMember':'saveRosterMember',{...body,review:result.review,confirmed:true});
   await refreshAccess().catch(()=>{});
   onSaved(saved.unchanged?'바뀐 내용이 없어요.':mode==='remove'?'명단에서 뺐어요.':mode==='create'?'명단에 추가했어요.':'저장했어요.',fields.name);
  }catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);}
 }
 function save(event:FormEvent){event.preventDefault();void preview(isNew?'create':'update');}
 function changeAdmin(on:boolean){
  if(!on&&!removeAdminReady){setRemoveAdminReady(true);return;}
  setRemoveAdminReady(false);
  const body={targetId:initial.memberId,assignmentId,expectedAdmins:assignments,confirmed:true,on,admin};
  void perform('setAdminMember',body,on?'관리자 정보를 저장했어요.':'관리자에서 해제했어요.');
 }
 function chooseAssignment(value:string){
  const id=value==='new'?'new':Number(value);
  setAssignmentId(id);
  setAdmin(assignments.find(a=>a.assignmentId===id)||newAdmin);
  setRemoveAdminReady(false);
  setError('');
 }
 return <Modal variant="sheet" title={title} sheetTitleId={headingId} onClose={onClose} busy={busy}>
  <div className="classic-roster-editor"><h3 id={headingId}>{title}</h3>
  <datalist id="roster-depts">{ROSTER_DEPTS.map(value=><option key={value} value={value}/>)}</datalist>
  <datalist id="roster-regions">{ROSTER_REGIONS.map(value=><option key={value} value={value}/>)}</datalist>
  {isNew||initial.inRoster?<form onSubmit={save}><fieldset disabled={busy}>
   {isNew?<><label htmlFor="roster-id">고유번호</label><input id="roster-id" autoComplete="off" placeholder="예: 00230901-00011" maxLength={40} required value={fields.memberId} onChange={e=>change('memberId',e.target.value)}/></>:null}
   <div className="filter-grid">{(['name','dept','region','affiliation','position','note'] as const).map((key,index)=><div key={key}><label htmlFor={'roster-'+key}>{['이름','부서','지역','소속(구역)','직책','소속 비고'][index]}</label><input id={'roster-'+key} list={key==='dept'?'roster-depts':key==='region'?'roster-regions':undefined} required={key==='name'||key==='dept'} maxLength={{name:30,dept:20,region:20,affiliation:40,position:30,note:60}[key]} value={fields[key]} onChange={e=>change(key,e.target.value)}/></div>)}</div>
   {isNew?<p className="help">새로 넣은 교사의 등급은 '활동교사'로 시작합니다.</p>:null}
   <div className="toolbar"><button className="primary" type="submit">{busy?'저장 중…':isNew?'추가':'저장'}</button>{!isNew?<button className="secondary danger" type="button" onClick={()=>{if(!removeReady){setRemoveReady(true);return;}setRemoveReady(false);void preview('remove');}}>{removeReady?'한 번 더 누르면 뺍니다':'명단에서 빼기'}</button>:null}</div>
  </fieldset></form>:<p className="help">교사명단에는 없고 관리자 명단에만 있는 사람입니다.</p>}
  {!isNew?<section className="classic-roster-admin-editor">
   <h3>관리자 {assignments.length?<span className="ra-tag adm">지정됨</span>:null}</h3>
   <p className="muted">담당 부서·지역과 직책에 따라 업무 권한을 확인합니다. 교육 과정 운영은 과정별 위임도 필요합니다.</p>
   <fieldset disabled={busy}>
    {assignments.length?<label htmlFor="admin-assignment">변경할 보직<select id="admin-assignment" value={assignmentId} onChange={e=>chooseAssignment(e.target.value)}>
     {assignments.map(a=><option key={a.assignmentId} value={a.assignmentId}>{a.dept} · {a.region||'지역 미지정'} · {a.position}</option>)}<option value="new">새 보직 추가</option>
    </select></label>:null}
    <div className="filter-grid">{(['name','dept','position','region','phone'] as const).map((key,index)=><div key={key}>
     <label htmlFor={'admin-'+key}>{['관리자 이름','담당 부서','관리자 직책','담당 지역','연락처'][index]}</label>
     <input id={'admin-'+key} list={key==='dept'?'roster-depts':key==='region'?'roster-regions':undefined} type={key==='phone'?'tel':'text'}
      placeholder={key==='position'?'예: 부녀회복음방교관':undefined} maxLength={key==='position'||key==='name'?30:20}
      value={admin[key]} onChange={e=>setAdmin(current=>({...current,[key]:e.target.value}))}/>
    </div>)}</div>
    <div className="toolbar">
     <button className="secondary" onClick={()=>changeAdmin(true)}>{assignmentId==='new'?'관리자로 지정':'관리자 정보 저장'}</button>
     {assignmentId!=='new'?<button className="secondary danger" onClick={()=>changeAdmin(false)}>{removeAdminReady?'한 번 더 누르면 해제합니다':'관리자 해제'}</button>:null}
    </div>
   </fieldset>
  </section>:null}
  </div>
  <AppToast error message={error} onDismiss={dismissError}/>
  <MobileMenuSlot className="roster-editor-menu"/>
 </Modal>;
}
