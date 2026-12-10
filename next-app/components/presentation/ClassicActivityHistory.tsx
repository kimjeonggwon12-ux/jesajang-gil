'use client';
import ClassicFeedbackText from './ClassicFeedbackText';
import {useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import {maskName} from '../../lib/status-extra';
import {activityFeedbackPayload,checkedFeedbackText} from '../../lib/target-insights';
import type {Activity,ActivityPage,Target} from '../../lib/activities';
export default function ClassicActivityHistory({kind,name,latest,targets,room,feedbackCount=0,onChanged,onBusy}:{kind:'fb'|'report';name:string;latest:Activity;targets:Target[];room:string;feedbackCount?:number;onChanged:()=>void;onBusy:(busy:boolean)=>void}){
 const {request}=useMember(),[pagination,setPagination]=useState<{page:number;through?:number}>({page:1}),[version,setVersion]=useState(0),[query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),pending=useRef(false);
 const result=useQuery<ActivityPage<Activity>>('getMyActivityPage',{...pagination,targetName:name,limit:20,query,feedbackOnly:kind==='fb',_revision:version});
 const pastFeedbackCount=Math.max(feedbackCount,result.data?.total||0);
 const latestHasFeedback=!!latest.aiFeedback||!!result.data?.rows.some(row=>row.id===latest.id);
 async function run(work:()=>Promise<void>){if(pending.current)return;pending.current=true;setBusy(true);onBusy(true);setError('');setNotice('');try{await work();setVersion(v=>v+1);onChanged();}catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);onBusy(false);}}
 return <>{kind==='fb'?<button className="er-o-main" disabled={busy} onClick={()=>void run(async()=>{const r=await request<{text:string}>('getActivityFeedback',activityFeedbackPayload(latest,targets,maskName(name)));checkedFeedbackText(r.text);setNotice('단계 향상 피드백을 저장했어요.');})}>{busy?'기록 전부 읽는 중…':`🤖 최근 기록(${latest.submittedAt.slice(5,10).replace('-','/')} ${latest.activities.join(', ')})으로 ${latestHasFeedback?'다시 ':''}받기`}</button>:<div className="er-o-h">보고방 보고 <span>{room||'보고방 연결 전'}</span></div>}
 <input className="act-input" type="search" aria-label="활동 기록 검색" placeholder="이름·날짜·활동·보고 내용 검색" value={query} onChange={e=>{setQuery(e.target.value);setPagination({page:1});}}/><ErrorNote message={error}/><ErrorNote message={result.error} retry={result.reload}/>{notice?<p role="status">{notice}</p>:null}{result.loading?<Loading/>:result.data?<><nav className="pager" aria-label={kind==='fb'?'피드백 페이지':'보고 페이지'}>
  <button className="secondary" disabled={busy||result.data.page<=1} onClick={()=>setPagination({page:result.data!.page-1,through:result.data!.through})}>이전</button>
  <span>검색 {result.data.total}건 · {result.data.page} / {result.data.pages}쪽</span>
  <button className="secondary" disabled={busy||result.data.page>=result.data.pages} onClick={()=>setPagination({page:result.data!.page+1,through:result.data!.through})}>다음</button>
 </nav>
 {kind==='fb'&&pastFeedbackCount>0?<div className="er-o-h">받은 피드백 <span>{pastFeedbackCount}회 · 새것부터</span></div>:null}
 {result.data.rows.map((a,i)=>kind==='fb'?<details className="er-o-card" key={a.id} open={i===0}><summary>{a.aiFeedbackAt?`${Number(a.aiFeedbackAt.slice(5,7))}/${Number(a.aiFeedbackAt.slice(8,10))}`:a.submittedAt.slice(5,10)} · {a.activities.join(', ')} 기록에 대한 피드백</summary><ClassicFeedbackText text={a.aiFeedback}/></details>:<div className="er-o-row" key={a.id}><span>{a.submittedAt.slice(5,10)} · {a.activities.join(', ')}</span>{a.tgPosts?.some(p=>p.kind==='post')?<i className="er-tg ok">보고 {a.tgPosts.find(p=>p.kind==='post')?.at?.slice(5,16)}</i>:room&&a.reportText?<button className="er-o-btn" disabled={busy} onClick={()=>void run(async()=>{await request('postActivityReport',{id:a.id});setNotice('보고방에 올렸어요.');})}>보고방에 올리기</button>:<i className="er-tg">미보고{a.reportText?'':' · 보고 문자 없음'}</i>}</div>)}{!result.data.rows.length&&!(kind==='fb'&&pastFeedbackCount>0)?<div className="er-o-note">{kind==='fb'?'아직 받은 피드백이 없어요. 이 사람의 기록 전부·HEARTS·교관 답을 모아 다음 단계로 가는 방법을 알려 드려요.':'아직 남긴 보고 기록이 없어요.'}</div>:null}</>:null}</>;
}
