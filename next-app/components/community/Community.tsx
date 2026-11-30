'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {isCase,type MonthlyData,type PlazaPost,type PostList} from '../../lib/community';
import {imageSource} from '../../lib/activity-photo';
import {ErrorNote,Loading,Modal} from '../Ui';
import ClassicContact from '../presentation/ClassicContact';
import ClassicPlazaHeader from '../presentation/ClassicPlazaHeader';
import PostDetail from './PostDetail';
import PostEditor from './PostEditor';
import {useNoticeOpened,useNotices} from '../home/NoticeProvider';
const sections=[['story','성공 사례','사례'],['evangelism','전도부 게시판','전도부'],['questions','질문','질문'],['bugs','불편신고','불편신고'],['yard','교사 마당','마당'],['all','전체 글','']] as const;
function PostCard({post,onOpen}:{post:PlazaPost;onOpen:()=>void}){const notices=useNotices(),kind=isCase(post.category)?'story':post.category==='전도부'?'board':'etc';return <button type="button" className={'pz-row '+(kind==='story'?'c-hot':kind==='board'?'c-ad':'c-all')} onClick={onOpen}><span className="pz-row-main"><span className="pz-row-top"><span className="pz-cat">{isCase(post.category)?'🎯성공 사례':post.category}</span>{!post.isMine&&notices.isNew(kind,post.createdAt)?<span className="pz-new">NEW</span>:null}<span className="pz-ago">{post.createdAt.slice(0,10)}</span></span><span className="pz-title">{post.title}</span><span className="pz-sum">{post.summary}</span><span className="pz-row-foot"><span className="pz-who"><span className="pz-ava xs">{post.name.charAt(0)}</span><span><b>{post.name}</b>{post.region?' · '+post.region:''}</span></span><span className="pz-cnt"><span className={post.liked?'on':''}>♡ {post.likeCount}</span><span>♧ {post.commentCount}</span></span></span></span>{post.thumb?<img className="pz-thumb" src={imageSource(post.thumb)} loading="lazy" alt=""/>:null}</button>;}
function HotCases({onOpen,version}:{onOpen:(id:string)=>void;version:number}){
 const [open,setOpen]=useState(false),month=new Date(Date.now()+9*3600000).toISOString().slice(0,7),result=useQuery<MonthlyData>('getPlazaMonthly',{month,viewVersion:version});
 const rows=(result.data?.popular||[]).filter(p=>isCase(p.category)),coupons=result.data?.coupon||[],top=rows[0];
 return <><button type="button" className={'pz-tease c-hot'+(open?' open':'')} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span className="pz-tease-ic">🔥</span><span className="pz-tease-tx"><b>지금 뜨는 사례</b><small>{result.loading?'불러오는 중...':result.error?'잠시 후 다시 확인해 주세요.':top?`1위 · ${top.title} · 공감 ${top.likeCount}`:'아직 공감 받은 사례가 없어요. 첫 주인공이 되어 보세요 ☕'}</small></span><span className="pz-tease-go">{open?'접기 ︿':'보기 ›'}</span></button>{open?<div className="pz-box c-hot"><div className="pz-guide c-hot">이번 달에 올린 사례를 공감 많은 순으로 보여줘요. 공감 TOP 3 작성자에게 커피 쿠폰을 드려요(1인 1매).</div><ErrorNote message={result.error} retry={result.reload}/>{!result.loading&&!result.error?<><div className="pz-cup-goal">{coupons.length<3?`☕ 커피 쿠폰 자리가 아직 ${3-coupons.length}개 비어 있어요! 이번 달 글이 공감 1개만 받아도 당첨 후보예요.`:`☕ 지금 3위는 공감 ${coupons[2].likeCount}개예요.`}</div>{rows.length?rows.slice(0,3).map(p=><PostCard key={p.postId} post={p} onOpen={()=>onOpen(p.postId)}/>):<div className="pz-empty">이번 달에 공감을 받은 사례가 아직 없어요.<br/>첫 글을 올리고 커피 쿠폰 주인공이 되어 보세요!</div>}</>:null}</div>:null}</>;
}
function Monthly({onOpen,version}:{onOpen:(id:string)=>void;version:number}){
 const [month,setMonth]=useState(()=>new Date(Date.now()+9*3600000).toISOString().slice(0,7)),result=useQuery<MonthlyData>('getPlazaMonthly',{month,viewVersion:version});
 return <section className="panel"><h2>이달의 교사·인기 글</h2><label>조회 월<input type="month" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/></label><ErrorNote message={result.error} retry={result.reload}/>{result.loading?<Loading/>:result.data?<><h3>이달의 교사</h3><div className="activity-cards">{result.data.teachers.map(t=><article className="panel" key={t.dept}>{t.photo?<img className="monthly-photo" src={imageSource(t.photo)} alt={`${t.name} 사진`} loading="lazy"/>:null}<h4>{t.dept} · {t.name}</h4><p>{t.region} · {t.tier} · {t.score}점</p><p>{t.summary}</p></article>)}</div>{!result.data.teachers.length?<p>이달의 활동 기록이 없어요.</p>:null}<p className="muted">활동 점수 → 활동 건수 → 이름 순으로 부서별 한 분을 표시해요.</p><h3>커피 쿠폰 선정 글</h3><ol>{result.data.coupon.map(p=><li key={p.postId}><button className="text-button" onClick={()=>onOpen(p.postId)}>{p.title}</button> · {p.name} · 좋아요 {p.likeCount}</li>)}</ol><p className="muted">이달 작성된 글의 좋아요 → 댓글 → 먼저 쓴 순으로, 이름 공모를 제외하고 작성자별 한 번씩 최대 세 분을 표시해요.</p><h3>이달의 인기 사례</h3>{result.data.popular.filter(p=>isCase(p.category)).map(p=><PostCard key={p.postId} post={p} onOpen={()=>onOpen(p.postId)}/>)}{!result.data.popular.some(p=>isCase(p.category))?<p>표시할 인기 사례가 없어요.</p>:null}</>:null}</section>;
}
export default function Community({embeddedSection}:{embeddedSection?:'evangelism'}){
 const {access}=useMember(),router=useRouter(),params=useSearchParams(),raw=embeddedSection||params.get('section')||'story',section=sections.find(s=>s[0]===(raw==='yard'?'questions':raw))||sections[0],requestedPost=embeddedSection?'':params.get('post')||'';
 useEffect(()=>{if(!embeddedSection&&raw==='yard'){try{const saved=localStorage.getItem('pz_etc');if(saved==='불편신고')router.replace('/community?section=bugs',{scroll:false});}catch{}}},[embeddedSection,raw,router]);
 const [postId,setPostId]=useState(requestedPost);
 useEffect(()=>{if(requestedPost)setPostId(requestedPost);},[requestedPost]);
 const [search,setSearch]=useState(params.get('q')||''),[keyword,setKeyword]=useState(params.get('q')||''),[page,setPage]=useState(1),[writing,setWriting]=useState(false),[monthly,setMonthly]=useState(false),[version,setVersion]=useState(0);
 useEffect(()=>{const q=params.get('q')||'';setSearch(q);setKeyword(q);setPage(1);},[params]);
 const listKey=JSON.stringify([section[0],keyword,version]);
 const [loaded,setLoaded]=useState<{key:string;rows:PlazaPost[];hot:PlazaPost[];total:number}>({key:'',rows:[],hot:[],total:0});
 const result=useQuery<PostList>('listPlazaPosts',{category:section[2],keyword,offset:(page-1)*20,limit:20,viewVersion:version});
 useEffect(()=>{if(!result.data)return;const data=result.data;setLoaded(old=>({key:listKey,rows:page===1||old.key!==listKey?data.rows:[...new Map([...old.rows,...data.rows].map(p=>[p.postId,p])).values()],hot:page===1?data.hot||[]:old.hot,total:data.total}));},[result.data,listKey,page]);
 const current=loaded.key===listKey?loaded:{rows:[],hot:[],total:result.data?.total||0};
 useNoticeOpened(section[0]==='story'?'story':section[0]==='evangelism'?'board':'etc',!!result.data&&!result.error&&page===1&&!keyword);
 function open(id:string){setPostId(id);}
 const baseParams=new URLSearchParams(params.toString());baseParams.delete('post');const base='/community'+(baseParams.size?'?'+baseParams.toString():'');const openParams=new URLSearchParams(baseParams);openParams.set('post',postId);const address=embeddedSection?undefined:{base,open:'/community?'+openParams.toString()};
 function tab(value:string){if(value===section[0])return;setPostId('');setSearch('');setKeyword('');setPage(1);setWriting(false);try{localStorage.setItem('pz_etc',value==='questions'?'질문':value==='bugs'?'불편신고':value);}catch{}router.push('/community?section='+value,{scroll:false});}
 function changed(){setPage(1);setVersion(v=>v+1);}
 const story=section[0]==='story',board=section[0]==='evangelism',canWrite=story||section[0]==='questions'||section[0]==='bugs'||board&&access.isAdmin;
 const content=<>
  {!embeddedSection?<ClassicPlazaHeader title={story?'사례':board?'일정·광고':'참여'} search={search} onSearch={value=>{setSearch(value);if(!value){setKeyword('');setPage(1);}}} onSubmit={()=>{setKeyword(search.trim());setPage(1);}}/>:null}
  <div className={embeddedSection?'classic-embedded-feed':'pz-wrap'}>
   {!story&&!board?<><nav className="pz-ftabs pz-etc-tabs" aria-label="참여 메뉴">{[['questions','질문하기'],['bugs','불편신고']].map(([key,label])=><button key={key} className={section[0]===key?'on':''} aria-pressed={section[0]===key} onClick={()=>tab(key)}>{label}</button>)}</nav><button className="classic-monthly-strip" aria-expanded={monthly} onClick={()=>setMonthly(v=>!v)}><b>🏅 이달의 교사 · 커피 쿠폰</b><span>{monthly?'접기 ︿':'보기 ›'}</span></button>{monthly?<Monthly version={version} onOpen={open}/>:null}</>:null}
   {story&&!keyword?<><div className="pz-case-banner"><div className="pz-cb-main"><div className="pz-cb-eye"><b>EVENT</b>성공 사례를 기록하는 모든 분께 커피 쿠폰 1장!</div><div className="pz-cb-t">한 사람의 성공 사례가<br/><span>다음 교사의 길</span>이 됩니다</div><div className="pz-cb-s">먼저 열매 맺은 교사들의 성공 사례를 읽으며 날마다 새로 배우고, 내 성공 사례를 나눠 다음 교사를 세워 주세요. <b>지금 바로 시작하세요.</b></div><button type="button" className="pz-cb-btn" onClick={()=>setWriting(true)}>✍️ 성공 사례 쓰고 커피 쿠폰 받기</button><span className="pz-cb-art" aria-hidden="true"><i>☕</i><b>COUPON</b><small>1장 증정</small></span></div></div><HotCases version={version} onOpen={open}/></>:null}
   <><div className={'pz-sec-title '+(board?'c-ad':'c-all')}><span className="pz-sec-ic">{board?'📣':story?'📚':'💬'}</span><span className="pz-sec-txt">{keyword?`'${keyword}' 검색 결과`:board?'전도부 자유 게시판':story?'새로 올라온 성공 사례':section[1]}</span><small>{current.total?current.total+'개':''}</small>{story?<ClassicContact part="edu"/>:null}{board&&canWrite?<button className="pz-sec-act" onClick={()=>setWriting(true)}>+ 글쓰기</button>:null}</div><ErrorNote message={result.error} retry={result.reload}/>{story?<div className="pz-guide c-case">전도하며 열매 맺은 성공 사례 — 어떻게 섭외하고, 어떤 흐름으로 센터까지 인도했는지 나누면 다음 교사의 길잡이가 돼요.</div>:null}<div className="pz-feed">{current.rows.map(post=><PostCard key={post.postId} post={post} onOpen={()=>open(post.postId)}/>)}{result.loading?<Loading/>:!current.rows.length?<div className="pz-empty">{board?'아직 올라온 글이 없어요.':'조건에 맞는 이야기가 없어요.'}</div>:null}{current.rows.length<current.total?<button className="pz-more" disabled={result.loading} onClick={()=>setPage(p=>p+1)}>더보기 ›</button>:null}</div></>
  </div>
  {canWrite?<button className="pz-fab" onClick={()=>setWriting(true)}>✍️ 글쓰기</button>:null}
  {postId?<PostDetail key={postId} postId={postId} address={address} onClose={()=>open('')} onChanged={changed}/>:null}{writing?<PostEditor category={section[2]} onClose={()=>setWriting(false)} onSaved={id=>{setWriting(false);changed();open(id);}}/>:null}
 </>;
 return embeddedSection?content:<section id="sec-calendar">{content}</section>;
}
