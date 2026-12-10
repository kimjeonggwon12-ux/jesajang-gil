'use client';
import {appStorage} from '../../../shared/app-path.mjs';

import {Fragment} from 'react';
import {
  CAL_DAYS, CAL_VIEWS, dateObject, eventPrefix, eventRange, eventsOn, intentKey,
  isNewEvent, monthWeeks, repeats, shiftDate, upcomingEvents,
  type CalendarData, type CalendarEvent, type CalendarWeek,
} from '../../lib/calendar';

const categories:Record<string,{color:string;chip:string}>={
  '공식':{color:'#2F6FDE',chip:'official'}, '부서':{color:'#2D9B6F',chip:'dept'}, '내일정':{color:'#E8590C',chip:'mine'},
};
export const categoryColor=(event:CalendarEvent)=>(categories[event.category]||categories['공식']).color;
const shortDate=(value:string)=>{const date=dateObject(value);return (date.getMonth()+1)+'/'+date.getDate();};
export const weekRange=(start:string)=>shortDate(start)+' ~ '+shortDate(shiftDate(start,6));
export function weekItems(start:string,week?:CalendarWeek){
  const rows=(week?.items||[]).map(item=>({...item}));
  const month=dateObject(shiftDate(start,3)).getMonth();
  for(let offset=0;offset<3&&rows.length<3;offset++){
    const cohort=(1+(month+offset)%12)+'월 개강';
    if(!rows.some(row=>row.cohort===cohort))rows.push({cohort,theme:'',memo:''});
  }
  return rows;
}
export function WeekBody({start,week}:{start:string;week:CalendarWeek}){
  return <>
    <span className="cal-wk-cols">{weekItems(start,week).map((item,i)=><span className="cal-wk-c" key={i}>
      <span className="cal-wk-h">{item.cohort||'주간'}</span>
      <span className="cal-wk-b">
        {item.theme&&<span className="cal-wk-t"><b>주간:</b>{item.theme}</span>}
        {item.memo&&<span className="cal-wk-m">{item.memo}</span>}
        {!item.theme&&!item.memo&&<span className="cal-wk-0">—</span>}
      </span>
    </span>)}</span>
    {week.notes.map((n,i)=><span className="cal-wk-i cal-wk-n" key={i}>📝 {n}</span>)}
  </>;
}
function intentBadge(event:CalendarEvent){
  const values:Record<string,string>={yes:'✅',maybe:'🤔',no:'❌'};
  try{return values[appStorage(localStorage).getItem(intentKey(event))||'']||'';}catch{return '';}
}
function NewTag({event}:{event:CalendarEvent}){return isNewEvent(event)?<span className="pz-new">NEW</span>:null;}
function eventTitle(event:CalendarEvent,view:string){return [eventPrefix(event,view),event.title].filter(Boolean).join(' ');}
type FoldKey='cal'|'up'|'week';
type Props={
  compact?:boolean;data:CalendarData;today:string;month:number;view:string;more:boolean;isAdmin:boolean;folds:Record<FoldKey,boolean>;
  setMonth:(month:number)=>void;setView:(view:string)=>void;setMore:(more:boolean)=>void;fold:(key:FoldKey)=>void;
  openWeek:(date:string)=>void;openDay:(date:string)=>void;openEvent:(event:CalendarEvent)=>void;
};
export default function CalendarSchedule({compact=false,data,today,month,view,more,isAdmin,folds,setMonth,setView,setMore,fold,openWeek,openDay,openEvent}:Props){
  const year=Math.floor(month/12),m=month%12,todayDate=dateObject(today);
  const weekStart=shiftDate(today,-todayDate.getDay()),currentWeek=data.weeks.find(w=>w.weekStart===weekStart);
  const label=CAL_VIEWS.find(([key])=>key===view)?.[1]||view;
  const canDept=data.deptManager==='all'||data.deptManager===view;
  const limit=more?30:10,upcoming=upcomingEvents(data.rows,today,view,limit);
  function foldHeader(key:FoldKey,title:string,note=''){
    return <button type="button" className={'pz-fold-h'+(key==='up'?' sub':'')+(folds[key]?'':' closed')}
      aria-expanded={folds[key]} onClick={()=>fold(key)}><span>{title}{note&&<> <small>{note}</small></>}</span><i>︿</i></button>;
  }
  function dayCell(date:string,i:number){
    const rows=eventsOn(data.rows,date,view),d=dateObject(date);
    const classes=['cal-day',d.getMonth()!==m?'out':'',date===today?'today':'',i===0?'sun':i===6?'sat':''].filter(Boolean).join(' ');
    const content=<><span className="cal-num">{d.getDate()}</span>
      {rows.slice(0,4).map(event=><span key={event.eventId} className={'cal-chip '+(categories[event.category]||categories['공식']).chip+(event.highlight?' hl':'')}>
        {repeats(event)&&'↻'}{eventPrefix(event,view)&&<b className="cal-pfx">{eventPrefix(event,view)}</b>}{event.title}{isNewEvent(event)&&<em className="cal-n">N</em>}
      </span>)}
      {rows.length>4&&<span className="cal-more">+{rows.length-4}</span>}
    </>;
    return <div key={date} className={classes} data-date={date}>{content}
      {rows.length>0&&<button type="button" className="schedule-open-date" aria-label={date+' 일정 '+rows.length+'개'}
        onClick={()=>rows.length===1?openEvent(rows[0]):openDay(date)}/>}
    </div>;
  }
  return <div className="pz-box c-cal pz-cal-box" id="pzCalBox">
    {!compact?<><nav className="cal-dtabs" aria-label="일정 부서">{CAL_VIEWS.map(([value,name])=><button type="button" key={value} title={name}
      className={(!value?'main ':'')+(view===value?'on':'')} aria-pressed={view===value} onClick={()=>setView(value)}>
      <span className="cdt-l">{name}</span><span className="cdt-s">{value||name}</span>{data.rows.some(event=>isNewEvent(event)&&(value?event.category==='부서'&&event.dept.trim().charAt(0)===value:event.category==='공식'))&&<i className="cal-dt-new">NEW</i>}
    </button>)}</nav>
    <div className="cal-dtab-note">{view&&<>{label} 일정만 보여요. {canDept?<b style={{color:'#2D9B6F'}}>{label} 관리자로 일정을 올릴 수 있어요.</b>:'일정은 '+label+' 관리자가 올려요.'}</>}</div></>:null}
    <div className="pz-cal-layout"><div className="pz-cal-main">
      <div className="pz-cal-full" id="calFull">
        <div className="cal-head"><button type="button" className="cal-nav-btn" aria-label="이전 달" onClick={()=>setMonth(month-1)}>‹</button>
          <div><b id="calTitle">{year}년 {m+1}월</b></div><button type="button" className="cal-nav-btn" aria-label="다음 달" onClick={()=>setMonth(month+1)}>›</button></div>
        <div className="classic-calendar-today"><button id={compact?'legacyCalendarToday':'calTodayBtn'} type="button" className="cal-today-btn" onClick={()=>setMonth(todayDate.getFullYear()*12+todayDate.getMonth())}>오늘</button></div>
        <div className="cal-grid" id="calDow">{CAL_DAYS.map((d,i)=><div className={'cal-dow '+(i===0?'sun':i===6?'sat':'')} key={d}>{d}</div>)}</div>
        <div className="cal-grid" id="calDays">{monthWeeks(year,m).map(dates=>{
          const start=dates[0],week=data.weeks.find(w=>w.weekStart===start);
          return <Fragment key={start}>{dates.map(dayCell)}
            {!compact&&!view&&(week||isAdmin)&&<button type="button" className={'cal-wk'+(week?'':' empty')} onClick={()=>openWeek(start)}>
              {week?<><WeekBody week={week} start={start}/>{isAdmin&&<i className="cal-wk-ed">✎</i>}</>:'+ 주간 서머리 쓰기'}
            </button>}
          </Fragment>;
        })}</div>
        <div className="cal-legend">{compact?<><span><i style={{background:'#2F6FDE'}}/>개강일</span><span><i style={{background:'#E8590C'}}/>행사일</span></>:view?<span><i style={{background:'#2D9B6F'}}/>{label} 일정</span>:<>
          <span><i style={{background:'#2F6FDE'}}/>전도부(교회) 일정</span><span><i style={{background:'#E8590C'}}/>내 일정(비공개)</span><span><span className="cal-hl-dot" style={{marginLeft:0}}/>강조</span>
        </>}</div>
      </div>
      {!compact?foldHeader('up','📋 다가오는 전도 일정',upcoming.length?upcoming.length+(upcoming.length>=limit?'+':'')+'건':''):null}
      {!compact&&folds.up&&<div className="classic-calendar-upcoming" id="calUpcoming">
        {upcoming.length?upcoming.map(({event,date})=><button type="button" key={event.eventId} className="pz-up-row c-cal" onClick={()=>openEvent(event)}>
          <span className="pz-up-date"><b>{shortDate(date)}</b><span>{date===today?'오늘':CAL_DAYS[dateObject(date).getDay()]+'요일'}</span></span>
          <span className="pz-row-main"><span className="pz-title">{eventTitle(event,view)}<NewTag event={event}/></span><span className="pz-sum">{[eventRange(event),event.place].filter(Boolean).join(' · ')}</span></span>
          <span className="cal-pill" style={{background:categoryColor(event)}}>{event.category==='내일정'?'내 일정':event.category}</span>
        </button>):<div className="pz-empty">다가오는 일정이 없어요.</div>}
        {upcoming.length>=10&&<button type="button" className="pz-more" onClick={()=>setMore(!more)}>{more?'접기 ︿':'더 많은 일정 보기 ›'}</button>}
      </div>}
    </div></div>
  </div>;
}
