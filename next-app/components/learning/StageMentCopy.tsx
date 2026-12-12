'use client';
import {useEffect,useRef,useState} from 'react';
import {stageMentCopyText} from '../../../shared/stage-ment-presentation.mjs';
import {copyLearningText} from '../../lib/learning-clipboard.mjs';
import type {MentEntry} from '../../lib/stage-ment';
import styles from './StageMentLibrary.module.css';

export default function StageMentCopy({entry}:{entry:MentEntry}){
 const [state,setState]=useState<'idle'|'copying'|'copied'|'manual'>('idle');
 const alive=useRef(true),locked=useRef(false),field=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const text=stageMentCopyText(entry);
 async function copy(){
  if(locked.current)return;locked.current=true;setState('copying');
  try{const copied=await copyLearningText(text,{isCurrent:()=>alive.current});if(alive.current)setState(copied?'copied':'manual');}
  finally{locked.current=false;}
 }
 function select(){const input=field.current;if(input){input.focus({preventScroll:true});input.select();input.setSelectionRange(0,input.value.length);}}
 return <div className={styles.copyTools}>
  <button type="button" className={styles.copyButton} disabled={state==='copying'} onClick={()=>void copy()} aria-label="글 복사">{state==='copying'?'복사 중…':state==='copied'?'복사했어요':'글 복사'}</button>
  {state==='copied'?<span role="status" className={styles.copyNotice}>태그와 줄바꿈을 포함해 복사했어요.</span>:null}
  {state==='manual'?<div className={styles.manualCopy} role="group" aria-label="글 직접 복사">
   <p role="status">아래 글을 길게 눌러 복사해 주세요.</p>
   <textarea ref={field} aria-label="복사할 글" value={text} readOnly rows={9}/>
   <div><button type="button" onClick={select}>전체 선택</button><button type="button" onClick={()=>setState('idle')}>닫기</button></div>
  </div>:null}
 </div>;
}
