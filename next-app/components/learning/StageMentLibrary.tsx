'use client';
import Link from 'next/link';
import {useEffect,useState,type CSSProperties,type FormEvent} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {appStorage} from '../../../shared/app-path.mjs';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import {useNoticeOpened} from '../home/NoticeProvider';
import {stageMentHref,STAGE_MENT_KINDS,STAGE_MENT_AUDIENCES} from '../../../shared/stage-ment.mjs';
import {stageMentDialogue,stageMentAudienceLabel,stageMentRoomNumber,stageMentRoomTitle} from '../../../shared/stage-ment-presentation.mjs';
import type {MentIndex,MentChapter,MentSection,MentParagraph,MentEntry,MentSearch,MentSummary} from '../../lib/stage-ment';
import styles from './StageMentLibrary.module.css';
import StageMentCopy from './StageMentCopy';

const FONT_KEY='stage_ment_font_v1';
const FONT_SIZES=[17,19,21,23,25];
const entryCount=(chapter:MentChapter)=>chapter.sections.reduce((n,s)=>n+s.entries.length,0);
function Runs({runs}:{runs:MentParagraph}){
 return <>{runs.map((run,i)=>{
  const text=run.bold?<strong>{run.text}</strong>:run.text;
  return run.mark?<mark key={i}>{text}</mark>:<span key={i}>{text}</span>;
 })}</>;
}
function Paragraphs({paragraphs}:{paragraphs:MentParagraph[]}){
 return <>{paragraphs.map((runs,i)=><p key={i} data-ment-text><Runs runs={runs}/></p>)}</>;
}
function SourcePages({pages}:{pages:number[]}){
 return <small className={styles.source}>원문 {pages.length>1?`${pages[0]}–${pages[pages.length-1]}`:pages[0]}쪽</small>;
}
function ChapterContents({chapter,active=''}:{chapter:MentChapter;active?:string}){
 return <nav className={styles.sectionNav} aria-label={`${chapter.title} 소분류 목차`}>
  {chapter.sections.map(s=><Link prefetch={false} key={s.id} href={stageMentHref({room:chapter.id,section:s.id})} aria-current={s.id===active?'page':undefined}>
   <span>{s.id}</span><b>{s.title}</b><small>{s.entries.length}편</small>
  </Link>)}
 </nav>;
}
function WholeContents({index}:{index:MentIndex}){
 return <section aria-label="전체 목차">
  <div className={styles.sectionHeading}><h2>전체 목차</h2><span>7개 주제 · 난해질문 상담 · {index.stats.sections}개 소분류</span></div>
  <div className={styles.tocGrid}>{index.chapters.map(c=><section key={c.id} data-room={c.id}>
   <h3><Link prefetch={false} href={stageMentHref({room:c.id})}>{stageMentRoomNumber(c.id)} {stageMentRoomTitle(c.id,c.title)}</Link><small>{entryCount(c)}편</small></h3>
   <ChapterContents chapter={c}/>
  </section>)}</div>
 </section>;
}
function Manual({index,selected}:{index:MentIndex;selected:string}){
 const active=selected==='contents'?null:index.manual.find(m=>m.id===selected)||index.manual[0];
 return <div className={styles.manualLayout}>
  <nav className={styles.manualNav} aria-label="사용 매뉴얼 목차">
   {index.manual.map(m=><Link key={m.id} prefetch={false} href={stageMentHref({room:'0',manual:m.id})} aria-current={active?.id===m.id?'page':undefined}>{m.title}</Link>)}
   <Link prefetch={false} href={stageMentHref({room:'0',manual:'contents'})} aria-current={!active?'page':undefined}>전체 목차</Link>
  </nav>
  {active?<article className={styles.manualArticle} key={active.id}>
   <h2>{active.title}</h2><SourcePages pages={active.sourcePages}/>
   <div className={styles.manualText}>
    {active.intro?<Paragraphs paragraphs={active.intro}/>:null}
    {active.guide?<div className={styles.guideTable} role="table" aria-label="네 단계와 꼬리 질문">
     <div role="row" className={styles.guideHeader}><b role="columnheader">단계</b><b role="columnheader">하는 일</b><b role="columnheader">다음 질문</b></div>
     {active.guide.map((row,i)=><div role="row" key={row.key}><b role="cell"><span className={styles.stageBadge} data-step={i}>{row.key}</span></b><div role="cell"><Paragraphs paragraphs={row.purpose}/></div><p role="cell">{row.question}</p></div>)}
    </div>:null}
    <Paragraphs paragraphs={active.paragraphs}/>
   </div>
   <Link prefetch={false} className={styles.pillLink} href={stageMentHref({room:'0',manual:'contents'})}>전체 목차</Link>
  </article>:<WholeContents index={index}/>}
 </div>;
}
function StageBadge({name,index,practice,visible,onToggle}:{name:string;index:number;practice:boolean;visible:boolean;onToggle:()=>void}){
 return practice?<button type="button" className={styles.stageBadge} data-step={index} aria-label={`${name} 내용 ${visible?'접기':'펼치기'}`} aria-expanded={visible} onClick={onToggle}>{name}</button>
  :<span className={styles.stageBadge} data-step={index}>{name}</span>;
}
function Reading({entry,chapter,section,returnHref,previous,next}:{entry:MentEntry;chapter:MentChapter;section:MentSection;returnHref:string;previous?:MentEntry;next?:MentEntry}){
 const [practice,setPractice]=useState(false),[revealed,setRevealed]=useState<string[]>([]);
 return <article className={styles.reading} aria-label={`${entry.id} ${entry.title}`}>
  <div className={styles.readingTop}><Link prefetch={false} className={styles.pillLink} href={returnHref}>글 목록</Link><button type="button" className={styles.practiceButton} aria-pressed={practice} onClick={()=>{setPractice(!practice);setRevealed([]);}}>{practice?'본문 보기':'새김 연습'}</button><SourcePages pages={entry.sourcePages}/></div>
  <StageMentCopy entry={entry}/>
  <div className={styles.titleGroup}><span className={styles.mentId}>{entry.id}</span><h2>{entry.title}</h2></div>
  <div className={styles.tags}><span>{stageMentAudienceLabel(entry.audience)}</span><span>{entry.kind}</span></div>
  {entry.context?<p className={styles.context}>{entry.context}</p>:null}
  <div className={styles.prose} data-practice={practice} aria-label="멘트 본문"><p>
   {entry.stages.flatMap((step,i)=>{
    const visible=!practice||revealed.includes(step.key);
    const badge=<StageBadge name={step.key} index={i} practice={practice} visible={visible} onToggle={()=>setRevealed(keys=>visible?keys.filter(k=>k!==step.key):[...keys,step.key])}/>;
    // 일반 본문은 이어 쓰고 대화만 발화별로 줄을 나눈다. 단계 배지는 시작 부분에만 둔다.
    if(!visible)return <span key={step.key} className={styles.hiddenStage}>{badge}{' '}</span>;
    return step.paragraphs.flatMap((runs,j)=>stageMentDialogue(runs,entry.kind).map((part,k)=><span key={step.key+'-'+j+'-'+k} data-ment-stage={step.key} className={part.speaker?styles.dialogueLine:undefined} data-dialogue-speaker={part.speaker||undefined}>
     {j===0&&k===0?badge:null}{part.speaker?<><b className={styles.speaker}>{part.speaker}</b>{' '}</>:null}{part.speaker&&!part.quoted?<span aria-hidden="true">“</span>:null}<span data-ment-text><Runs runs={part.runs}/></span>{part.speaker&&!part.quoted?<span aria-hidden="true">”</span>:null}{' '}
    </span>));
   })}
  </p></div>
  {entry.references.length?<aside className={styles.references}><h3>말씀 근거</h3>{entry.references.map((ref,i)=><p key={i}>{ref}</p>)}</aside>:null}
  <nav className={styles.previousNext} aria-label="멘트 앞뒤 이동">
   {previous?<Link prefetch={false} href={stageMentHref({room:chapter.id,section:section.id,entry:previous.id})}><span className={styles.moveBadge}>‹ 이전 글 <b>{previous.id}</b></span><strong>{previous.title}</strong></Link>:<span/>}
   {next?<Link prefetch={false} href={stageMentHref({room:chapter.id,section:section.id,entry:next.id})}><span className={styles.moveBadge}>다음 글 › <b>{next.id}</b></span><strong>{next.title}</strong></Link>:<span/>}
  </nav>
 </article>;
}
function EntryLink({entry,href,location}:{entry:Pick<MentSummary,'id'|'title'|'audience'|'kind'>;href:string;location?:string}){
 return <Link prefetch={false} href={href}><span className={styles.mentId}>{entry.id}</span><div>
  <h3>{entry.title}</h3>{location?<p className={styles.entryLocation}>{location}</p>:null}
  <div className={styles.entryTags}><span>{stageMentAudienceLabel(entry.audience)}</span><span>{entry.kind}</span></div>
 </div></Link>;
}
function Rooms({index}:{index:MentIndex}){
 return <nav className={styles.rooms} aria-label="학습 주제">
  {index.chapters.map(c=><Link prefetch={false} className={styles.roomCard} data-room={c.id} key={c.id} href={stageMentHref({room:c.id})}>
   <span className={styles.roomNumber}>{stageMentRoomNumber(c.id)}</span><h2>{stageMentRoomTitle(c.id,c.title)}</h2><span className={styles.roomMeta}><b>{entryCount(c)}편</b><small>{c.sections.length}개 분류</small></span><span className={styles.rowArrow} aria-hidden="true">›</span>
  </Link>)}
  <Link prefetch={false} className={styles.roomCard} data-room="0" href={stageMentHref({room:'0'})}>
   <span className={styles.roomNumber}>#</span><h2>사용 매뉴얼</h2><span className={styles.roomMeta}><b>{index.manual.length}편</b></span><span className={styles.rowArrow} aria-hidden="true">›</span>
  </Link>
 </nav>;
}
function TopicShelves({chapter}:{chapter:MentChapter}){
 return <nav className={styles.shelves} aria-label={`${chapter.title} 서가`}>{chapter.sections.map(s=><Link prefetch={false} key={s.id} href={stageMentHref({room:chapter.id,section:s.id})}>
  <span className={styles.shelfCode}>{s.id}</span><h3>{s.title}</h3><div><b>{s.entries.length}편</b><span className={styles.rowArrow} aria-hidden="true">›</span></div>
 </Link>)}</nav>;
}
export default function StageMentLibrary(){
 const params=useSearchParams(),router=useRouter();
 const room=params.get('room')||'',sectionId=params.get('section')||'',entryId=params.get('entry')||'',query=params.get('q')||'',kind=params.get('kind')||'',audience=params.get('audience')||'';
 const rawOffset=Number(params.get('offset')||0),offset=Number.isSafeInteger(rawOffset)&&rawOffset>=0?rawOffset:0;
 const index=useQuery<MentIndex>('getStageMentIndex'),data=index.data;
 const [draft,setDraft]=useState(query),[draftKind,setDraftKind]=useState(kind),[draftAudience,setDraftAudience]=useState(audience),[fontSize,setFontSize]=useState(19),[searchOpen,setSearchOpen]=useState(true);
 useEffect(()=>{setDraft(query);setDraftKind(kind);setDraftAudience(audience);},[query,kind,audience]);
 useEffect(()=>{try{const size=Number(appStorage(localStorage).getItem(FONT_KEY));if(FONT_SIZES.includes(size))setFontSize(size);}catch{}},[]);
 function changeFont(size:number){const next=Math.min(25,Math.max(17,size));setFontSize(next);try{appStorage(localStorage).setItem(FONT_KEY,String(next));}catch{}}
 useNoticeOpened('library',!!data&&!index.error);
 const chapter=data?.chapters.find(c=>c.id===room),section=chapter?.sections.find(s=>s.id===sectionId),searching=!!(query||kind||audience)&&!entryId;
 const entries=useQuery<{entries:MentEntry[]}>('getStageMentEntries',{sectionId},!!section&&!searching);
 const search=useQuery<MentSearch>('getStageMentSearch',{query,chapter:chapter?.id||'',kind,audience,offset,limit:30},searching&&!!data);
 const selected=entries.data?.entries.find(e=>e.id===entryId),position=selected?entries.data!.entries.indexOf(selected):-1;
 const listHref=stageMentHref({room:chapter?.id,section:section?.id});
 const searchHref=stageMentHref({room:params.get('scope')==='all'?undefined:params.get('scope')||chapter?.id,q:query,kind,audience,offset:offset||undefined});
 const hasSearch=!!(query||kind||audience),manual=params.get('manual')||'preface';
 const backHref=entryId?(hasSearch?searchHref:listHref):section?stageMentHref({room:chapter?.id}):room==='0'&&manual!=='preface'?stageMentHref({room:'0'}):room||searching||params.get('toc')?stageMentHref():'/library';
 function find(event:FormEvent){event.preventDefault();router.push(stageMentHref({room:chapter?.id,q:draft.trim(),kind:draftKind,audience:draftAudience}),{scroll:false});}
 const brokenRoom=room&&room!=='0'&&!chapter,brokenSection=sectionId&&!section,bodyView=!!entryId||room==='0'&&manual!=='contents';
 return <section className={styles.root} aria-label="공통학습목표" data-room={chapter?.id||'0'} style={{'--ment-font-size':fontSize+'px'} as CSSProperties}>
  <div className={styles.stickyTools}>
   <div className={styles.toolbar}>
    <nav className={styles.location} aria-label="학습 위치">
     <Link prefetch={false} href={stageMentHref()} aria-current={!room&&!searching&&!params.get('toc')?'page':undefined}>처음</Link>
     {room==='0'?<Link prefetch={false} href={stageMentHref({room:'0'})} aria-current={!manual||manual==='preface'?'page':undefined}># 사용 매뉴얼</Link>:null}
     {chapter?<Link prefetch={false} href={stageMentHref({room:chapter.id})} aria-current={!section?'page':undefined}>{stageMentRoomNumber(chapter.id)} {stageMentRoomTitle(chapter.id,chapter.title)}</Link>:null}
     {section?<Link prefetch={false} href={listHref} aria-current={!entryId?'page':undefined}>{section.id} {section.title}</Link>:null}
     {entryId?<span aria-current="page" className={styles.currentEntry}>{entryId}</span>:null}
    </nav>
    <div className={styles.actions}>
     {backHref!=='/library'?<Link prefetch={false} href={backHref}>‹ 이전</Link>:null}<Link prefetch={false} href={stageMentHref({toc:'all'})} aria-current={params.get('toc')==='all'?'page':undefined}>전체 목차</Link>
     <button type="button" onClick={()=>setSearchOpen(open=>!open)} aria-expanded={searchOpen} aria-controls="common-learning-search">검색 {searchOpen?'접기':'펼치기'}</button>
     {bodyView?<div className={styles.fontControls} role="group" aria-label="본문 글자 크기"><button type="button" aria-label="글자 작게" disabled={fontSize===17} onClick={()=>changeFont(fontSize-2)}>가−</button><span aria-live="polite">{fontSize}</span><button type="button" aria-label="글자 크게" disabled={fontSize===25} onClick={()=>changeFont(fontSize+2)}>가+</button></div>:null}
    </div>
   </div>
   <div className={styles.searchPanel} id="common-learning-search" hidden={!searchOpen}>
    <form className={styles.search} onSubmit={find} role="search" aria-label="공통학습목표 검색">
     <input aria-label="멘트 검색어" placeholder="핵심 단어로 검색하세요." type="search" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)}/>
     <select aria-label="멘트 글 종류" value={draftKind} onChange={e=>setDraftKind(e.target.value)}><option value="">전체 유형</option>{STAGE_MENT_KINDS.map((k:string)=><option key={k}>{k}</option>)}</select>
     <select aria-label="멘트 수강생 눈높이" value={draftAudience} onChange={e=>setDraftAudience(e.target.value)}><option value="">전체 대상</option>{STAGE_MENT_AUDIENCES.map((a:string)=><option key={a} value={a}>{stageMentAudienceLabel(a)}</option>)}</select><button type="submit">검색</button>
    </form>
   </div>
  </div>
  <ErrorNote message={index.error} retry={index.reload}/>{index.loading?<Loading>자료를 불러오고 있어요.</Loading>:null}
  {data?<>
   {brokenRoom||brokenSection?<section className={styles.empty} role="alert"><h2>목차 위치를 확인해 주세요.</h2><Link prefetch={false} className={styles.pillLink} href={stageMentHref()}>처음</Link></section>
    :searching?<section><div className={styles.sectionHeading}><div><span>{chapter?.title||'전체 주제'}</span><h2>{search.data?`${search.data.total}개 글`:'검색 중'}</h2></div><Link prefetch={false} className={styles.pillLink} href={stageMentHref({room:chapter?.id})}>검색 지우기</Link></div><ErrorNote message={search.error} retry={search.reload}/>{search.loading?<Loading/>:search.data?<>
     {!search.data.rows.length?<p className={styles.empty}>일치하는 글이 없어요.</p>:<ol className={styles.entryList}>{search.data.rows.map(e=><li key={e.id}><EntryLink entry={e} location={e.chapterTitle+' / '+e.sectionTitle} href={stageMentHref({room:e.chapter,section:e.section,entry:e.id,q:query,kind,audience,scope:chapter?.id||'all',offset:offset||undefined})}/></li>)}</ol>}
     <nav className={styles.pagination} aria-label="멘트 검색 페이지">{offset>0?<Link prefetch={false} href={stageMentHref({room:chapter?.id,q:query,kind,audience,offset:Math.max(0,offset-30)})}>‹ 이전 30개</Link>:<span/>}<span>{Math.floor(offset/30)+1} / {Math.max(1,Math.ceil(search.data.total/30))}</span>{offset+30<search.data.total?<Link prefetch={false} href={stageMentHref({room:chapter?.id,q:query,kind,audience,offset:offset+30})}>다음 30개 ›</Link>:<span/>}</nav>
    </>:null}</section>
    :params.get('toc')==='all'?<WholeContents index={data}/>
    :room==='0'?<Manual index={data} selected={manual}/>
    :chapter?<>
     <header className={styles.chapterHeader}><h2>{stageMentRoomNumber(chapter.id)} {stageMentRoomTitle(chapter.id,chapter.title)}</h2><span>{entryCount(chapter)}편</span></header>
     <div className={styles.chapterLayout}>
      <aside className={styles.chapterSidebar}><h3>이 방의 목차</h3><ChapterContents chapter={chapter} active={sectionId}/><Link prefetch={false} className={styles.pillLink} href={stageMentHref({toc:'all'})}>전체 목차</Link></aside>
      <div className={styles.chapterBody}>
       <details className={styles.mobileToc} key={chapter.id+(sectionId?'selected':'root')} open={!sectionId}><summary>이 방의 목차 <span>{chapter.sections.length}개</span></summary><ChapterContents chapter={chapter} active={sectionId}/></details>
       {!section?<TopicShelves chapter={chapter}/>:<>
        <div className={styles.sectionRibbon}><b>{section.id}</b><h2>{section.title}</h2><small>{section.entries.length}편</small></div>
        <ErrorNote message={entries.error} retry={entries.reload}/>{entries.loading?<Loading>본문을 불러오고 있어요.</Loading>:entries.data?entryId?selected?<>
         {hasSearch?<Link prefetch={false} className={styles.searchReturn} href={searchHref}>‹ 검색 결과</Link>:null}
         <Reading key={selected.id} entry={selected} chapter={chapter} section={section} returnHref={listHref} previous={entries.data.entries[position-1]} next={entries.data.entries[position+1]}/>
        </>:<p className={styles.empty} role="alert">글을 찾을 수 없어요. <Link prefetch={false} href={listHref}>목록으로</Link></p>:<ol className={styles.entryList}>{entries.data.entries.map(e=><li key={e.id}><EntryLink entry={e} href={stageMentHref({room:chapter.id,section:section.id,entry:e.id})}/></li>)}</ol>:null}
       </>}
      </div>
     </div>
    </>:<Rooms index={data}/>}
   <footer className={styles.footer}>{data.source.title} · {data.source.publisher}</footer>
  </>:null}
 </section>;
}
