'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {vdDate,vdParts,tsMatch,VIDEO_PARTS} from '../../lib/learning-content.mjs';
import {searchLearning,snippetText,highlightParts,type Course,type Video} from '../../lib/learning';
import './VideoCatalog.css';

const sections:Record<string,[string,string]>={
  소양:['🌱','교사 소양 교육'],상담:['💬','상담 기법·실습'],밭갈기:['🌾','전도 밭갈기'],
  무신앙:['🧭','무신앙 대응·전도'],복음방:['📖','복음방 운영·활용']
};
type Controls={
  onPlay:(video:Video)=>void;onEdit:(video:Video)=>void;onRemove:(video:Video)=>void;
  approver:boolean;deleting:string;busy:boolean;
};
function Highlight({text,terms}:{text:string;terms:string[]}){
  return <>{highlightParts(text,terms).map((chunk,i)=>i%2?<mark className="ts-hit" key={i}>{chunk}</mark>:chunk)}</>;
}
function Thumb({video}:{video:Video}){
  return <img src={appPath(`https://i.ytimg.com/vi/${encodeURIComponent(video.videoId)}/hqdefault.jpg`)} alt="" loading="lazy"/>;
}
function Cards({rows,terms=[],controls}:{rows:Video[];terms?:string[];controls:Controls}){
  return <div className="vd-grid">{rows.map(v=>{
    const snippet=terms.length&&v.sum&&!tsMatch([v.title,v.description,v.part].join(' '),terms)?snippetText(v.sum,terms):'';
    return <article className="vd-card" key={v.id}>
      <button type="button" className="vd-open" aria-label={v.title} onClick={()=>controls.onPlay(v)}>
        <span className="vd-thumb"><Thumb video={v}/><span className="vd-play" aria-hidden="true">▶</span>{v.docs&&<span className="vd-doc">녹취 · 교안</span>}</span>
        <span className="vd-info"><span className="vd-t">{v.title}</span>{v.description&&<span className="vd-d">{v.description}</span>}
          {snippet&&<span className="vd-snip"><Highlight text={snippet} terms={terms}/></span>}
          <span className="vd-m">{vdParts(v).map((p:string)=><span className="vd-tag" key={p}>{p}</span>)}{vdDate(v.uploadDate)}</span>
        </span>
      </button>
      {controls.approver&&<div className="vd-adm"><button onClick={()=>controls.onEdit(v)}>수정</button>
        <button className="vd-del" disabled={controls.busy} onClick={()=>controls.onRemove(v)}>{controls.deleting===v.id?'한 번 더 누르면 삭제':'삭제'}</button></div>}
    </article>;
  })}</div>;
}

export function VideoCatalog({videos,part,onPart,onNew,controls}:{videos:Video[];part:string;onPart:(part:string)=>void;onNew:()=>void;controls:Controls}){
  const listed=part?videos.filter(v=>vdParts(v).includes(part)):videos.slice(0,4),docs=videos.filter(v=>v.docs).length;
  return <div className="video-catalog">
    <nav className="l3 vd-chips" aria-label="영상 분류">{['',...VIDEO_PARTS].map(p=><button key={p} className={p===part?'on':''} aria-pressed={p===part} onClick={()=>onPart(p)}>{p||'전체'}</button>)}</nav>
    {!part&&<div className="vd-wow"><b>영상마다 녹취와 교안이 들어 있어요</b><span>영상을 열면 받아쓴 녹취 전문과 요약, 바로 쓰는 교안이 함께 나와요. 복사해서 카톡으로 보내거나 워드로 받을 수 있어요.{docs>0&&<> <u>녹취 · 교안</u> 표시가 붙은 영상 {docs}개가 준비됐고, 나머지도 차례로 만들어지고 있어요.</>}</span>
      <div className="vd-wow-chips">{['요약','녹취 전문','교안','나눔 질문','확인 퀴즈','전도 문구'].map(item=><i key={item}>{item}</i>)}</div></div>}
    <div className="vd-head"><div><b>{part?sections[part][0]+' '+part:'영상 모둠'}</b><span>{part?`${sections[part][1]} · 영상 ${listed.length}개`:`파트를 눌러 영상을 보세요 · 전체 ${videos.length}개`}</span></div>
      {controls.approver&&<button className="vd-add" onClick={onNew}>+ 영상 등록</button>}</div>
    {!part&&<div className="vd-parts">{VIDEO_PARTS.map(p=>{
      const items=videos.filter(v=>vdParts(v).includes(p));
      return <button type="button" key={p} className="vd-part" onClick={()=>onPart(p)}>
        <span className="vd-part-art">{items[0]&&<Thumb video={items[0]}/>}<span>{sections[p][0]}</span></span>
        <span className="vd-part-txt"><b>{p}</b><small>{sections[p][1]}</small><em>영상 {items.length}개 ›</em></span>
      </button>;
    })}</div>}
    {listed.length>0?<>{!part&&<div className="vd-sub">🆕 최근 올라온 영상</div>}<Cards rows={listed} controls={controls}/></>:part&&<div className="vd-empty">아직 등록된 {part} 영상이 없어요.{controls.approver&&<><br/>[+ 영상 등록]으로 유튜브 주소를 넣어 보세요.</>}</div>}
  </div>;
}

export function LibrarySearchResults({query,units,videos,booksLoading,videosLoading,failed,onUnit,controls}:{
  query:string;units:Course[];videos:Video[];booksLoading:boolean;videosLoading:boolean;failed:boolean;onUnit:(u:Course)=>void;controls:Controls;
}){
  const result=searchLearning(units,videos,query),{terms}=result;
  const empty=!booksLoading&&!videosLoading&&!failed&&!result.units.length&&!result.videos.length;
  return <div className="video-catalog library-search-results">
    {empty&&<div className="vd-empty">'{query.trim()}'(으)로 찾은 교재·영상이 없어요.<br/>다른 낱말로 찾아 보세요.</div>}
    {videosLoading?<div className="ts-sec">▶ 영상 <span>불러오는 중...</span></div>:result.videos.length>0&&<>
      <div className="ts-sec">▶ 영상 <span>{result.videos.length}개</span></div><Cards rows={result.videos} controls={controls} terms={terms}/></>}
    {booksLoading?<div className="ts-sec">📖 교재 <span>불러오는 중...</span></div>:result.units.length>0&&<>
      <div className="ts-sec">📖 교재 <span>{result.units.length}단원{result.units.length>50?' · 앞의 50개만 표시':''}</span></div>
      <div className="ts-list">{result.units.slice(0,50).map(u=>{
        const snippet=tsMatch(u.unitName+' '+u.courseName,terms)?'':snippetText(u.content,terms);
        return <button key={u.courseId} className="ts-row" onClick={()=>onUnit(u)}>
          <b><Highlight text={u.unitName} terms={terms}/></b><small>{u.category} · <Highlight text={u.courseName} terms={terms}/></small>
          {snippet&&<p><Highlight text={snippet} terms={terms}/></p>}
        </button>;
      })}</div></>}
  </div>;
}
