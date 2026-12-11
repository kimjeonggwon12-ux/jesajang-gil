'use client';
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import {useNoticeOpened} from '../home/NoticeProvider';
import {stageMentHref,stageMentText,STAGE_MENT_STEPS,STAGE_MENT_KINDS,STAGE_MENT_AUDIENCES} from '../../../shared/stage-ment.mjs';
import type {MentIndex,MentChapter,MentSection,MentParagraph,MentEntry,MentSearch} from '../../lib/stage-ment';
import styles from './StageMentLibrary.module.css';

function Paragraphs({paragraphs}:{paragraphs:MentParagraph[]}){
 return <>{paragraphs.map((runs,i)=><p key={i}>{runs.map((run,j)=>{
  const text=run.bold?<strong>{run.text}</strong>:run.text;
  return run.mark?<mark key={j}>{text}</mark>:<span key={j}>{text}</span>;
 })}</p>)}</>;
}
function SourcePages({pages}:{pages:number[]}){return <small>원문 {pages.length>1?`${pages[0]}–${pages[pages.length-1]}`:pages[0]}쪽</small>;}
function ChapterContents({chapter,active=''}:{chapter:MentChapter;active?:string}){
 return <nav className={styles.sectionNav} aria-label={`${chapter.title} 소분류 목차`}>
  {chapter.sections.map(section=><Link prefetch={false} key={section.id} href={stageMentHref({room:chapter.id,section:section.id})} aria-current={section.id===active?'page':undefined}>
   <span>{section.id}</span><b>{section.title}</b><small>{section.entries.length}개</small>
  </Link>)}
 </nav>;
}
function WholeContents({index}:{index:MentIndex}){
 return <section className={styles.wholeContents} aria-label="전체 목차">
  <div className={styles.sectionHeading}><div><span>한눈에 보는 목차</span><h2>8개 주제 · {index.stats.sections}개 소분류</h2></div><p>소분류를 누르면 해당 글 목록으로 이동합니다.</p></div>
  <div className={styles.tocGrid}>{index.chapters.map(chapter=><section key={chapter.id}>
   <h3><Link prefetch={false} href={stageMentHref({room:chapter.id})}>{chapter.id.padStart(2,'0')} {chapter.title}</Link><small>{chapter.sections.reduce((n,s)=>n+s.entries.length,0)}개</small></h3>
   <ChapterContents chapter={chapter}/>
  </section>)}</div>
 </section>;
}
function Manual({index,selected}:{index:MentIndex;selected:string}){
 const active=selected==='contents'?null:index.manual.find(m=>m.id===selected)||index.manual[0];
 return <div className={styles.manualLayout}>
  <nav className={styles.manualNav} aria-label="사용 매뉴얼 목차">
   {index.manual.map(item=><Link key={item.id} prefetch={false} href={stageMentHref({room:'0',manual:item.id})} aria-current={active?.id===item.id?'page':undefined}>{item.title}</Link>)}
   <Link prefetch={false} href={stageMentHref({room:'0',manual:'contents'})} aria-current={!active?'page':undefined}>한눈에 보는 전체 목차</Link>
  </nav>
  {active?<article className={styles.manualArticle} key={active.id}>
   <span className={styles.eyebrow}>00. 사용 매뉴얼</span><h2>{active.title}</h2><SourcePages pages={active.sourcePages}/>
   {active.id==='practice'||active.id==='how-to'?<div className={styles.pattern} aria-label="멘트의 네 단계">{STAGE_MENT_STEPS.map((step:string,i:number)=><span key={step}><b>{i+1}</b>{step}</span>)}</div>:null}
   <div className={styles.manualText}>{active.intro?<Paragraphs paragraphs={active.intro}/>:null}{active.guide?<div className={styles.guideTable} role="table" aria-label="네 단계와 꼬리 질문"><div role="row" className={styles.guideHeader}><b role="columnheader">단계</b><b role="columnheader">하는 일</b><b role="columnheader">다음 질문</b></div>{active.guide.map(row=><div role="row" key={row.key}><b role="cell">{row.key}</b><div role="cell"><Paragraphs paragraphs={row.purpose}/></div><p role="cell">{row.question}</p></div>)}</div>:null}<Paragraphs paragraphs={active.paragraphs}/></div>
   <Link prefetch={false} className={styles.textLink} href={stageMentHref({room:'0',manual:'contents'})}>전체 목차에서 주제 찾기</Link>
  </article>:<WholeContents index={index}/>}
 </div>;
}
function Reading({entry,chapter,section,index,returnHref,previous,next}:{entry:MentEntry;chapter:MentChapter;section:MentSection;index:MentIndex;returnHref:string;previous?:MentEntry;next?:MentEntry}){
 const [practice,setPractice]=useState(false),[revealed,setRevealed]=useState<string[]>([]);
 useEffect(()=>{setPractice(false);setRevealed([]);},[entry.id]);
 return <article className={styles.reading} aria-label={`${entry.id} ${entry.title}`}>
  <div className={styles.readingTop}><Link prefetch={false} href={returnHref}>글 목록으로</Link><SourcePages pages={entry.sourcePages}/></div>
  <div className={styles.titleGroup}><span className={styles.mentId}>{entry.id}</span><h2>{entry.title}</h2></div>
  <div className={styles.tags}><span>{entry.audience}</span><span>{entry.kind}</span></div>
  {entry.context?<p className={styles.context}>{entry.context}</p>:null}
  <div className={styles.readingTools}><p>{chapter.title} <span> / </span> {section.title}</p><button type="button" aria-pressed={practice} onClick={()=>{setPractice(!practice);setRevealed([]);}}>{practice?'원문 전체 읽기':'네 단계로 새김 연습'}</button></div>
  {practice?<p className={styles.practiceNote}><img src={index.art.lamp} alt="" width="28" height="28"/>단계 이름을 보고 내 말로 말한 뒤, 내용을 펼쳐 원문을 확인해 보세요. <b>{revealed.length}/4 확인</b></p>:null}
  <nav className={styles.pattern} aria-label="열기 핵심 근거 결단 순서">{entry.stages.map((step,i)=><button type="button" key={step.key} onClick={()=>document.getElementById('ment-step-'+i)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}><b>{i+1}</b>{step.key}</button>)}</nav>
  <div className={styles.steps}>{entry.stages.map((step,i)=>{
   const visible=!practice||revealed.includes(step.key);
   return <section id={'ment-step-'+i} className={`${styles.step} ${styles['step'+i]}`} key={step.key}>
    <div className={styles.stepLabel}><span>{i+1}</span><h3>{step.key}</h3>{practice?<button type="button" aria-expanded={visible} onClick={()=>setRevealed(keys=>visible?keys.filter(k=>k!==step.key):[...keys,step.key])}>{visible?'내용 접기':`${step.key} 내용 펼치기`}</button>:null}</div>
    {visible?<div className={styles.stepText}><Paragraphs paragraphs={step.paragraphs}/></div>:<p className={styles.hiddenStep}>이 단계에서 전할 말을 먼저 떠올려 보세요.</p>}
   </section>;
  })}</div>
  {entry.references.length?<aside className={styles.references}><h3>말씀 근거</h3>{entry.references.map((ref,i)=><p key={i}>{ref}</p>)}</aside>:null}
  <nav className={styles.previousNext} aria-label="멘트 앞뒤 이동">
   {previous?<Link prefetch={false} href={stageMentHref({room:chapter.id,section:section.id,entry:previous.id})}><small>이전 글 · {previous.id}</small><b>{previous.title}</b></Link>:<span/>}
   {next?<Link prefetch={false} href={stageMentHref({room:chapter.id,section:section.id,entry:next.id})}><small>다음 글 · {next.id}</small><b>{next.title}</b></Link>:<span/>}
  </nav>
 </article>;
}
export default function StageMentLibrary(){
 const params=useSearchParams(),router=useRouter(),room=params.get('room')||'',sectionId=params.get('section')||'',entryId=params.get('entry')||'',query=params.get('q')||'',kind=params.get('kind')||'',audience=params.get('audience')||'',offset=Math.max(0,Number(params.get('offset'))||0);
 const index=useQuery<MentIndex>('getStageMentIndex'),data=index.data;
 const [draft,setDraft]=useState(query),[draftKind,setDraftKind]=useState(kind),[draftAudience,setDraftAudience]=useState(audience);
 useEffect(()=>{setDraft(query);setDraftKind(kind);setDraftAudience(audience);},[query,kind,audience]);
 useNoticeOpened('library',!!data&&!index.error);
 const chapter=data?.chapters.find(c=>c.id===room),section=chapter?.sections.find(s=>s.id===sectionId),searching=!!(query||kind||audience)&&!entryId;
 const entries=useQuery<{entries:MentEntry[]}>('getStageMentEntries',{sectionId},!!section&&!searching);
 const search=useQuery<MentSearch>('getStageMentSearch',{query,chapter:chapter?.id||'',kind,audience,offset,limit:30},searching&&!!data);
 const selected=entries.data?.entries.find(e=>e.id===entryId),position=selected?entries.data!.entries.indexOf(selected):-1;
 const listHref=stageMentHref({room:chapter?.id,section:section?.id}),searchHref=stageMentHref({room:params.get('scope')==='all'?undefined:params.get('scope')||chapter?.id,q:query,kind,audience,offset:offset||undefined});
 function find(event:FormEvent){event.preventDefault();router.push(stageMentHref({room:chapter?.id,q:draft.trim(),kind:draftKind,audience:draftAudience}),{scroll:false});}
 const brokenRoom=room&&room!=='0'&&!chapter,brokenSection=sectionId&&!section;
 return <div className={styles.root}>
  <header className={styles.hero}><div className={styles.heroHeading}>{data?.art.book?<img src={data.art.book} width="42" height="42" alt="계시된 책 스티커"/>:null}<div><span className={styles.eyebrow}>현장에서 찾아 읽는 교사 자료</span><h1>단계향상멘트</h1></div></div><p>주제에서 상황으로, 상황에서 한 편의 멘트로.</p><div className={styles.heroBottom}><span>{data?`${data.stats.entries}개 글 · ${data.stats.sections}개 소분류 · 원문 ${data.source.pages}쪽`:'자료를 준비하고 있어요.'}</span><Link prefetch={false} href={stageMentHref({toc:'all'})}>한눈에 보는 목차</Link></div></header>
  <ErrorNote message={index.error} retry={index.reload}/>{index.loading?<Loading>단계향상멘트를 불러오고 있어요.</Loading>:null}
  {data?<>
   <nav className={styles.breadcrumb} aria-label="단계향상멘트 위치"><Link prefetch={false} href={stageMentHref()}>9개 방</Link>{room==='0'?<><span>/</span><Link prefetch={false} href={stageMentHref({room:'0'})}>사용 매뉴얼</Link></>:null}{chapter?<><span>/</span><Link prefetch={false} href={stageMentHref({room:chapter.id})}>{chapter.title}</Link></>:null}{section?<><span>/</span><Link prefetch={false} href={listHref}>{section.title}</Link></>:null}{entryId?<><span>/</span><strong>{entryId}</strong></>:null}</nav>
   <details className={styles.searchPanel} open={searching}><summary>번호·제목·내용으로 찾기</summary><form className={styles.search} onSubmit={find} role="search" aria-label="단계향상멘트 검색"><label>번호·제목·내용<input aria-label="멘트 검색어" type="search" maxLength={100} placeholder="예: 1-023, 소망, 마음" value={draft} onChange={e=>setDraft(e.target.value)}/></label><label>글 종류<select aria-label="멘트 글 종류" value={draftKind} onChange={e=>setDraftKind(e.target.value)}><option value="">전체 종류</option>{STAGE_MENT_KINDS.map((k:string)=><option key={k}>{k}</option>)}</select></label><label>수강생 눈높이<select aria-label="멘트 수강생 눈높이" value={draftAudience} onChange={e=>setDraftAudience(e.target.value)}><option value="">전체 눈높이</option>{STAGE_MENT_AUDIENCES.map((a:string)=><option key={a}>{a}</option>)}</select></label><button type="submit">{chapter?'이 주제에서 찾기':'전체에서 찾기'}</button></form></details>
   {brokenRoom||brokenSection?<section className={styles.empty} role="alert"><h2>목차 위치를 확인해 주세요.</h2><Link prefetch={false} href={stageMentHref()}>9개 방으로 돌아가기</Link></section>
    :searching?<section className={styles.searchResults}><div className={styles.sectionHeading}><div><span>{chapter?.title||'전체 주제'} 검색</span><h2>{search.data?`${search.data.total}개 글`:'글을 찾고 있어요'}</h2></div><Link prefetch={false} href={stageMentHref({room:chapter?.id})}>검색 조건 지우기</Link></div><ErrorNote message={search.error} retry={search.reload}/>{search.loading?<Loading/>:search.data?<>
     {!search.data.rows.length?<p className={styles.empty}>일치하는 글이 없어요. 번호나 다른 낱말로 찾아보세요.</p>:<ol className={styles.entryList}>{search.data.rows.map(entry=><li key={entry.id}><Link prefetch={false} href={stageMentHref({room:entry.chapter,section:entry.section,entry:entry.id,q:query,kind,audience,scope:chapter?.id||'all',offset:offset||undefined})}><span className={styles.mentId}>{entry.id}</span><div><h3>{entry.title}</h3><p>{entry.chapterTitle} / {entry.sectionTitle}</p><small>{entry.audience} · {entry.kind}</small><p className={styles.preview}>{entry.preview}</p></div><span aria-hidden="true">›</span></Link></li>)}</ol>}
     <nav className={styles.pagination} aria-label="멘트 검색 페이지">{offset>0?<Link prefetch={false} href={stageMentHref({room:chapter?.id,q:query,kind,audience,offset:Math.max(0,offset-30)})}>이전 30개</Link>:<span/>}<span>{Math.floor(offset/30)+1} / {Math.max(1,Math.ceil(search.data.total/30))}</span>{offset+30<search.data.total?<Link prefetch={false} href={stageMentHref({room:chapter?.id,q:query,kind,audience,offset:offset+30})}>다음 30개</Link>:<span/>}</nav>
    </>:null}</section>
    :params.get('toc')==='all'?<WholeContents index={data}/>
    :room==='0'?<Manual index={data} selected={params.get('manual')||'preface'}/>
    :chapter?<>
     <header className={styles.chapterHeader}><span className={styles.eyebrow}>{chapter.id.padStart(2,'0')}. 주제방</span><h2>{chapter.title}</h2>{chapter.goal?<p>{chapter.goal}</p>:null}{chapter.sourceTitle&&chapter.sourceTitle!==chapter.title?<small>원문 제{chapter.id}장 · {chapter.sourceTitle}</small>:null}</header>
     <div className={styles.chapterLayout}><aside className={styles.chapterSidebar}><h3>이 방의 목차</h3><ChapterContents chapter={chapter} active={sectionId}/><Link prefetch={false} className={styles.textLink} href={stageMentHref({toc:'all'})}>전체 목차 보기</Link></aside>
      <div className={styles.chapterBody}>{!section?<section className={styles.roomIntro}><h3>소분류를 선택해 주세요.</h3><p>각 글에서 고유번호와 수강생 눈높이를 확인할 수 있습니다.</p><div className={styles.pattern}>{STAGE_MENT_STEPS.map((s:string,i:number)=><span key={s}><b>{i+1}</b>{s}</span>)}</div><p>열기로 시작하고, 핵심을 잡고, 근거로 확인하고, 결단으로 이어갑니다.</p></section>:<>
       <div className={styles.sectionRibbon}><b>{section.id}</b><h2>{section.title}</h2><small>{section.entries.length}개 글</small></div><ErrorNote message={entries.error} retry={entries.reload}/>{entries.loading?<Loading>멘트 원문을 불러오고 있어요.</Loading>:entries.data?entryId?selected?<>{query||kind||audience?<Link prefetch={false} className={styles.textLink} href={searchHref}>검색 결과로 돌아가기</Link>:null}<Reading key={selected.id} entry={selected} chapter={chapter} section={section} index={data} returnHref={listHref} previous={entries.data.entries[position-1]} next={entries.data.entries[position+1]}/></>:<p className={styles.empty} role="alert">이 소분류에서 글을 찾을 수 없어요. <Link prefetch={false} href={listHref}>목록으로 돌아가기</Link></p>:<ol className={styles.entryList}>{entries.data.entries.map(entry=><li key={entry.id}><Link prefetch={false} href={stageMentHref({room:chapter.id,section:section.id,entry:entry.id})}><span className={styles.mentId}>{entry.id}</span><div><h3>{entry.title}</h3><small>{entry.audience} · {entry.kind}</small><p className={styles.preview}>{stageMentText(entry.stages[0].paragraphs).slice(0,120)}</p></div><span aria-hidden="true">›</span></Link></li>)}</ol>:null}
      </>}</div>
     </div>
    </>:<>
     <nav className={styles.grid} aria-label="단계향상멘트 9개 방">
      <Link prefetch={false} className={styles.manualCard} href={stageMentHref({room:'0'})}><span className={styles.roomNumber}>00</span><h2>사용 매뉴얼</h2><p>머리말 · 보는 방법 · 유의 사항</p><small>이 책을 펼치기 전에</small></Link>
      {data.chapters.map(c=><Link prefetch={false} key={c.id} href={stageMentHref({room:c.id})}><span className={styles.roomNumber}>{c.id.padStart(2,'0')}</span><h2>{c.title}</h2><p>{c.sections.length}개 소분류</p><small>{c.sections.reduce((n,s)=>n+s.entries.length,0)}개 글</small></Link>)}
     </nav><div className={styles.gridNote}><p><strong>번호로 찾고, 네 단계로 익힙니다.</strong> 예: 1-023 = 제1장 23번째 글</p><div className={styles.pattern}>{STAGE_MENT_STEPS.map((s:string,i:number)=><span key={s}><b>{i+1}</b>{s}</span>)}</div></div>
    </>}
   <footer className={styles.footer}>{data.source.title} · {data.source.publisher}<span>원문의 고유번호·분류·본문을 유지한 읽기 자료</span></footer>
  </>:null}
 </div>;
}
