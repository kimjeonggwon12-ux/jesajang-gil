'use client';

import {useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote,Modal} from '../Ui';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {weekItems,weekRange,WeekBody} from './CalendarSchedule';
import type {CalendarWeek,WeekItem} from '../../lib/calendar';

export default function WeekEditor({start,week,onClose,onSaved}:{start:string;week?:CalendarWeek;onClose:()=>void;onSaved:()=>void}){
  const {request,access}=useMember(),pending=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [items,setItems]=useState(()=>weekItems(start,week)),[notes,setNotes]=useState(week?.notes||[]);
  function changeItem(index:number,key:keyof WeekItem,value:string){
    setItems(rows=>rows.map((row,i)=>i===index?{...row,[key]:value}:row));
  }
  function addItem(){
    const last=parseInt(items.at(-1)?.cohort||'',10);
    setItems(rows=>[...rows,{cohort:Number.isFinite(last)?(last%12+1)+'월 개강':'',theme:'',memo:''}]);
  }
  async function save(clear=false){
    if(pending.current)return;
    const filled=items.map(row=>({cohort:row.cohort.trim(),theme:row.theme.trim(),memo:row.memo.trim()})).filter(row=>row.theme||row.memo);
    const memo=notes.map(n=>n.trim()).filter(Boolean);
    if(!clear&&!filled.length&&!memo.length){setError('주간 이름이나 메모를 하나 이상 적어 주세요.');return;}
    pending.current=true;setBusy(true);setError('');
    try{
      await request('saveCalendarWeek',{weekStart:start,items:clear?[]:filled,notes:clear?[]:memo});
      onSaved();onClose();
    }catch(e){setError((e as Error).message);}
    finally{pending.current=false;setBusy(false);}
  }
  return <Modal variant="sheet" title="주간 서머리" busy={busy} onClose={onClose}>
    <div className="schedule-sheet">
      <strong className="schedule-heading">주간 서머리</strong>
      <div className="cal-hint">{weekRange(start)}{access.isAdmin&&' · 달력의 이 주 아래에 모두에게 보여요. 빈 칸은 저장되지 않아요.'}</div>
      {access.isAdmin?<form onSubmit={(e:FormEvent)=>{e.preventDefault();void save();}}>
        <fieldset disabled={busy}>{items.map((item,i)=><div className="cal-wk-ed-i" key={i}>
          <div className="cal-wk-ed-h">
            <input className="cal-inp wkc" aria-label={'개강 이름 '+(i+1)} maxLength={20} placeholder="○월 개강" value={item.cohort} onChange={e=>changeItem(i,'cohort',e.target.value)}/>
            <span>주간:</span><input className="cal-inp wkt" aria-label={'주간 이름 '+(i+1)} maxLength={40} placeholder="예: 섭외 집중 주간" value={item.theme} onChange={e=>changeItem(i,'theme',e.target.value)}/>
          </div>
          <textarea className="cal-inp wkm" aria-label={'주간 메모 '+(i+1)} maxLength={1000} placeholder={(item.cohort||'이 개강')+' 메모 — 전도 방향, 요일별 활동, 전달 사항'} value={item.memo} onChange={e=>changeItem(i,'memo',e.target.value)}/>
          {i>=3&&<button className="cal-wk-x" type="button" onClick={()=>setItems(rows=>rows.filter((_,n)=>n!==i))}>✕ 이 줄 빼기</button>}
        </div>)}
        {items.length<6&&<button className="cal-wk-add" type="button" onClick={addItem}>＋ 개강 줄 추가</button>}
        <div className="cal-lbl">메모 <span>· 주간 외에 따로 적을 것</span></div>
        {notes.map((note,i)=><div className="cal-wk-note" key={i}>
          <textarea className="cal-inp" aria-label={'별도 메모 '+(i+1)} placeholder="메모" maxLength={1000} value={note} onChange={e=>setNotes(rows=>rows.map((r,n)=>n===i?e.target.value:r))}/>
          <button className="cal-wk-x" type="button" aria-label={'메모 빼기 '+(i+1)} onClick={()=>setNotes(rows=>rows.filter((_,n)=>n!==i))}>✕</button>
        </div>)}
        {notes.length<10&&<button className="cal-wk-add" type="button" onClick={()=>setNotes(rows=>[...rows,''])}>＋ 메모 추가</button>}
        {week?.updatedBy&&<div className="cal-hint">마지막 수정: {week.updatedBy} · {week.updatedAt?.slice(0,16)}</div>}
        <ErrorNote message={error}/>
        <div className="schedule-actions"><button type="button" className="kko-btn-outline" onClick={()=>week?void save(true):onClose()}>{week?'전부 지우기':'취소'}</button>
          <button type="submit" className="kko-btn-main">저장</button></div>
        </fieldset>
      </form>:week&&<div className="cal-wk cur"><WeekBody start={start} week={week}/></div>}
    </div>
    {!busy&&<MobileMenuSlot className="adq-mobile-menu"/>}
  </Modal>;
}
