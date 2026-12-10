'use client';
import {appStorage} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useNoticeOpened} from '../home/NoticeProvider';
import ClassicContact from '../presentation/ClassicContact';
import ClassicPlazaHeader from '../presentation/ClassicPlazaHeader';
import Community from '../community/Community';
import {useMember} from '../MemberArea';
import {useCalendarForReminders} from '../entry/AppRuntime';
import {AppToast,ErrorNote,Loading,Modal} from '../Ui';
import {CAL_VIEWS,calendarDate,canEditEvent,dateObject,eventsOn,eventPrefix,eventRange,isNewEvent,type CalendarData,type CalendarEvent} from '../../lib/calendar';
import EventDetail from './EventDetail';
import EventEditor from './EventEditor';
import WeekEditor from './WeekEditor';
import CalendarSchedule,{categoryColor} from './CalendarSchedule';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import CalendarAds from './CalendarAds';
import GospelGuide from './GospelGuide';
import CalendarReport,{DepartmentStatus} from './CalendarReport';
import styles from './CalendarAdmin.module.css';
import CalendarEventList from './CalendarEventList';
import {markGospelGuideSeen,useGospelGuideNew} from '../../lib/gospel-guide-news';
const empty:CalendarData={rows:[],weeks:[],deptManager:'',official:false};
const ADMIN_TABS = [
  ['manage','행사 등록·관리'],
  ['status','일정 등록 현황'],
  ['report','스탭·참석자 집계'],
  ['ads','전도부 광고'],
] as const;

function useCalendarEvents() {
  const {session,query}=useMember();
  const token=session.token;
  const [version,setVersion]=useState(0);
  const [result,setResult]=useState<{token:string;version:number;data:CalendarData|null;error:string}|null>(null);
  const current=result?.token===token?result:null;
  useEffect(()=>{
    let active=true;
    query<CalendarData>('getCalendarEvents').then(data=>{
      if(active)setResult({token,version,data,error:''});
    }).catch(error=>{
      if(active)setResult(previous=>({
        token,version,data:previous?.token===token?previous.data:null,
        error:error instanceof Error?error.message:'일정을 불러오지 못했어요.',
      }));
    });
    return()=>{active=false;};
  },[query,token,version]);
  const reload=useCallback(()=>setVersion(value=>value+1),[]);
  return {data:current?.data??null,error:current?.error??'',loading:current?.version!==version,reload};
}

export default function Calendar({legacyCompact=false}:{legacyCompact?:boolean}={}){
 const [boardView,setBoardView]=useState('board');
 const guideNew=useGospelGuideNew();
 function openGuide(){
  setBoardView('guide');
  markGospelGuideSeen();
 }
  const {access,session}=useMember(),result=useCalendarEvents(),data=result.data||empty;
  const firstLoad=result.loading&&!result.data;
  const [today]=useState(()=>calendarDate(new Date())),[month,setMonth]=useState(()=>new Date().getFullYear()*12+new Date().getMonth()),[view,setView]=useState(''),[tab,setTab]=useState('calendar'),[more,setMore]=useState(false),[day,setDay]=useState(''),[selected,setSelected]=useState<CalendarEvent|null>(null),[editor,setEditor]=useState<{event?:CalendarEvent;category:string}|null>(null),[week,setWeek]=useState(''),[selectedTab,setSelectedTab]=useState('info');
  const [chooseCategory,setChooseCategory]=useState(false);
  const [notice,setNotice]=useState('');
  const dismissNotice=useCallback(()=>setNotice(''),[]);
  const [folds,setFolds]=useState({cal:true,week:true,up:false});useEffect(()=>{try{setFolds(old=>({...old,...JSON.parse(appStorage(localStorage).getItem('pz_fold')||'{}')}));}catch{}},[]);
  useNoticeOpened('board',!!result.data&&!result.error);
 useEffect(()=>{const mode=new URLSearchParams(location.search).get('tab');if(access.isAdmin&&['manage','report','ads'].includes(mode||''))setTab(mode!);},[access.isAdmin]);
 const linked=useRef(false);useEffect(()=>{if(!result.data||linked.current)return;linked.current=true;const id=new URLSearchParams(location.search).get('event'),event=result.data.rows.find(e=>e.eventId===id);if(event)setSelected(event);},[result.data]);
 const canDept=data.deptManager==='all'||!!view&&data.deptManager===view;
  function fold(key:keyof typeof folds){const next={...folds,[key]:!folds[key]};setFolds(next);try{appStorage(localStorage).setItem('pz_fold',JSON.stringify(next));}catch{}}
  function openEvent(event:CalendarEvent){setSelectedTab('info');setSelected(event);}
  useCalendarForReminders(session.token,result.loading||result.error?null:result.data);
  function openAdd(){
    if(view){if(canDept)setEditor({category:'부서'});return;}
    if(data.official)setChooseCategory(true);
    else setEditor({category:'내일정'});
  }
  function selectCategory(category:string){
    setChooseCategory(false);
    setEditor({category});
  }
  const eventEditor=editor&&<EventEditor inline={tab==='manage'} key={editor.event?.eventId||editor.category} event={editor.event} category={editor.category} dept={view} data={data} onClose={()=>setEditor(null)} onBack={()=>{setEditor(null);if(!editor.event&&editor.category!=='부서'&&data.official)setChooseCategory(true);}} onSaved={message=>{setEditor(null);setSelected(null);setNotice(message||'');result.reload();}}/>;
  return <section id="sec-calendar">{!legacyCompact&&tab==='calendar'&&<ClassicPlazaHeader title="일정·광고"/>}{!legacyCompact&&tab==='calendar'?<><nav id="pzBoardTabs" role="tablist"><button className={boardView==='board'?'on':''} onClick={()=>setBoardView('board')} aria-pressed={boardView==='board'}>📅 일정·광고</button><button className={boardView==='guide'?'on':''} onClick={openGuide} aria-pressed={boardView==='guide'}>📘 복음방 지침{guideNew?<b className={styles.guideNew}>NEW</b>:null}</button></nav>{boardView==='guide'?<div id="pzGuide"><GospelGuide/></div>:null}</>:null}<div className={tab==='calendar'?'pz-wrap':styles.management}>
    {access.isAdmin&&tab!=='calendar'&&(
      <nav className={styles.tabs} aria-label="행사 관리 보기">
        {ADMIN_TABS.map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>{setEditor(null);setSelected(null);setTab(key);}}>{label}</button>)}
      </nav>
    )}
    {tab==='manage'||tab==='status'?(
      <>
        <ErrorNote message={result.error} retry={result.reload}/>
        {firstLoad?<Loading/>:tab==='status'?<DepartmentStatus events={data.rows}/>:(
          <CalendarEventList
            events={data.rows.filter(event=>event.category!=='내일정')}
            editor={eventEditor}
            onSelect={event=>{setSelectedTab('info');setSelected(event);}}
            onNew={data.official?()=>setEditor({category:'공식'}):undefined}
            onEdit={event=>setEditor({event,category:event.category})}
            canEdit={event=>canEditEvent(event,data,session.account.memberId)}
          />
        )}
      </>
    ):tab==='report'?<CalendarReport events={data.rows}/>:tab==='ads'?<CalendarAds manage/>:<>
      {boardView==='board'?<>{result.error?<p className={styles.loadWarning} role="alert"><span>{result.error}</span> <button type="button" disabled={result.loading} onClick={result.reload}>다시 불러오기</button></p>:null}{firstLoad?<Loading/>:<>
        {!legacyCompact?<><div className="pz-evs" id="pzHero">{data.rows.filter(e=>e.category==='공식'&&e.type==='행사'&&(e.endDate||e.startDate)>=today).sort((a,b)=>a.startDate.localeCompare(b.startDate)).slice(0,3).map(e=>{
 const date=dateObject(e.startDate),dd=Math.round((date.getTime()-dateObject(today).getTime())/864e5);
 return <article className="pz-ev pz-ev1" key={e.eventId} onClick={()=>openEvent(e)}><span className="pz-ev1-cal"><i>{date.getMonth()+1}월</i><b>{date.getDate()}</b><small>{'일월화수목금토'[date.getDay()]}</small></span><button type="button" className="pz-ev1-mid" onClick={event=>{event.stopPropagation();openEvent(e);}}><b className="pz-ev1-t">{e.title}</b><span className="pz-ev1-sub"><em className={dd<=3?'soon':''}>{dd>0?'D-'+dd:'오늘'}</em>{isNewEvent(e)?<b className="pz-new">NEW</b>:null}{e.place?<span>📍 {e.place}</span>:null}</span></button><span className="pz-ev1-btns"><button type="button" onClick={event=>{event.stopPropagation();setSelectedTab('signup');setSelected(e);}}>스탭 신청</button><button type="button" onClick={event=>{event.stopPropagation();setSelectedTab('attendees');setSelected(e);}}>참석 신청</button></span></article>;
 })}</div>
        <div className="pz-sec-title c-cal" id="pzCalTitle"><div id="pzCalCtc"><ClassicContact part="cal"/></div>{!view||canDept?<button className="pz-sec-act" id="calAddBtn" type="button" onClick={openAdd}>{view?'＋ '+(CAL_VIEWS.find(([key])=>key===view)?.[1]||view)+' 일정':'＋ 일정 추가'}</button>:null}</div></>:null}
        <CalendarSchedule compact={legacyCompact} data={data} today={today} month={month} view={view} more={more} isAdmin={access.isAdmin}
          folds={folds} fold={fold} setMonth={setMonth} setView={setView} setMore={setMore}
          openWeek={setWeek} openDay={setDay} openEvent={openEvent}/>
      </>}</>:null}
      {legacyCompact?<CalendarAds/>:<Community embeddedSection="evangelism" hideFeed={boardView==='guide'}/>}
      {!legacyCompact&&boardView==='board'&&access.isAdmin&&<details className="classic-calendar-tools">
        <summary>일정 관리</summary>
        <nav className="tabs">
          {ADMIN_TABS.map(([key,label])=><button type="button" className="secondary" key={key} onClick={()=>{setEditor(null);setSelected(null);setTab(key);}}>{label}</button>)}
        </nav>
      </details>}
    </>}
    </div>
    {day&&<Modal variant="sheet" title={day} onClose={()=>setDay('')}>
      <div className="schedule-sheet"><strong className="schedule-heading">{day}</strong>
        {eventsOn(data.rows,day,view).map(event=><button type="button" className="cal-ev-row" key={event.eventId}
          onClick={()=>{setDay('');openEvent(event);}}>
          <span className="cal-pill" style={{background:categoryColor(event)}}>{event.category}</span>
          <span className="schedule-row-body"><b>{[eventPrefix(event,view),event.title].filter(Boolean).join(' ')}</b>{event.highlight&&<span className="cal-hl-dot"/>}
            <span className="cal-hint">{[eventRange(event),event.place].filter(Boolean).join(' · ')}</span></span>›
        </button>)}
      </div><MobileMenuSlot className="adq-mobile-menu"/>
    </Modal>}
    {selected&&!editor?<EventDetail key={selected.eventId} initialTab={selectedTab} event={selected} data={data} onClose={()=>{setSelected(null);setSelectedTab('info');}} onEdit={()=>setEditor({event:selected,category:selected.category})} onChanged={result.reload} onDeleted={()=>{setSelected(null);setSelectedTab('info');setNotice('삭제했어요.');result.reload();}}/>:null}
    {chooseCategory?<Modal title="일정 추가" variant="sheet" onClose={()=>setChooseCategory(false)}>
      <div className="classic-personal-picker">
        <h3>일정 추가</h3><p className="cal-hint">어떤 일정을 등록할까요?</p>
        <button type="button" className="kko-btn-outline" onClick={()=>selectCategory('공식')}><span/>전도부 공식 (개강일·행사일)</button>
        <button type="button" className="kko-btn-outline" onClick={()=>selectCategory('내일정')}><span/>내 일정 (나만 보는 개인 일정)</button>
        <button type="button" className="cal-hint" onClick={()=>setChooseCategory(false)}>취소</button>
      </div>
      <MobileMenuSlot className="adq-mobile-menu"/>
    </Modal>:null}
    {tab!=='manage'&&eventEditor}
    {week?<WeekEditor start={week} week={data.weeks.find(w=>w.weekStart===week)} onClose={()=>setWeek('')} onSaved={result.reload}/>:null}
    <AppToast message={notice} onDismiss={dismissNotice}/>
  </section>;
}
