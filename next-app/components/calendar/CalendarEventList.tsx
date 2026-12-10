'use client';
import {useState,type ReactNode} from 'react';
import {CAL_VIEWS,type CalendarEvent} from '../../lib/calendar';
import styles from './CalendarAdmin.module.css';
export default function CalendarEventList({events,onSelect,onNew,onEdit,canEdit,editor}:{
  events:CalendarEvent[];
  onSelect:(event:CalendarEvent)=>void;
  onNew?:()=>void;
  editor?:ReactNode;
  onEdit:(event:CalendarEvent)=>void;
  canEdit:(event:CalendarEvent)=>boolean;
}){
  const [category,setCategory]=useState(''),[dept,setDept]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(1);
  const rows=events.filter(e=>(!category||e.category===category)&&(!dept||e.dept.trim().charAt(0)===dept)&&(!query||`${e.title} ${e.place} ${e.desc}`.includes(query))),pages=Math.max(1,Math.ceil(rows.length/50)),current=Math.min(page,pages);
  return <>
    {onNew&&<section className={styles.reportCard}><button type="button" className={styles.newEvent} onClick={onNew}>+ 새 행사 등록</button></section>}
    {editor}
    <section className={styles.reportCard}>
      <h2 className={styles.eventHeading}>등록된 행사 ({events.length.toLocaleString()})</h2>
      {events.length>50&&<details>
        <summary>행사 검색</summary>
        <div className="filter-grid">
          <label>일정 분류<select value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">전체</option>{['공식','부서'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>부서<select value={dept} onChange={e=>{setDept(e.target.value);setPage(1);}}><option value="">전체 부서</option>{CAL_VIEWS.filter(([key])=>key).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <label>일정 검색<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
        </div>
      </details>}
      {rows.slice((current-1)*50,current*50).map(event=>(
        <div className={styles.event} key={event.eventId}>
          <span className={styles.eventType} data-opening={event.type==='개강'}>{event.type}</span>
          <div className={styles.eventText}>
            <button className={styles.eventTitle} type="button" onClick={()=>onSelect(event)}><strong>{event.title}</strong></button>
            <small>{event.startDate}{event.endDate&&event.endDate!==event.startDate?' ~ '+event.endDate:''}{event.place?' · '+event.place:''}{event.type==='행사'?` · 스탭 ${event.staffCount}명 · 참석 ${event.attendeeCount}명`:''}</small>
          </div>
          {canEdit(event)&&<button type="button" className={styles.smallButton} onClick={()=>onEdit(event)}>수정</button>}
        </div>
      ))}
      {!rows.length&&<p className="muted">등록된 행사가 없습니다.</p>}
      {pages>1&&<div className="toolbar">
        <span>{current} / {pages}쪽</span>
        <button type="button" className="secondary" disabled={current<=1} onClick={()=>setPage(current-1)}>이전</button>
        <button type="button" className="secondary" disabled={current>=pages} onClick={()=>setPage(current+1)}>다음</button>
      </div>}
    </section>
  </>;
}
