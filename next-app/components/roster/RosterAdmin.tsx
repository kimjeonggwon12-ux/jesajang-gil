'use client';

import {useCallback,useId,useState,type FormEvent} from 'react';
import {displayId,logDifference,type RosterLog,type RosterPerson} from '../../lib/roster-admin';
import {useQuery} from '../../lib/use-query';
import {AppToast,Loading,Modal} from '../Ui';
import RosterDataTools from './RosterDataTools';
import RosterEditor from './RosterEditor';
import RosterImport from './RosterImport';
import styles from './RosterAdmin.module.css';

function ChangeLog({onClose}:{onClose:()=>void}){
 const result=useQuery<{rows:RosterLog[]}>('getRosterLog');
 const heading=useId();
 return <Modal variant="sheet" sheetTitleId={heading} title="변경 기록" onClose={onClose}>
  <div className={styles.logSheet}>
   <h3 id={heading}>변경 기록</h3>
   <p className="ra-note" role={result.loading?'status':undefined}>{result.loading?'불러오는 중…':'최근 100건'}</p>
   {result.error?<p className={styles.error} role="alert">{result.error}</p>:null}
   {result.data?.rows.map((row,index)=>{
    const targetId=displayId(row.targetId);
    return <article className="ra-log" key={index}>
     <b>{row.kind}</b> · {row.targetName} {targetId?<small>({targetId})</small>:null}
     <div className="ra-diff">{logDifference(row)}</div>
     <small>{row.at} · {row.actor}</small>
    </article>;
   })}
   {result.data&&!result.data.rows.length?<p className="ra-note">아직 변경 기록이 없어요.</p>:null}
  </div>
 </Modal>;
}

export default function RosterAdmin(){
 const [draft,setDraft]=useState(''),[query,setQuery]=useState<string|null>(null),[editing,setEditing]=useState<RosterPerson|null|undefined>();
 const [message,setMessage]=useState(''),[dialog,setDialog]=useState(false);
 const dismissMessage=useCallback(()=>setMessage(''),[]);
 const result=useQuery<{rows:RosterPerson[];hint?:string}>('searchRoster',{query:query??''},query!==null);

 function search(event:FormEvent){
  event.preventDefault();
  const next=draft.trim();
  setMessage('');
  if(next===query)result.reload();
  else setQuery(next);
 }

 return <div className={styles.body}>
  <form className={styles.bar} onSubmit={search}>
   <input aria-label="이름 또는 고유번호" placeholder="이름 또는 고유번호" maxLength={40} autoComplete="off" value={draft} onChange={event=>setDraft(event.target.value)}/>
   <button className="primary" disabled={result.loading}>{result.loading?'찾는 중…':'찾기'}</button>
  </form>
  <div className={styles.bar}>
   <button className="secondary" type="button" onClick={()=>setEditing(null)}>+ 교사 추가</button>
   <button className="secondary" type="button" onClick={()=>setDialog(true)}>변경 기록</button>
  </div>
  <h3 className={styles.heading} id="backup-tools">월별 엑셀 · 백업</h3>
  <div className={styles.bar}><RosterImport onApplied={count=>{
   setMessage(`명단에 반영했어요 — 교사 ${count.toLocaleString()}명`);
   if(query)result.reload();
  }}/><RosterDataTools/></div>
  <p className={styles.note}>행정에서 받은 “교사관리” 엑셀을 올리면, 반영하기 전에 무엇이 바뀌는지 먼저 보여 줍니다.</p>
  {(!query||result.data?.hint)&&!message&&!result.error?<p className={styles.note}>교사를 찾아 이름·부서·지역·직책을 고치거나, 관리자로 지정할 수 있어요.<br/>등급은 [교사] 탭에서 바꿉니다. 여기서 바꾼 내용은 모두 [변경 기록]에 남습니다.</p>:null}
  <AppToast message={message} onDismiss={dismissMessage}/>
  {result.error?<p className={styles.error} role="alert">{result.error}</p>:null}{result.loading?<Loading/>:null}
  {result.data?.hint?<p className={styles.note}>{result.data.hint}</p>:null}
  <div className="roster-results">{result.data?.rows.map(person=><button className="roster-result" key={person.memberId} onClick={()=>setEditing(person)}>
   <span className={styles.resultPerson}>
    <strong>{person.name}</strong>
    <span>{[person.dept,person.region,person.affiliation,displayId(person.memberId)].filter(Boolean).join(' · ')}</span>
   </span>
   {person.admin?<small className={styles.adminTag}>관리자 · {person.admin.position}</small>:null}
   <small className={person.inRoster?styles.tierTag:styles.outTag}>{person.inRoster?person.tier||'활동교사':'교사명단에 없음'}</small>
  </button>)}</div>
  {result.data&&!result.data.hint&&!result.data.rows.length?<p className={styles.note}>찾는 사람이 없어요. 이름이나 고유번호를 다시 확인해 주세요.</p>:null}
  {dialog?<ChangeLog onClose={()=>setDialog(false)}/>:null}
  {editing!==undefined?<RosterEditor key={editing?.memberId||'new'} person={editing} onClose={()=>setEditing(undefined)} onSaved={(notice,name)=>{
   setEditing(undefined);
   setMessage(notice);
   if(query)result.reload();
   else{setDraft(name);setQuery(name);}
  }}/>:null}
 </div>;
}
