'use client';

import {useCallback,useEffect,useId,useRef,useState,type ReactNode} from 'react';
import type {WorkBook} from 'xlsx';
import {defaultKeepIds,toggleId,type ImportChoice,type ImportList,type ImportPerson,type ImportPreview,type ImportRow,type ParsedRoster} from '../../lib/roster-import';
import {monthTabs,parse} from '../../lib/roster-excel.mjs';
import {useMember} from '../MemberArea';
import {AppToast,Modal} from '../Ui';
import styles from './RosterImport.module.css';

type WorkbookTools=typeof import('xlsx');
type Preview={data:ImportPreview;choice:ImportChoice};
const reviewConflict='미리보기 뒤에 명단이나 선택 내용이 바뀌었어요. 다시 미리보기를 확인해 주세요.';

function People({list,render}:{list:ImportList;render:(person:ImportPerson)=>ReactNode}){
 if(!list.count)return null;
 return <div className={`${styles.list} ${styles.people}`}>
  {list.rows.map(person=><div className={`ra-sub ${styles.person}`} key={person.memberId}>{render(person)}</div>)}
  {list.count>list.rows.length?<div className="ra-sub">… 외 {list.count-list.rows.length}명</div>:null}
 </div>;
}

function RosterDiff({data,choice,canChangeTier,disabled,onChange}:{data:ImportPreview;choice:ImportChoice;canChangeTier:boolean;disabled:boolean;onChange:(choice:ImportChoice)=>void}){
 const kept=new Set(choice.keepIds),renamed=new Set(choice.renameIds);
 const leaving=[...data.removed.rows,...data.kept.rows];
 return <>
  <div className={`ra-h ${styles.summaryHeading}`}>반영하면</div>
  <p className={`ra-note ${styles.summary}`}>교사 <b>{data.before.toLocaleString()}</b>명 → <b>{data.after.toLocaleString()}</b>명
   {' · 새로 들어옴 '}<b>{data.added.count}</b> · 빠짐 <b>{data.removed.count}</b> · 부서·지역 바뀜 <b>{data.moved.count}</b></p>

  {leaving.length>0?<>
   <div className="ra-h">엑셀에 없는 사람 {leaving.length}명</div>
   <p className={`ra-note ${styles.choiceNote}`}>표시한 사람은 명단에 남기고, 나머지는 뺍니다(활동·출석 기록은 그대로 남습니다).</p>
   <div className={styles.list}>
    {leaving.map(person=><label className={styles.choice} key={person.memberId}>
     <input type="checkbox" checked={kept.has(person.memberId)} disabled={disabled} onChange={event=>onChange({...choice,keepIds:toggleId(choice.keepIds,person.memberId,event.target.checked)})}/>
     <span><b>{person.name}</b> {[person.dept,person.region,person.position||person.adminPosition].filter(Boolean).join(' · ')} — 남기기</span>
    </label>)}
   </div>
  </>:null}

  {data.renamed.count>0?<>
   <div className="ra-h">이름이 다른 사람 {data.renamed.count}명</div>
   <p className={`ra-note ${styles.choiceNote}`}>앱에서 쓰는 이름을 그대로 둡니다. 엑셀 이름으로 바꿀 사람만 표시하세요.</p>
   <div className={`${styles.list} ${styles.rename}`}>
    {data.renamed.rows.map(person=><label className={styles.choice} key={person.memberId}>
     <input type="checkbox" checked={renamed.has(person.memberId)} disabled={disabled} onChange={event=>onChange({...choice,renameIds:toggleId(choice.renameIds,person.memberId,event.target.checked)})}/>
     <span><b>{person.name}</b> → 엑셀 이름 <b>{person.excelName}</b> 으로 바꾸기</span>
    </label>)}
   </div>
  </>:null}

  <div className="ra-h">등급이 달라지는 사람 {data.tierChanges.count}명</div>
  <label className={`${styles.choice} ${styles.tiers}`}>
   <input type="checkbox" checked={choice.applyTiers} disabled={disabled||!canChangeTier} onChange={event=>onChange({...choice,applyTiers:event.target.checked})}/>
   <span>등급도 엑셀 기준으로 바꾸기 <span className="ra-sub">(올해 센터등록 2명↑ 우수 · 1명 정교사 · 휴면 탭은 휴교사)</span></span>
  </label>
  <People list={data.tierChanges} render={person=><><b>{person.name}</b> {person.dept} {person.region} · {person.from} → {person.to}</>}/>

  {data.added.count>0?<div className="ra-h">새로 들어오는 사람 {data.added.count}명</div>:null}
  <People list={data.added} render={person=><><b>{person.name}</b> {person.dept} {person.region} · {person.tier}</>}/>
  {data.moved.count>0?<div className="ra-h">부서·지역이 바뀌는 사람 {data.moved.count}명</div>:null}
  <People list={data.moved} render={person=><><b>{person.name}</b> {person.from} → {person.to}</>}/>

  <p className="ra-note">직책은 앱의 값을 그대로 둡니다. 반영하기 직전의 명단은 통째로 보관돼, 잘못 반영했을 때 되돌릴 수 있습니다.</p>
 </>;
}

export default function RosterImport({onApplied}:{onApplied:(count:number)=>void}){
 const {access,request}=useMember();
 const {canChangeTier}=access.permissions;
 const input=useRef<HTMLInputElement>(null),workbook=useRef<{book:WorkBook;tools:WorkbookTools}|null>(null),pending=useRef(false);
 const titleId=useId();
 const [fileName,setFileName]=useState(''),[tabs,setTabs]=useState<string[]>([]),[tab,setTab]=useState('');
 const [parsed,setParsed]=useState<ParsedRoster|null>(null),[preview,setPreview]=useState<Preview|null>(null);
 const [choice,setChoice]=useState<ImportChoice>({applyTiers:canChangeTier,keepIds:[],renameIds:[]});
 const [open,setOpen]=useState(false),[phase,setPhase]=useState<'file'|'preview'|'apply'|null>(null);
 const [error,setError]=useState(''),[conflict,setConflict]=useState(''),[armed,setArmed]=useState(false);
 const [toast,setToast]=useState<{message:string}|null>(null);
 const dismissToast=useCallback(()=>setToast(current=>current===toast?null:current),[toast]);

 useEffect(()=>{
  if(!armed)return;
  const timer=window.setTimeout(()=>setArmed(false),4000);
  return ()=>window.clearTimeout(timer);
 },[armed]);

 function begin(nextPhase:'file'|'preview'|'apply'){
  if(pending.current)return false;
  pending.current=true;
  setPhase(nextPhase);
  return true;
 }

 function finish(){pending.current=false;setPhase(null);}

 function clearReview(){setPreview(null);setError('');setToast(null);setConflict('');setArmed(false);}

 function requestPreview(rows:ImportRow[],options:ImportChoice){
  return request<ImportPreview>('previewRosterImport',{rows,...options,detailsAll:true});
 }

 async function loadTab(value:string){
  if(!workbook.current)return;
  const {book,tools}=workbook.current;
  clearReview();
  setTab(value);
  const sheet=parse((name:string)=>book.Sheets[name]?tools.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:true}):null,value) as ParsedRoster;
  setParsed(sheet);
  if(!sheet.rows.length){setError(sheet.problems.join(' '));return;}
  setPhase('preview');
  const defaults={applyTiers:canChangeTier,keepIds:[],renameIds:[]};
  let data=await requestPreview(sheet.rows,defaults);
  const keepIds=defaultKeepIds(data),options={...defaults,keepIds};
  if(keepIds.length)data=await requestPreview(sheet.rows,options);
  setChoice(options);
  setPreview({data,choice:options});
 }

 async function readFile(file?:File){
  if(!file||!begin('file'))return;
  clearReview();
  setOpen(true);setParsed(null);setTabs([]);setFileName(file.name);
  workbook.current=null;
  try{
   const [tools,bytes]=await Promise.all([import('xlsx'),file.arrayBuffer()]);
   const book=tools.read(bytes,{type:'array'}),months=monthTabs(book.SheetNames);
   if(!months.length)throw Error('"9월"처럼 달 이름으로 된 탭이 없어요. 교사관리 엑셀이 맞는지 확인해 주세요.');
   workbook.current={book,tools};
   setTabs(months);
   await loadTab(months[0]);
  }catch(error){setError((error as Error).message);}
  finally{finish();}
 }

 async function selectTab(value:string){
  if(!begin('preview'))return;
  try{await loadTab(value);}
  catch(error){setError((error as Error).message);}
  finally{finish();}
 }

 async function recalculate(){
  if(!parsed?.rows.length||!begin('preview'))return;
  clearReview();
  try{setPreview({data:await requestPreview(parsed.rows,choice),choice});}
  catch(error){setError((error as Error).message);}
  finally{finish();}
 }

 async function apply(){
  if(!parsed||!preview||conflict||pending.current)return;
  if(!armed){setArmed(true);return;}
  if(!begin('apply'))return;
  dismissToast();
  try{
   const latest=await requestPreview(parsed.rows,choice);
   if(JSON.stringify(preview.choice)===JSON.stringify(choice)&&preview.data.review!==latest.review)throw Error(reviewConflict);
   const result=await request<{after:number}>('applyRosterImport',{
    rows:parsed.rows,...choice,source:`${fileName} "${tab}" 탭`,expectAfter:latest.after,expectReview:latest.review,requireReview:true,
   });
   setOpen(false);setArmed(false);
   onApplied(result.after);
  }catch(error){
   const message=(error as Error).message;
   if(message.endsWith('다시 미리보기를 확인해 주세요.')){setConflict(message);setArmed(false);}
   setToast({message});
  }finally{finish();}
 }

 function close(){setOpen(false);setArmed(false);}

 const loading=phase==='file'||phase==='preview';
 return <>
  <button className="secondary" type="button" disabled={phase!==null} onClick={()=>input.current?.click()}>엑셀 올리기</button>
  <input ref={input} id="roster-file" type="file" accept=".xlsx,.xls" hidden onChange={event=>{
   const file=event.target.files?.[0];
   event.target.value='';
   void readFile(file);
  }}/>
  {open?<Modal variant="sheet" sheetTitleId={titleId} title="엑셀 올리기" busy={phase!==null} onClose={close}>
   <div className={styles.body}>
    <h3 id={titleId}>엑셀 올리기</h3>
    {loading?<p className="ra-note" role="status">{phase==='file'?'엑셀을 읽는 중…':'지금 명단과 견주는 중…'}</p>:<>
     {tabs.length>0?<>
      <p className={`ra-note ${styles.choiceNote}`}>{fileName}</p>
      <label className={`ra-f ${styles.tab}`}>읽을 탭
       <select value={tab} disabled={phase!==null} onChange={event=>void selectTab(event.target.value)}>
        {tabs.map(name=><option key={name}>{name}</option>)}
       </select>
      </label>
     </>:null}
     {preview?<>
      {parsed?.problems.length?<p className={`ra-note ${styles.warning}`}>{parsed.problems.join(' ')}</p>:null}
      <RosterDiff data={preview.data} choice={choice} canChangeTier={canChangeTier} disabled={phase!==null} onChange={setChoice}/>
      {conflict?<p className={`ra-note ${styles.error}`} role="alert">{conflict}</p>:null}
      <div className="ra-acts">
       <button type="button" className="ra-btn line" disabled={phase!==null} onClick={()=>void recalculate()}>고른 대로 다시 계산</button>
       <button type="button" className={'ra-btn warn'+(armed?' sure':'')} disabled={phase!==null||!!conflict} onClick={()=>void apply()}>
        {armed?'한 번 더 누르면 반영합니다':'명단에 반영'}
       </button>
      </div>
     </>:<p className={`ra-note ${styles.error}`} role="alert">{error||'읽지 못했어요.'}</p>}
    </>}
   </div>
   <AppToast message={toast?.message||''} error onDismiss={dismissToast}/>
  </Modal>:null}
 </>;
}
