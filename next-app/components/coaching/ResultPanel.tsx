'use client';
import dynamic from 'next/dynamic';
import {useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote} from '../Ui';
import {followUpRequest,reportHtml,type FollowUp} from '../../lib/coaching';
import {extractGenText,plainText} from '../../lib/coaching-prompts.mjs';
import ReportText from './ReportText';
const SlideLauncher=dynamic(()=>import('./SlideLauncher'),{ssr:false});
export type CoachingResult={text:string;situation:string;receiptNo:string;slideContext?:{targetGroup:string;stage:string}};
export default function ResultPanel({result,followUp=false,onEscalated}:{result:CoachingResult;followUp?:boolean;onEscalated:()=>void}){
 const {request}=useMember(),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[copied,setCopied]=useState(false),[question,setQuestion]=useState(''),[history,setHistory]=useState<FollowUp[]>([]),alive=useRef(true),lock=useRef(false),copyTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [following,setFollowing]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(copyTimer.current)clearTimeout(copyTimer.current);};},[]);
 async function action(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){if(alive.current)setError(e instanceof Error?e.message:'처리하지 못했어요.');}finally{lock.current=false;if(alive.current)setBusy(false);}}
 async function copy(){
  const text=plainText(result.text);
  try{await navigator.clipboard.writeText(text);}
  catch{
   const input=document.createElement('textarea'),previous=document.activeElement;
   input.value=text;input.style.position='fixed';input.style.left='-9999px';
   document.body.append(input);input.select();
   try{if(!document.execCommand('copy'))throw Error('복사하지 못했어요.');}
   finally{input.remove();if(previous instanceof HTMLElement)previous.focus({preventScroll:true});}
  }
  if(alive.current){setCopied(true);setNotice('복사했어요.');if(copyTimer.current)clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>{if(alive.current)setCopied(false);},1500);}
 }
 function word(){const url=URL.createObjectURL(new Blob(['\ufeff',reportHtml(result.text)],{type:'application/msword;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='제사장의길_코칭리포트.doc';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 function print(){const w=window.open('','_blank');if(!w){window.alert('팝업이 차단되었습니다. 팝업을 허용해주세요.');return;}w.opener=null;w.document.write(reportHtml(result.text));w.document.close();setTimeout(()=>{if(!w.closed){w.focus();w.print();}},300);}
 async function escalate(){await request('escalate',{situation:result.situation,aiCoachText:result.text});if(alive.current){setSent(true);onEscalated();}}
 async function askFollowUp(){
  const text=question.trim();
  if(!text||lock.current)return;
  lock.current=true;setBusy(true);setFollowing(true);setError('');setQuestion('');
  setHistory(rows=>[...rows,{role:'user',text}]);
  const payload=followUpRequest(result.situation,result.text,history,text);
  let answer='';
  try{
   for(let attempt=1;attempt<=3&&alive.current;attempt++){
    try{answer=extractGenText(await request('generateContent',payload))||'(응답 없음)';break;}
    catch(e){
     answer='오류가 발생했습니다: '+(e instanceof Error?e.message:'처리하지 못했어요.');
     if(attempt<3&&alive.current)await new Promise(resolve=>setTimeout(resolve,1000));
    }
   }
   if(alive.current)setHistory(rows=>[...rows,{role:'model',text:answer}]);
  }finally{lock.current=false;if(alive.current){setFollowing(false);setBusy(false);}}
 }
 return <section className={'classic-coach-result '+(!followUp?'classic-teacher-result':'')} aria-label="상담 결과">
  <div className="kko-card kko-card-in classic-coach-result-card">
   {followUp?<><h3 className="classic-coach-result-title">{result.slideContext?'✦ 심리 분석 리포트':'✎ 단계별 맞춤 대본'}</h3><div className="classic-coach-result-body"><ReportText text={result.text}/></div>
    <div className="classic-coach-result-actions">
     {result.slideContext&&result.text.includes('###')?<SlideLauncher text={result.text} {...result.slideContext}/>:null}
     <button type="button" disabled={busy} onClick={()=>void action(copy)}>{copied?'✓ 복사됨':'복사'}</button>
     <button type="button" className="share" disabled={busy} onClick={()=>void action(async()=>{if(navigator.share){try{await navigator.share({title:'제사장의 길 - 코칭 리포트',text:plainText(result.text)});return;}catch(e){if(e instanceof Error&&e.name==='AbortError')return;}}await copy();})}>공유</button>
     <button type="button" className="word" onClick={word}>Word</button><button type="button" className="print" onClick={print}>인쇄/PDF</button>
    </div></>:<div className="classic-teacher-answer">{result.text}</div>}
   {followUp?<p className="classic-coach-receipt">접수번호: {result.receiptNo}</p>:null}
  </div>
  {!followUp?<p className="classic-coach-receipt">접수번호: {result.receiptNo}</p>:null}
  <ErrorNote message={error}/>{notice?<p role="status" className="sr-only">{notice}</p>:null}
  {sent?<p role="status" className="classic-coach-sent">교관님께 전달되었습니다. 답변이 오면 '교관에게 요청' 탭에서 확인하실 수 있습니다.</p>:<button type="button" className="kko-btn-outline classic-coach-escalate" disabled={busy} onClick={()=>void action(escalate)}>이 내용 그대로 교관님께도 전달하기</button>}
  {followUp?<div className="kko-card kko-card-in classic-coach-followup"><h4>☏ 추가 질문이 있으신가요? <span>NEW</span></h4><p>결과를 바탕으로 무한 맞춤 답변을 받아보세요.</p>
   <div className="classic-coach-followup-log">{history.map((row,i)=><div className={row.role==='user'?'mine':'reply'} key={i}><div className={row.role==='user'?'kko-bubble-mine':'kko-bubble-other'}>{row.role==='user'?row.text:<ReportText text={row.text}/>}</div></div>)}{following?<div className="reply"><div className="kko-bubble-other" role="status">답변 작성 중...</div></div>:null}</div>
   <form onSubmit={e=>{e.preventDefault();void askFollowUp();}}><input aria-label="추가 질문" placeholder="추가질문: MBTI / 감동문자 / 드레스코드 ... ∞" value={question} disabled={busy} onChange={e=>setQuestion(e.target.value)}/><button type="submit" aria-label="추가 질문 보내기" disabled={busy||!question.trim()}>{busy?'…':'↑'}</button></form>
  </div>:null}
 </section>;
}
