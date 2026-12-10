'use client';
import {appPath,appStorage} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {CONTEST_TAG,isCase,type PlazaPost,type PostList} from '../../lib/community';
import {imageSource} from '../../lib/activity-photo';
import {ErrorNote,Loading,Modal} from '../Ui';
import ClassicContact from '../presentation/ClassicContact';
import ClassicPlazaHeader from '../presentation/ClassicPlazaHeader';
import PostDetail,{ActionIcon,Avatar,elapsed} from './PostDetail';
import PostEditor from './PostEditor';
import StoryEvents from './StoryEvents';
import {useNoticeOpened,useNotices} from '../home/NoticeProvider';
import {takeEntry,type CaseDraftData} from '../../lib/entry-handoff';
const sections=[['story','성공 사례','사례'],['evangelism','전도부 게시판','전도부'],['questions','질문하기','질문'],['bugs','불편신고','불편신고'],['yard','사용 소감 및 건의 사항','소감'],['contest','사용 소감 및 건의 사항','소감'],['all','전체 글','']] as const;
let lastStoryCategory:{token:string;category:string}|null=null;
const feedTypes:Record<string,{icon:string;color:string;label:string;guide:string}>={
 '만남자랑':{icon:'🤝',color:'c-brag',label:'만남 사진 자랑하기',guide:''},
 '사례':{icon:'🎯',color:'c-case',label:'성공 사례',guide:'전도하며 열매 맺은 성공 사례 — 어떻게 섭외하고, 어떤 흐름으로 센터까지 인도했는지 나누면 다음 교사의 길잡이가 돼요.'},
 '소감':{icon:'💬',color:'c-case',label:'사용 소감 및 건의 사항',guide:'교사광장을 써 보니 좋았던 점, 도움이 된 순간을 나눠 주세요. 바라는 점·불편한 점도 함께 적어 주시면 더 좋게 고쳐 갈게요.'},
 '불편신고':{icon:'🛠️',color:'c-bug',label:'건의 사항',guide:'어플을 쓰다 불편하거나 안 되는 점을 알려 주세요. 어떤 화면에서 무엇을 했는지 적어 주시면 빨리 고칠 수 있어요.'},
 '질문':{icon:'🙋',color:'c-q',label:'질문하기',guide:'궁금한 점을 묻고 선배 교사들의 답을 들어봐요. (어플이 불편한 점은 불편신고에)'},
 '전도부':{icon:'📣',color:'c-ad',label:'전도부',guide:''},
 '':{icon:'📌',color:'c-all',label:'모든 이야기',guide:'교사들이 올린 모든 이야기를 한곳에서 볼 수 있어요.'}
};
function PostCard({post,onOpen}:{post:PlazaPost;onOpen:()=>void}){
 const notices=useNotices(),kind=isCase(post.category)?'story':post.category==='전도부'?'board':'etc';
 const category=feedTypes[kind==='story'?'사례':post.category];
 const badge=post.title.startsWith(CONTEST_TAG)?{icon:'🏷️',color:'c-contest',label:'이름 공모'}:category;
 return <button type="button" className={'pz-row '+(category?.color||'')} onClick={onOpen}>
  <span className="pz-row-main">
   <span className="pz-row-top">
    {badge?<span className={'pz-cat '+badge.color}>{badge.icon} {badge.label}</span>:null}
    {!post.isMine&&notices.isNew(kind,post.createdAt)?<span className="pz-new">NEW</span>:null}
    <span className="pz-ago">{elapsed(post.createdAt)}</span>
   </span>
   <span className="pz-title">{post.title}</span><span className="pz-sum">{post.summary}</span>
   <span className="pz-row-foot">
    <span className="pz-who"><Avatar name={post.name} tiny/><span><b>{post.name}</b>{post.region&&kind!=='board'?' · '+post.region:''}</span></span>
    <span className="pz-cnt"><span className={post.liked?'on':''} aria-label={'공감 '+post.likeCount}><ActionIcon like/>{post.likeCount}</span><span aria-label={'댓글 '+post.commentCount}><ActionIcon/>{post.commentCount}</span></span>
   </span>
  </span>
  {post.thumb?<img className="pz-thumb" src={appPath(imageSource(post.thumb))} loading="lazy" alt=""/>:null}
 </button>;
}
export default function Community({embeddedSection,hideFeed=false}:{embeddedSection?:'evangelism';hideFeed?:boolean}){
 const [legacyFeedbackOpen,setLegacyFeedbackOpen]=useState(false);
 const {access,session}=useMember(),router=useRouter(),params=useSearchParams(),requestedSection=embeddedSection||params.get('section')||'story';
 const raw=requestedSection==='contest'&&legacyFeedbackOpen?'yard':requestedSection;
 const section=sections.find(s=>s[0]===raw)||sections[0],requestedPost=embeddedSection?'':params.get('post')||'';
 useEffect(()=>{if(requestedSection!=='contest')setLegacyFeedbackOpen(false);},[requestedSection]);
 const requestedSearch=embeddedSection?'':params.get('q')||'';
 const story=section[0]==='story',board=section[0]==='evangelism',feedback=section[0]==='yard',retiredContest=section[0]==='contest';
 const canWrite=story||feedback||retiredContest||section[0]==='questions'||section[0]==='bugs'||board&&access.isAdmin;
 const incomingCase=!embeddedSection&&story&&params.get('compose')==='case';
 const [postId,setPostId]=useState(requestedPost),[storyCategory,setStoryCategory]=useState(()=>{
  if(!story)return '만남자랑';
  if(requestedSearch)return '사례';
  return lastStoryCategory?.token===session.token?lastStoryCategory.category:'만남자랑';
 }),[completed,setCompleted]=useState<{id:string;kind:string}|null>(null);
 const [caseDraft,setCaseDraft]=useState<CaseDraftData|null>(null);
 useEffect(()=>{
  if(!incomingCase)return;
  const address=new URL(window.location.href);
  if(address.searchParams.get('compose')!=='case')return;
  const draft=takeEntry('caseDraft',session.token);
  address.searchParams.delete('compose');
  // 작성창이 브라우저 뒤로 칸을 만들기 전에 목록 주소를 되돌린다.
  const cleanAddress=address.pathname+address.search+address.hash;
  try{window.history.replaceState(window.history.state,'',cleanAddress);}
  catch{router.replace(cleanAddress,{scroll:false});}
  if(draft)setCaseDraft(draft);
 },[incomingCase,router,session.token]);
 useEffect(()=>{if(requestedPost)setPostId(requestedPost);},[requestedPost]);
 const [feedbackNotice,setFeedbackNotice]=useState<{message:string;error?:boolean;postId?:string}|null>(null);
 useEffect(()=>{
  if(!feedbackNotice)return;
  const timer=window.setTimeout(()=>setFeedbackNotice(null),2600);
  return ()=>window.clearTimeout(timer);
 },[feedbackNotice]);
 const [search,setSearch]=useState(requestedSearch),[keyword,setKeyword]=useState(requestedSearch),[page,setPage]=useState(1),[writing,setWriting]=useState(false),[version,setVersion]=useState(0);
 useEffect(()=>{setSearch(requestedSearch);setKeyword(requestedSearch);setPage(1);},[section[0],requestedSearch]);
 useEffect(()=>{
  if(!story){
   if(!embeddedSection&&lastStoryCategory?.token===session.token)lastStoryCategory=null;
   setStoryCategory('만남자랑');
   setCaseDraft(null);
  }else if(requestedSearch){
   lastStoryCategory={token:session.token,category:'사례'};
   setStoryCategory('사례');
  }
 },[embeddedSection,story,requestedSearch,session.token]);
 const category=story?storyCategory:section[2];
 const queryCategory=keyword&&(feedback||retiredContest)?'':category;
 const showFeed=!hideFeed&&(!retiredContest||!!keyword);
 const listKey=JSON.stringify([section[0],queryCategory,keyword,version]);
 const [loaded,setLoaded]=useState<{key:string;rows:PlazaPost[];hot:PlazaPost[];total:number}>({key:'',rows:[],hot:[],total:0});
 const result=useQuery<PostList>('listPlazaPosts',{category:queryCategory,keyword,offset:(page-1)*20,limit:20,viewVersion:version},showFeed);
 useEffect(()=>{if(!result.data)return;const data=result.data;setLoaded(old=>({key:listKey,rows:page===1||old.key!==listKey?data.rows:[...new Map([...old.rows,...data.rows].map(p=>[p.postId,p])).values()],hot:page===1?data.hot||[]:old.hot,total:data.total}));},[result.data,listKey,page]);
 const current=loaded.key===listKey?loaded:{rows:[],hot:[],total:result.data?.total||0};
 useNoticeOpened(section[0]==='story'?'story':section[0]==='evangelism'?'board':'etc',!!result.data&&!result.error&&page===1&&!keyword);
 function open(id:string){
  setPostId(id);
  setFeedbackNotice(current=>current?.postId?null:current);
 }
 const baseParams=new URLSearchParams(params.toString());baseParams.delete('post');if(baseParams.get('compose')==='case')baseParams.delete('compose');const base='/community'+(baseParams.size?'?'+baseParams.toString():'');const openParams=new URLSearchParams(baseParams);openParams.set('post',postId);const address=embeddedSection?undefined:{base,open:'/community?'+openParams.toString()};
 function tab(value:string){
  if(value===section[0])return;
  setPostId('');setSearch('');setKeyword('');setPage(1);setWriting(false);
  try{appStorage(localStorage).setItem('pz_etc',value==='questions'?'질문':value==='bugs'?'불편신고':value);}catch{}
  if(retiredContest&&value==='yard'){setLegacyFeedbackOpen(true);return;}
  router.push('/community?section='+value,{scroll:false});
 }
 function changed(){setPage(1);setVersion(v=>v+1);}
 const updatePostActivity=useCallback(({postId,liked,likeCount,commentCount}:PlazaPost)=>{
  function update(post:PlazaPost){
   if(post.postId!==postId || (post.liked===liked && post.likeCount===likeCount && post.commentCount===commentCount))return post;
   return {...post,liked,likeCount,commentCount};
  }
  setLoaded(old=>{
   const rows=old.rows.map(update),hot=old.hot.map(update);
   if(rows.every((post,index)=>post===old.rows[index])&&hot.every((post,index)=>post===old.hot[index]))return old;
   return {...old,rows,hot};
  });
 },[]);
 function startWriting(){
  if(board&&!canWrite){setFeedbackNotice({message:'전도부 게시판은 전도부(관리자)만 쓸 수 있어요.',error:true});return;}
  setWriting(true);
 }
 function published(id:string){
  setWriting(false);
  setCaseDraft(null);
  changed();
  if(story){
   setCompleted({id,kind:caseDraft?'사례':category});
   return;
  }
  open(id);
  if(board)setFeedbackNotice({message:'교사광장에 글을 올렸어요!',postId:id});
 }
 function submitSearch(){
  const term=search.trim();
  if(story&&term)selectStoryCategory('사례');
  setKeyword(term);
  setPage(1);
 }
 function selectStoryCategory(category:string){
  lastStoryCategory={token:session.token,category};
  setStoryCategory(category);
 }
 const feed=feedTypes[category]||feedTypes[''];
 const [desktop,setDesktop]=useState(false),[expandedList,setExpandedList]=useState('');
 useEffect(()=>{
  const media=window.matchMedia('(min-width:1024px)');
  function resize(){setDesktop(media.matches);}
  resize();media.addEventListener('change',resize);
  return ()=>media.removeEventListener('change',resize);
 },[]);
 const initialRows=board?5:desktop?12:8,expanded=expandedList===listKey;
 const displayed=expanded?current.rows:current.rows.slice(0,initialRows);
 let emptyMessage;
 if(board) emptyMessage=<><i aria-hidden="true">📣</i>아직 올라온 글이 없어요.</>;
 else if(category==='만남자랑'&&!keyword) {
  emptyMessage=<><i aria-hidden="true">🤝</i>아직 올라온 만남 사진 자랑이 없어요.<br/>첫 번째로 자랑해 주세요!</>;
 } else if(category||keyword) emptyMessage=<><i aria-hidden="true">🔍</i>조건에 맞는 이야기가 없어요.</>;
 else emptyMessage=<><i aria-hidden="true">✏️</i>아직 올라온 이야기가 없어요.<br/>전도하며 겪은 사례와 사연을 나눠주세요!</>;
 const content=<>
  {!embeddedSection?<ClassicPlazaHeader title={story?'자랑':board?'일정·광고':'자랑'} search={search} onSearch={value=>{setSearch(value);if(!value){setKeyword('');setPage(1);}}} onSubmit={submitSearch}/>:null}
  {!hideFeed?<div className={embeddedSection?'classic-embedded-feed':'pz-wrap'}>
   {!embeddedSection?<nav className="pz-pages l2" aria-label="자랑 메뉴"><button className={'pz-pg pg-story'+(story?' on':'')} onClick={()=>tab('story')} aria-pressed={story}>🍇 열매 나눔</button><button className={'pz-pg pg-etc'+(feedback||retiredContest?' on':'')} onClick={()=>tab('yard')} aria-pressed={feedback||retiredContest}>💬 소감·건의</button></nav>:null}
   {retiredContest?<nav className="pz-ftabs pz-etc-tabs" aria-label="이전 게시판"><button type="button" onClick={()=>tab('yard')}>💬 사용 소감 및 건의 사항</button></nav>:feedback?<div className="pz-fb-bar"><span aria-hidden="true" className="pz-fb-ic">🤝</span><span className="pz-fb-tx"><b>함께 만들어가는 교사광장</b><span>좋았던 점은 다른 교사에게 힘이 되고, 바라는 점은 더 좋은 교사광장이 돼요.</span></span><button type="button" onClick={startWriting}>✍️ 남기기</button></div>:!story&&!board?<><nav className="pz-ftabs pz-etc-tabs" aria-label="이전 게시판">{[['questions','질문하기'],['bugs','불편신고']].map(([key,label])=><button key={key} className={section[0]===key?'on':''} aria-pressed={section[0]===key} onClick={()=>tab(key)}>{label}</button>)}</nav></>:null}
   {story?<StoryEvents category={storyCategory} searching={!!keyword} version={version} onSelect={value=>{selectStoryCategory(value);setPage(1);setKeyword('');setSearch('');}} onWrite={()=>setWriting(true)}/>:null}
   {showFeed?<>{!story?<div className={'pz-sec-title '+(keyword?'c-all':feed.color)}><span className="pz-sec-ic">{keyword?'🔍':feed.icon}</span><span className="pz-sec-txt">{keyword?`'${keyword}' 검색 결과`:board?'전도부 자유 게시판':section[0]==='bugs'?'개선·불편 신고':section[0]==='all'?feed.label:section[1]}</span><small>{current.total?current.total+'개':''}</small>{feedback||retiredContest?<ClassicContact part="roster"/>:null}{board&&canWrite?<button className="pz-sec-act" onClick={startWriting}>+ 글쓰기</button>:null}</div>:null}<ErrorNote message={result.error} retry={result.reload}/><div className={board?'pz-box c-ad':'pz-feed'}>
    {!story&&!keyword&&feed.guide?<div className="pz-box"><div className={'pz-guide '+feed.color}><span className="pz-guide-ic">💬</span><span>{feed.guide}</span></div></div>:null}
    {displayed.map(post=><PostCard key={post.postId} post={post} onOpen={()=>open(post.postId)}/>)}{result.loading?<Loading/>:!result.error&&!current.rows.length?<div className="pz-empty">{emptyMessage}</div>:null}{current.total>initialRows?<button type="button" className="pz-more" disabled={result.loading} onClick={()=>{
      if(!expanded)setExpandedList(listKey);
      else if(current.rows.length<current.total)setPage(p=>p+1);
      else setExpandedList('');
    }}>{!expanded?`더보기 (${current.total-initialRows}개 더) ›`:current.rows.length<current.total?'더보기 ›':'접기 ︿'}</button>:null}</div></>:null}
  </div>:null}
  {completed?<Modal title={completed.kind==='만남자랑'?'🤝 만남 사진 자랑 완료!':'✍️ 사례 올리기 완료!'} variant="plaza" onClose={()=>setCompleted(null)}><div className="pz-ov-body pz-after"><div className="pz-after-ic">{completed.kind==='만남자랑'?'🎉':'☕'}</div><b>{completed.kind==='만남자랑'?'생생한 만남 이야기, 고마워요!':'소중한 사례, 고마워요!'}</b><p>오늘 한 일을 <b>내 활동 기록</b>에도 남겨 주세요.<br/>기록이 쌓여야 단계향상 피드백·피드백방에서 함께 도와드릴 수 있어요.</p><button className="pz-after-go" onClick={()=>router.push('/activities?new=1')}>📝 내 활동 기록 남기러 가기</button><button className="pz-after-see" onClick={()=>{open(completed.id);setCompleted(null);}}>올린 글 보기</button></div></Modal>:null}
  {canWrite||board?<button className="pz-fab" onClick={startWriting}>✍️ 글쓰기</button>:null}
  {feedbackNotice&&!feedbackNotice.postId?<div className="classic-app-toast" role={feedbackNotice.error?'alert':'status'} data-error={feedbackNotice.error}>{feedbackNotice.message}</div>:null}
  {postId?<PostDetail key={postId} postId={postId} address={address} onClose={()=>open('')} onChanged={changed} onPostActivity={updatePostActivity}
    publishedNotice={feedbackNotice?.postId===postId?feedbackNotice.message:undefined}
    onDeleted={()=>{open('');setFeedbackNotice({message:'글을 지웠어요.'});}}
    related={current.hot.length?current.hot:current.rows} onOpenRelated={open}/>:null}{writing||caseDraft?<PostEditor category={caseDraft?'사례':category} draft={caseDraft||undefined} fromRoomCase={!!caseDraft} onClose={()=>{setWriting(false);setCaseDraft(null);}} onSaved={published}/>:null}
 </>;
 return embeddedSection?content:<section id="sec-calendar">{content}</section>;
}
