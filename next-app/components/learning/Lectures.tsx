'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {ErrorNote} from '../Ui';
import {LC_PARTS} from '../../lib/learning-content.mjs';
import {lecturePct,type Lecture} from '../../lib/learning';
import {useLearningTask} from './useLearningTask';
import './LectureManagement.css';

type Props = {
  list:Lecture[]; approver:boolean; onPlay:(lecture:Lecture,index:number)=>void;
  onEdit:(lecture:Lecture|null)=>void; onDeleted:()=>void; open:string; setOpen:(id:string)=>void;
};
type StatsResult = {total:number; people:{memberId:string;name:string;done:number;completed:boolean;last:string}[]};

function Progress({lecture,detail=false}:{lecture:Lecture;detail?:boolean}) {
  const pct=lecture.completed?100:lecturePct(lecture);
  let caption=lecture.started?`${lecture.doneCount}/${lecture.lessons.length}강 · ${pct}%`:'아직 안 들었어요';
  if(detail) caption=`${lecture.doneCount}/${lecture.lessons.length}강 이수 · ${pct}%`;
  if(lecture.completed) caption=detail?'✅ 이 강좌를 이수했어요':'✅ 이수';
  return <span className={`lc-prog${detail?' big':''}${lecture.completed?' done':''}`}>
    <i aria-hidden="true"><em style={{width:`${pct}%`}}/></i><span>{caption}</span>
  </span>;
}

function Thumbnail({id}:{id:string}) {
  return <img alt="" loading="lazy" src={appPath(`https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`)}/>;
}

function Card({lecture:l,onOpen}:{lecture:Lecture;onOpen:()=>void}) {
  return <button type="button" className="lc-card" onClick={onOpen}>
    <span className="lc-thumb">{l.lessons[0]&&<Thumbnail id={l.lessons[0].videoId}/>}<span className="lc-cnt">{l.lessons.length}강</span>
      {l.featured&&<span className="lc-best">🏅 우수 강의</span>}</span>
    <span className="lc-info"><span className="lc-t">{l.title} {l.hidden&&<small className="lc-hid">숨김</small>}</span>
      <span className="lc-m">{l.part&&<span className="vd-tag">{l.part}</span>}{l.instructor&&l.instructor+' 강사'}</span>
      <Progress lecture={l}/></span>
  </button>;
}

function Stats({id}:{id:string}) {
  const result=useQuery<StatsResult>('getLectureStats',{lectureId:id});
  return <div className="lc-stats" aria-live="polite"><ErrorNote message={result.error} retry={result.reload}/>
    {result.loading?'불러오는 중...':result.data&&(!result.data.people.length?'아직 들은 교사가 없어요.':<>
      <div className="lc-stats-h">수강 {result.data.people.length}명 · 이수 {result.data.people.filter(p=>p.completed).length}명</div>
      {result.data.people.map(p=><div className="lc-st-row" key={p.memberId}><b>{p.name}</b><span>{p.completed?'✅ 이수':`${p.done}/${result.data!.total}강`}</span><small>{String(p.last).slice(5,16)}</small></div>)}
    </>)}</div>;
}

function Detail({lecture:l,approver,onPlay,onEdit,onDeleted,back}:Pick<Props,'approver'|'onPlay'|'onEdit'|'onDeleted'>&{lecture:Lecture;back:()=>void}) {
  const {request}=useMember(),task=useLearningTask();
  const [statsVersion,setStatsVersion]=useState(0),[confirmDelete,setConfirmDelete]=useState(false);
  const next=Math.max(0,l.lessons.findIndex(x=>!x.completed));
  function remove() {
    if(!confirmDelete){setConfirmDelete(true);return;}
    void task.run(async()=>{
      await request('deleteLecture',{lectureId:l.lectureId});
      if(task.alive.current){back();onDeleted();}
    });
  }
  return <>
    <button className="lc-back" onClick={back}>‹ 강좌 목록</button>
    <div className="lc-d-head">{l.featured&&<span className="lc-best in">🏅 우수 강의</span>}
      <div className="lc-d-t" role="heading" aria-level={2}>{l.title}</div>
      <div className="lc-m">{l.part&&<span className="vd-tag">{l.part}</span>}{l.instructor&&l.instructor+' 강사 · '}{l.lessons.length}강</div>
      {l.description&&<div className="lc-d-desc">{l.description}</div>}<Progress lecture={l} detail/>
      {!!l.lessons.length&&<button className="lc-go" onClick={()=>onPlay(l,next)}>{l.completed?'처음부터 다시 보기':l.started?`▶ 이어 보기 · ${next+1}강`:'▶ 1강부터 듣기'}</button>}
    </div>
    <div className="lc-lessons">{l.lessons.map((x,i)=><button key={x.id} className={'lc-ls'+(x.completed?' done':'')} onClick={()=>onPlay(l,i)}>
      <span className="lc-no">{x.completed?'✓':i+1}</span><Thumbnail id={x.videoId}/>
      <span className="lc-ls-b"><b>{x.title}</b><small>{x.completed?'이수':x.pct?`${x.pct}% 봤어요`:'아직 안 봤어요'}{x.duration>0&&` · ${Math.max(1,Math.round(x.duration/60))}분`}{x.docs&&' · 요약·교안'}</small></span>
    </button>)}</div>
    {approver&&<><div className="lc-adm"><button onClick={()=>onEdit(l)}>강좌 고치기</button>
      <button onClick={()=>setStatsVersion(v=>v+1)}>수강 현황</button>
      <button className="vd-del" disabled={task.busy} onClick={remove}>{confirmDelete?'한 번 더 누르면 삭제':'강좌 삭제'}</button></div>
      {statsVersion>0&&<Stats key={statsVersion} id={l.lectureId}/>}</>}
    <ErrorNote message={task.error}/>
  </>;
}

export default function Lectures({list,approver,onPlay,onEdit,onDeleted,open,setOpen}:Props) {
  const [part,setPart]=useState('');
  const lecture=list.find(l=>l.lectureId===open);
  const filtered=list.filter(l=>!part||l.part===part),going=list.filter(l=>l.started&&!l.completed);
  const grid=(rows:Lecture[])=><div className="lc-grid">{rows.map(l=><Card key={l.lectureId} lecture={l} onOpen={()=>{
    setOpen(l.lectureId);(document.getElementById('main-content')||document.scrollingElement)?.scrollTo(0,0);
  }}/>)}</div>;
  return <div className="lecture-catalog">{lecture?<Detail key={lecture.lectureId} lecture={lecture} {...{approver,onPlay,onEdit,onDeleted}} back={()=>setOpen('')}/>:<>
    <nav className="l3 vd-chips lc-chips" aria-label="강좌 분류">{['',...LC_PARTS].map(p=>{
      const best=p==='우수복음방교육';
      return <button key={p} aria-pressed={part===p} className={`${part===p?'on':''}${best?' lc-best-chip':''}`} onClick={()=>setPart(p)}>{best?'⭐ '+p:p||'전체'}</button>;
    })}</nav>
    <div className="lc-hero"><b>🎓 교사교육(인터넷강의) — 우수 강의를 차례대로</b><span>교사·교관님들의 좋은 강의를 강좌로 묶었어요. 한 강을 <b>90% 이상</b> 보면 이수되고, 모든 강을 마치면 그 강좌가 <b>이수</b>로 기록돼요. 강마다 요약·녹취·교안·퀴즈도 함께 볼 수 있어요.</span></div>
    {!part&&going.length>0&&<><div className="vd-sub">▶ 이어서 듣기</div>{grid(going)}</>}
    <div className="vd-head"><div><b>강좌 {filtered.length}개</b><span>{part?part+' 강좌':'우수 강의가 먼저 보여요'}</span></div>{approver&&<button className="vd-add" onClick={()=>onEdit(null)}>+ 강좌 만들기</button>}</div>
    {filtered.length?grid(filtered):<div className="vd-empty">{part==='우수복음방교육'?<>⭐ 우수복음방교육 강좌를 준비하고 있어요.<br/>복음방을 잘 운영한 교사들의 교육을 모아 곧 올려 드릴게요.{approver&&<><br/>[+ 강좌 만들기]에서 분류를 우수복음방교육으로 고르면 여기에 나와요.</>}</>:<>아직 만들어진 강좌가 없어요.<br/>{approver?'[+ 강좌 만들기]로 영상 탭의 영상을 골라 강좌를 만들어 보세요.':'좋은 강의 영상은 [교재·영상 신청]으로 추천해 주세요.'}</>}</div>}
  </>}</div>;
}
