'use client';
import {appStorage} from '../../../shared/app-path.mjs';
import dynamic from 'next/dynamic';
import {useRouter,useSearchParams} from 'next/navigation';
import ClassicSectionHeader from '../presentation/ClassicSectionHeader';
import ClassicContact from '../presentation/ClassicContact';
import {useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import {COURSE_TABS} from '../../lib/learning-content.mjs';
import {groupCourses,type Course,type Video,type Lecture,type Requests} from '../../lib/learning';
import ProtectedLibrary from './ProtectedLibrary';
import libraryStyles from './Library.module.css';
import {useNoticeOpened} from '../home/NoticeProvider';
import BookContent from './BookContent';
import Gospel from './Gospel';
import LibraryRequests,{BookRequestForm} from './LibraryRequests';
import Lectures from './Lectures';
import {VideoCatalog,LibrarySearchResults} from './VideoCatalog';
import {useLearningJobs} from './LearningJobs';
import {useLearningTask} from './useLearningTask';
const VideoForm=dynamic(()=>import('./VideoForm'),{ssr:false}),LectureForm=dynamic(()=>import('./LectureForm'),{ssr:false}),VideoPlayer=dynamic(()=>import('./VideoPlayer'),{ssr:false});
const StageMentLibrary=dynamic(()=>import('./StageMentLibrary'),{loading:()=> <Loading/>});
const GOSPEL_MENU_SEEN_KEY='nw_seen_gospel';
function gospelMenuIsNew(){
 const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
 try{return today<='2026-12-31'&&!appStorage(localStorage).getItem(GOSPEL_MENU_SEEN_KEY);}catch{return false;}
}
export default function Library(){const router=useRouter(),params=useSearchParams(),stageRoute=params.get('view')==='stage';const [materialTab,setMaterialTab]=useState('summary');const {request,access,session}=useMember(),task=useLearningTask(),jobs=useLearningJobs(),[mode,setMode]=useState(stageRoute?'stage':'book'),[q,setQ]=useState(''),[category,setCategory]=useState('교사소양'),[part,setPart]=useState(''),[expanded,setExpanded]=useState(''),[lecturesSeen,setLecturesSeen]=useState(false),[videosSeen,setVideosSeen]=useState(false),[requestsSeen,setRequestsSeen]=useState(false),[lectureOpen,setLectureOpen]=useState(''),[editor,setEditor]=useState<{kind:'video';video:Video|null;asRequest:boolean}|{kind:'book'}|{kind:'lecture';lecture:Lecture|null}|null>(null),[player,setPlayer]=useState<{video:Video;lecture?:Lecture;index:number}|null>(null),[del,setDel]=useState(''),firstCategory=useRef(false),scrollTarget=useRef('');
 const [relatedCourse,setRelatedCourse]=useState(false);
 useEffect(()=>{setMode(current=>stageRoute?'stage':current==='stage'?'book':current);},[stageRoute]);
 const [gospelMenuNew,setGospelMenuNew]=useState(false);
 useEffect(()=>{setGospelMenuNew(gospelMenuIsNew());},[]);
 useEffect(()=>{
  if(mode!=='gospel')return;
  try{appStorage(localStorage).setItem(GOSPEL_MENU_SEEN_KEY,'1');}catch{}
 },[mode]);
 const courses=useQuery<{rows:Course[]}>('getCourseList',{},mode!=='stage'),videos=useQuery<{videos:Video[]}>('getVideos',{},videosSeen||!!q.trim()||mode==='video'||mode==='lecture'||editor?.kind==='lecture'||editor?.kind==='video'),reqs=useQuery<Requests>('getVideoRequests',requestsSeen?{reviewMatches:true}:{},requestsSeen||access.isAdmin||mode==='request'||mode==='video'),lectures=useQuery<{lectures:Lecture[];approver:boolean}>('getLectures',{},lecturesSeen||mode==='lecture');
 useNoticeOpened('library',!!courses.data&&!courses.error);
 const units=courses.data?.rows||[],allVideos=videos.data?.videos||[],approver=reqs.data?.isApprover===true||lectures.data?.approver===true,pending=reqs.data?[...reqs.data.requests,...reqs.data.wishes].filter(r=>r.status==='신청').length:0;
 useEffect(()=>{if(firstCategory.current||!courses.data)return;firstCategory.current=true;const first=COURSE_TABS.find(t=>courses.data!.rows.some(c=>c.category===t.category));if(first)setCategory(first.category);},[courses.data]);
 const visibleUnits=mode==='book'&&!q.trim()?units.filter(unit=>unit.category===category):[];
 const books=groupCourses(visibleUnits);
 function switchMode(next:string){
  if(next==='stage'&&!stageRoute)router.push('/library?view=stage',{scroll:false});
  else if(next!=='stage'&&stageRoute)router.push('/library',{scroll:false});
  setGospelMenuNew(gospelMenuIsNew());
  setMode(next);setQ('');setDel('');setRelatedCourse(false);task.setNotice('');task.setError('');
  if(next==='video'){
   setVideosSeen(true);
   if(videos.data)videos.reload();
  }
  if(next==='lecture'){setLecturesSeen(true);setVideosSeen(true);}
  if(next==='request'){
   setRequestsSeen(true);
   if(mode!=='request'&&requestsSeen)reqs.reload();
  }
 }
 function removeVideo(v:Video) {
  if(del!==v.id){setDel(v.id);return;}
  void task.run(async()=>{
   await request('deleteVideo',{id:v.id});
   if(task.alive.current){setDel('');videos.reload();lectures.reload();task.setNotice('영상을 삭제했어요.');}
  });
 }
 const controls={approver,busy:task.busy,deleting:del,onPlay:(video:Video)=>setPlayer({video,index:0}),
  onEdit:(video:Video)=>setEditor({kind:'video',video,asRequest:false}),onRemove:removeVideo};
 function openUnit(unit:Course) {
  setGospelMenuNew(gospelMenuIsNew());
  scrollTarget.current=unit.courseId;
  setQ('');setMode('book');setCategory(unit.category);setExpanded(unit.courseId);
 }
 useEffect(()=>{
  if(mode!=='book'||q||!scrollTarget.current||scrollTarget.current!==expanded)return;
  document.getElementById('library-unit-'+expanded)?.scrollIntoView({block:'start'});
  scrollTarget.current='';
 },[mode,q,expanded,category]);
 function showPart(value:string) {
  setPart(value);setDel('');(document.getElementById('main-content')||document.scrollingElement)?.scrollTo(0,0);
 }
 const busyJobs=Object.values(jobs.jobs).filter(j=>j.running||j.error);
 return <section id="sec-textbook" className="app-section active"><ClassicSectionHeader title="교재와 영상"/><ProtectedLibrary watermarkEnabled={mode!=='stage'}><nav className={'l2 fit tb-mode '+libraryStyles.menu} aria-label="자료 메뉴">{[['gospel','필수6과'],['stage','공통학습목표'],['book','교재'],['video','영상'],['request','신청']].map(([k,label])=><button type="button" className={mode===k?'on':''} aria-pressed={mode===k} key={k} onClick={()=>switchMode(k)}>{label}{k==='gospel'&&gospelMenuNew?<b className="nw">NEW</b>:null}{k==='request'&&approver&&pending?<b className="l2-badge">{pending}</b>:null}</button>)}</nav>{mode!=='stage'?<><div className="tb-search"><svg className="tb-s-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" enterKeyHint="search" autoComplete="off" lang="ko" onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur();}} aria-label="교재·영상·내용 검색" value={q} placeholder="교재·영상·내용 검색 (예: 비유, 상담, 계시록)" onChange={e=>{setQ(e.target.value);setDel('');if(e.target.value.trim())setVideosSeen(true);}}/>{q?<button className="tb-s-x" aria-label="검색어 지우기" onClick={()=>{setQ('');setDel('');}}>✕</button>:null}</div><p className="tb-s-hint">제목을 몰라도 돼요. <b>교재 본문</b>과 <b>영상 속 내용</b>에 들어 있는 낱말까지 찾아 줘요.</p></>:null}{mode!=='stage'?<ClassicContact part="edu"/>:null}{mode!=='lecture'&&mode!=='stage'?<div className="pz-case-banner tb-ev-banner"><div className="pz-cb-main"><div className="pz-cb-eye"><b>EVENT</b>교재·영상 추천하면 커피 쿠폰!</div><div className="pz-cb-t">좋은 교재·영상,<br/><span>함께 보면</span> 더 좋아요</div><div className="pz-cb-s">도움이 된 교재나 영상을 추천해 <b>게시를 요청</b>해 주세요. 교육부·전도부가 확인해 올리고, 추천해 주신 분께 <b>☕ 커피 쿠폰</b>을 드려요.</div>{mode!=='request'?<button type="button" className="pz-cb-btn" onClick={()=>switchMode('request')}>📚 추천하고 쿠폰 받기</button>:null}<span className="pz-cb-art" aria-hidden="true"><i>☕</i><b>COUPON</b><small>추천 감사</small></span></div></div>:null}<ErrorNote message={task.error}/>{task.notice?<p role="status">{task.notice}</p>:null}{busyJobs.map((j,i)=><p role="status" key={i}>{j.title} · {j.running?j.message:j.error}</p>)}
 {mode==='stage'?<StageMentLibrary/>:null}
 {(mode==='gospel'||relatedCourse)&&!q.trim()?<div hidden={mode!=='gospel'}><Gospel openCourse={id=>{const unit=units.find(unit=>unit.courseId===id);if(!unit)return false;setRelatedCourse(true);openUnit(unit);return true;}} showGospel={()=>{setMode('gospel');setQ('');setRelatedCourse(false);}}/></div>:null}
 {q.trim()?<><ErrorNote message={courses.error} retry={courses.reload}/><ErrorNote message={videos.error} retry={videos.reload}/>
  <LibrarySearchResults query={q} units={units} videos={allVideos} booksLoading={courses.loading} videosLoading={videos.loading}
   failed={!!(courses.error||videos.error)} onUnit={openUnit} controls={controls}/></>:null}
 <div hidden={!!q.trim()||mode!=='book'}>
  <nav id="tbCats" className="l3" aria-label="교재 분류">
   {COURSE_TABS.map(t=><button key={t.key} className={'study-tab-btn'+(category===t.category?' on':'')} aria-pressed={category===t.category} onClick={()=>setCategory(t.category)}>{t.label}</button>)}
  </nav>
  <div className="classic-textbook-list"><ErrorNote message={courses.error} retry={courses.reload}/>
   {courses.loading?<Loading/>:books.length?<><p className="classic-course-hint">{access.name}님 ({access.roster?.memberId||session.account.memberId}) · 교재를 눌러 내용을 확인하세요 · 전체 {visibleUnits.length}단원</p>
    {books.map(group=><section className="classic-course-group" key={group.courseName}>
     <h2>{group.courseName} <small>({group.units.length}단원)</small></h2>
     {group.units.map(unit=><section className="classic-unit" key={unit.courseId}>
      <button id={'library-unit-'+unit.courseId} aria-expanded={expanded===unit.courseId} onClick={()=>setExpanded(expanded===unit.courseId?'':unit.courseId)}>
       <span className="classic-unit-number">{unit.order}</span><span className="classic-unit-name">{unit.unitName}</span><span className="classic-unit-arrow" aria-hidden="true">›</span>
      </button>
      {expanded===unit.courseId&&<div className="classic-unit-body"><p>예상 소요시간 약 {unit.minutes||'-'}분</p>
       <article><BookContent text={unit.content}/></article>
      </div>}
     </section>)}
    </section>)}</>:!courses.error&&<div className="classic-book-empty"><div aria-hidden="true">🚧</div>
      <strong>{COURSE_TABS.find(t=>t.category===category)?.label||category} 교재 준비 중입니다</strong><p>교재가 등록되면 이곳에 자동으로 표시됩니다.</p>
    </div>}
  </div>
 </div>
 {!q.trim()&&mode==='video'?<><ErrorNote message={videos.error} retry={videos.reload}/><ErrorNote message={reqs.error} retry={reqs.reload}/>
  {videos.loading?<Loading/>:videos.data?<VideoCatalog videos={allVideos} part={part} onPart={showPart} controls={controls}
    onNew={()=>setEditor({kind:'video',video:null,asRequest:false})}/>:null}</>:null}
 <div hidden={!!q.trim()||mode!=='request'}><LibraryRequests data={reqs.data} loading={reqs.loading} error={reqs.error} reload={reqs.reload} onBook={()=>setEditor({kind:'book'})} onVideo={()=>setEditor({kind:'video',video:null,asRequest:true})} onApproved={videos.reload}/></div>
 <div hidden={!!q.trim()||mode!=='lecture'}><ErrorNote message={lectures.error} retry={lectures.reload}/><ErrorNote message={videos.error} retry={videos.reload}/>{lectures.loading?<Loading/>:lectures.data?<Lectures list={lectures.data?.lectures||[]} approver={lectures.data?.approver===true} open={lectureOpen} setOpen={setLectureOpen} onPlay={(l,index)=>setPlayer({video:l.lessons[index],lecture:l,index})} onEdit={l=>setEditor({kind:'lecture',lecture:l})} onDeleted={lectures.reload}/>:null}</div>
 </ProtectedLibrary>
 {editor?.kind==='book'?<BookRequestForm onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);reqs.reload();task.setNotice('교재를 신청했어요.');}}/>:editor?.kind==='video'?<VideoForm video={editor.video} asRequest={editor.asRequest} part={part} videos={allVideos} requests={reqs.data?.requests||[]} onClose={()=>setEditor(null)} onSaved={(v,changed)=>{const isRequest=editor.asRequest;setEditor(null);reqs.reload();if(!isRequest){videos.reload();lectures.reload();if(part&&!v.part.split(',').includes(part))setPart(v.part.split(',')[0]);}task.setNotice(isRequest?'신청했어요. 승인되면 영상 목록에 올라가요.':'영상을 저장했어요.');}}/>:editor?.kind==='lecture'?videos.loading?<><Loading>강좌 편집에 사용할 영상을 불러오고 있어요.</Loading><button onClick={()=>setEditor(null)}>편집 취소</button></>:videos.error?<><ErrorNote message={videos.error} retry={videos.reload}/><button onClick={()=>setEditor(null)}>편집 취소</button></>:<LectureForm lecture={editor.lecture} videos={allVideos} onClose={()=>setEditor(null)} onSaved={id=>{setEditor(null);setLectureOpen(id);lectures.reload();task.setNotice('강좌를 저장했어요.');}}/>:null}
 {player?<VideoPlayer tab={materialTab} selectTab={setMaterialTab} key={`${player.lecture?.lectureId||'video'}:${player.video.id}`} {...player} onClose={()=>{setPlayer(null);if(player.lecture)lectures.reload();}} onStep={index=>setPlayer(old=>old?.lecture?{video:old.lecture.lessons[index],lecture:old.lecture,index}:old)} onProgress={(id,progress)=>setPlayer(old=>{if(!old?.lecture)return old;const lessons=old.lecture.lessons.map(x=>x.id===id?{...x,...progress}:x),doneCount=lessons.filter(x=>x.completed).length;return {...old,video:lessons[old.index],lecture:{...old.lecture,lessons,doneCount,completed:doneCount===lessons.length,started:true}};})}/>:null}</section>;
}
