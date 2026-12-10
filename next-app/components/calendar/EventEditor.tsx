'use client';
import {useCallback,useId,useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,ErrorNote,Modal} from '../Ui';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {CAL_DAYS,CAL_VIEWS,CAL_REGIONS,calendarDate,dateObject,eventHost,type CalendarData,type CalendarEvent} from '../../lib/calendar';
import styles from './CalendarAdmin.module.css';
export default function EventEditor({event,category,dept,data,onSaved,onClose,onBack=onClose,inline=false}:{event?:CalendarEvent;inline?:boolean;category:string;dept:string;data:CalendarData;onSaved:(message?:string)=>void;onClose:()=>void;onBack?:()=>void}){
  const {request,access}=useMember(),pending=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const dismissError=useCallback(()=>setError(''),[]);
  const [form,setForm]=useState(()=>({...event,eventId:event?.eventId||'',category,type:event?.type||(category==='공식'?'행사':category),title:event?.title||'',startDate:event?.startDate||(inline?'':calendarDate(new Date())),endDate:event?.endDate||'',dept:event?.dept||dept,region:event?.region||'',repeatDays:event?.repeatDays||[],repeatUntil:event?.repeatUntil||'',highlight:event?.highlight||false,hostDept:event?eventHost(event):'',contactName:event?.contactName||(inline?'':access.name)}));
  const [repeat,setRepeat]=useState(!!event?.repeatDays.length),personal=!inline&&category==='내일정',host=category!=='내일정',requireContact=host&&!inline;
  const headingId=useId();
  function value(key:keyof CalendarEvent){return String(form[key]??'');}
  function field(key:keyof CalendarEvent,label:string,max:number,required=false,area=false){return <label>{label}{area?<textarea rows={3} maxLength={max} required={required} value={value(key)} onChange={e=>setForm({...form,[key]:e.target.value})}/>:<input maxLength={max} required={required} value={value(key)} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>;}
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(pending.current)return;
    setError('');
    const values=new FormData(e.currentTarget);
    const startDate=inline?String(values.get('startDate')||''):form.startDate;
    const endDate=inline?String(values.get('endDate')||''):form.endDate;
    if(repeat&&!form.repeatDays.length){setError(inline?'반복할 요일을 골라 주세요.':'반복할 요일을 골라주세요.');return;}
    if(!inline){
      if(repeat&&!form.repeatUntil){setError('반복 끝나는 날을 선택해주세요.');return;}
      if(repeat&&form.repeatUntil<startDate){setError('반복 끝나는 날은 시작일보다 늦어야 해요.');return;}
      if(!form.title.trim()){setError('제목을 입력해주세요.');return;}
      if(!startDate){setError('시작일을 선택해주세요.');return;}
      if(category==='부서'&&!form.dept){setError('부서를 선택해주세요.');return;}
      if(requireContact&&!form.hostDept.trim()){setError('주관 부서를 적어 주세요.');return;}
      if(requireContact&&(!value('contactName').trim()||!value('contactPhone').trim())){setError('문의할 분의 이름과 전화번호를 적어 주세요.');return;}
    }
    if(requireContact&&value('contactPhone').replace(/\D/g,'').length<9){setError('문의 전화번호를 확인해 주세요.');return;}
    pending.current=true;
    setBusy(true);
    try{
      const {hostDept,contactName,contactPhone,...eventFields}=form;
      await request('saveCalendarEvent',{event:{
        ...eventFields,
        ...(host?{hostDept,contactName,contactPhone}:{}),
        ...(inline&&category==='공식'?{dept:hostDept}:{}),
        startDate,endDate:repeat?startDate:endDate||startDate,
        repeatDays:repeat?form.repeatDays:[],repeatUntil:repeat?form.repeatUntil:'',
      }});
      onSaved(inline?undefined:event?'일정을 고쳤어요.':'일정을 등록했어요!');
    }catch(error){
      const message=(error as Error).message;
      if(inline)window.alert(message);else setError(message);
    }finally{pending.current=false;setBusy(false);}
  }
  async function erase(){
    if(!event||pending.current)return;
    pending.current=true;
    setBusy(true);
    setError('');
    try{
      await request('deleteCalendarEvent',{eventId:event.eventId});
      onSaved();
    }catch(error){window.alert((error as Error).message);}
    finally{pending.current=false;setBusy(false);}
  }
  function toggleRepeat(on:boolean){
    setRepeat(on);
    if(on&&!form.repeatDays.length){
      const first=dateObject(form.startDate||calendarDate(new Date())),last=new Date(first);
      last.setMonth(last.getMonth()+3);
      setForm({...form,repeatDays:[first.getDay()],repeatUntil:form.repeatUntil||calendarDate(last)});
    }
  }
  function toggleDay(day:number){
    const repeatDays=form.repeatDays.includes(day)?form.repeatDays.filter(value=>value!==day):[...form.repeatDays,day].sort();
    setForm({...form,repeatDays});
  }

  if(personal){
    const title=event?'내일정 일정 수정':'내일정 일정 등록';
    return <Modal title={title} sheetTitleId={headingId} variant="sheet" busy={busy} onClose={onClose}>
      <form className="classic-personal-editor" noValidate onSubmit={save}>
        <h3 id={headingId}>{title}</h3>
        <fieldset disabled={busy}>
          <label className="cal-lbl">행사 이름 <span className="cal-req">*</span>
            <input className="cal-inp" maxLength={80} placeholder="제목을 입력해주세요" required value={form.title} onChange={event=>setForm({...form,title:event.target.value})}/>
          </label>
          <div className="classic-personal-dates">
            <label className="cal-lbl">시작일 <span className="cal-req">*</span><input className="cal-inp" type="date" required value={form.startDate} onChange={event=>setForm({...form,startDate:event.target.value})}/></label>
            <label className="cal-lbl" style={{visibility:repeat?'hidden':undefined}}>종료일<input className="cal-inp" type="date" min={form.startDate} value={form.endDate} onChange={event=>setForm({...form,endDate:event.target.value})}/></label>
          </div>
          <div className="cal-lbl" id="personal-repeat">반복</div>
          <div className="cal-seg" role="group" aria-labelledby="personal-repeat">
            <button type="button" className={!repeat?'on':''} aria-pressed={!repeat} onClick={()=>toggleRepeat(false)}>반복 안 함</button>
            <button type="button" className={repeat?'on':''} aria-pressed={repeat} onClick={()=>toggleRepeat(true)}>매주 반복</button>
          </div>
          {repeat?<><div className="cal-lbl" id="personal-weekdays">요일 <small>(여러 개 선택 가능)</small></div>
            <div className="cal-seg cal-wd" role="group" aria-labelledby="personal-weekdays">{CAL_DAYS.map((day,index)=><button type="button" key={day} className={form.repeatDays.includes(index)?'on':''} aria-pressed={form.repeatDays.includes(index)} onClick={()=>toggleDay(index)}>{day}</button>)}</div>
            <label className="cal-lbl">반복 끝나는 날 <span className="cal-req">*</span><input className="cal-inp" type="date" required min={form.startDate} value={form.repeatUntil} onChange={event=>setForm({...form,repeatUntil:event.target.value})}/></label>
            {form.repeatDays.length&&form.startDate&&form.repeatUntil?<p className="cal-hint">{form.startDate}부터 {form.repeatUntil}까지 매주 {form.repeatDays.map(day=>CAL_DAYS[day]).join('·')}요일에 표시돼요.</p>:null}
          </>:null}
          <label className="cal-lbl">설명 <small>(선택)</small><textarea className="cal-inp" maxLength={1000} value={value('desc')} onChange={event=>setForm({...form,desc:event.target.value})}/></label>
          <div className="classic-personal-actions">
            <button type="button" className="kko-btn-outline" onClick={onBack}>뒤로</button>
            <button type="submit" className="kko-btn-main">{busy?'저장 중…':event?'저장':'등록'}</button>
          </div>
        </fieldset>
      </form>
      <AppToast message={error} error onDismiss={dismissError}/>
      {!busy&&<MobileMenuSlot className="adq-mobile-menu"/>}
    </Modal>;
  }
  const title=inline?(event?'행사 수정':'새 행사 등록'):`${category==='내일정'?'내':category} 일정 ${event?'수정':'등록'}`;
  if(inline)return <section className={styles.reportCard+' '+styles.editor}>
    <h2>{title}</h2><form noValidate onSubmit={save}><fieldset disabled={busy}>
      <label>유형<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
        {!['개강','행사'].includes(form.type)&&<option value={form.type}>{form.type}</option>}
        <option value="개강">개강일</option><option value="행사">행사일</option>
      </select></label>
      {field('title','제목 *',80,true)}
      <div className={styles.editorRow}>
        <label>시작일 *<input type="date" name="startDate" required defaultValue={form.startDate}/></label>
        <label>종료일<input type="date" name="endDate" defaultValue={form.endDate}/></label>
      </div>
      {category==='공식'&&<label className={'cal-hl-opt '+styles.highlight}><input type="checkbox" checked={form.highlight} onChange={e=>setForm({...form,highlight:e.target.checked})}/><span className="cal-hl-dot"/>강조 표시 <small>달력 일정 오른쪽 위에 빨간 불빛 점</small></label>}
      {field('place','장소',60)}
      <label>주관 부서<input maxLength={30} placeholder="예: 전도부, 부녀회 3지역" value={form.hostDept} onChange={e=>setForm({...form,hostDept:e.target.value})}/></label>
      <div className={styles.editorContact}><span>문의 <small>(일정 팝업에 "문의) 이름 전화"로 보여요)</small></span><div className={styles.editorRow}>
        <input aria-label="문의 이름" placeholder="홍길동" maxLength={20} value={value('contactName')} onChange={e=>setForm({...form,contactName:e.target.value})}/>
        <input aria-label="문의 전화번호" placeholder="010-0000-0000" inputMode="tel" maxLength={20} value={value('contactPhone')} onChange={e=>setForm({...form,contactPhone:e.target.value})}/>
      </div></div>
      <div className={styles.editorPlan}>
        <label><em className="cal-w">대상자</em>누구를 위한 행사인가요?<textarea rows={2} maxLength={100} placeholder="예: 20~30대 직장인, 대학 새내기, 구역 섭외자" value={value('audience')} onChange={e=>setForm({...form,audience:e.target.value})}/></label>
        <label><em className="cal-w">어떻게</em>진행 방식<textarea rows={2} maxLength={300} placeholder="예: 부스 체험 + 설문, 2인 1조 노방, 강연 후 1:1 상담" value={value('method')} onChange={e=>setForm({...form,method:e.target.value})}/></label>
        <label><em className="cal-w">목적</em>이 행사의 목적<textarea rows={2} maxLength={300} placeholder="예: 섭외 집중, 복음방 연결, 센터 소개" value={value('purpose')} onChange={e=>setForm({...form,purpose:e.target.value})}/></label>
      </div>
      {field('desc','그 밖의 안내',1000,false,true)}
      <ErrorNote message={error}/><div className={styles.editorActions}>
        <button type="button" className="secondary" onClick={onClose}>취소</button>
        <button className="primary">{busy?'저장 중…':event?'수정 저장':'등록'}</button>
        {event&&<button type="button" className="danger" onClick={()=>{if(window.confirm('이 행사를 삭제할까요? 신청 내역도 함께 삭제됩니다.'))void erase();}}>삭제</button>}
      </div>
    </fieldset></form>
  </section>;
  return <Modal title={title} sheetTitleId={headingId} variant="sheet" busy={busy} onClose={onClose}>
    <form className="classic-personal-editor classic-public-calendar-editor" noValidate onSubmit={save}><h3 id={headingId}>{title}</h3><fieldset disabled={busy}>
      {category==='공식'&&<><div className="cal-lbl">유형 <span className="cal-req">*</span></div><div className="cal-seg" role="group" aria-label="유형">{['개강','행사'].map(type=><button type="button" key={type} className={form.type===type?'on':''} aria-pressed={form.type===type} onClick={()=>setForm({...form,type})}>{type}</button>)}</div></>}
      <div className="cal-5w-guide">📝 <b>누가 · 언제 · 어디서 · 무슨 행사를 · 어떻게 · 어떤 목적으로</b> 하는지 순서대로 적어 주세요.</div>
      <label className="cal-lbl"><em className="cal-w">무엇을</em>행사 이름 <span className="cal-req">*</span><input className="cal-inp" maxLength={80} required placeholder="예: 가을 소리마켓(플리마켓 & 음악회)" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <div className="classic-personal-dates">
        <label className="cal-lbl"><em className="cal-w">언제</em>시작일 <span className="cal-req">*</span><input className="cal-inp" type="date" required value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></label>
        <label className="cal-lbl" style={{visibility:repeat?'hidden':undefined}}>종료일<input className="cal-inp" type="date" min={form.startDate} value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></label>
      </div>
      <div className="cal-lbl">반복</div><div className="cal-seg" role="group" aria-label="반복"><button type="button" className={!repeat?'on':''} aria-pressed={!repeat} onClick={()=>toggleRepeat(false)}>반복 안 함</button><button type="button" className={repeat?'on':''} aria-pressed={repeat} onClick={()=>toggleRepeat(true)}>매주 반복</button></div>
      {repeat&&<><div className="cal-lbl">요일 <small>(여러 개 선택 가능)</small></div><div className="cal-seg cal-wd" role="group" aria-label="반복 요일">{CAL_DAYS.map((day,i)=><button type="button" key={day} className={form.repeatDays.includes(i)?'on':''} aria-pressed={form.repeatDays.includes(i)} onClick={()=>toggleDay(i)}>{day}</button>)}</div><label className="cal-lbl">반복 끝나는 날 <span className="cal-req">*</span><input className="cal-inp" type="date" required min={form.startDate} value={form.repeatUntil} onChange={e=>setForm({...form,repeatUntil:e.target.value})}/></label>{!!form.repeatDays.length&&form.startDate&&form.repeatUntil&&<div className="cal-hint">{form.startDate}부터 {form.repeatUntil}까지 매주 {form.repeatDays.map(day=>CAL_DAYS[day]).join('·')}요일에 표시돼요.</div>}</>}
      {category==='부서'&&<>
        <div className="cal-lbl">부서 <span className="cal-req">*</span></div>
        {form.dept?<div className="cal-inp classic-calendar-fixed-dept">{CAL_VIEWS.find(([key])=>key===form.dept)?.[1]||form.dept}</div>:<div className="cal-seg" role="group" aria-label="부서">{CAL_VIEWS.filter(([key])=>key&&(data.deptManager==='all'||data.deptManager===key)).map(([key,label])=><button type="button" key={key} onClick={()=>setForm({...form,dept:key})}>{label}</button>)}</div>}
        <div className="cal-lbl">지역 <small>(선택 — 비우면 부서 전체 일정)</small></div><div className="cal-seg" role="group" aria-label="지역">{[...new Set([...CAL_REGIONS,form.region].filter(Boolean))].map(region=><button type="button" key={region} className={form.region===region?'on':''} aria-pressed={form.region===region} onClick={()=>setForm({...form,region:form.region===region?'':region})}>{region}</button>)}</div>
        <div className="cal-hint">그 부서 탭 달력에 초록색으로 보이고, 지역을 고르면 "1지역) 제목"처럼 앞에 붙어요.</div>
      </>}
      {category==='공식'&&<label className="cal-hl-opt"><input type="checkbox" checked={form.highlight} onChange={e=>setForm({...form,highlight:e.target.checked})}/><span className="cal-hl-dot" style={{margin:0}}/>강조 표시 <small>달력 일정 오른쪽 위에 빨간 불빛 점</small></label>}
      <label className="cal-lbl"><em className="cal-w">어디서</em>장소<input className="cal-inp" maxLength={60} placeholder="예: 덕진동센터, 인후교회 앞" value={value('place')} onChange={e=>setForm({...form,place:e.target.value})}/></label>
      <label className="cal-lbl"><em className="cal-w">누가</em>주관 부서 <span className="cal-req">*</span><input className="cal-inp" maxLength={30} required placeholder="예: 전도부, 부녀회 3지역, 청년회 문화부" value={form.hostDept} onChange={e=>setForm({...form,hostDept:e.target.value})}/></label>
      <div className="cal-lbl">문의 <span className="cal-req">*</span> <small>— 일정 팝업에 "문의) 이름 전화"로 보여요</small></div><div className="classic-calendar-contact-fields">
        <input className="cal-inp" aria-label="문의 이름" maxLength={20} required placeholder="홍길동" value={value('contactName')} onChange={e=>setForm({...form,contactName:e.target.value})}/><input className="cal-inp" aria-label="문의 전화번호" maxLength={20} required inputMode="tel" placeholder="010-0000-0000" value={value('contactPhone')} onChange={e=>setForm({...form,contactPhone:e.target.value})}/>
      </div>
      {([['audience','대상자','누구를 위한 행사인가요?','예: 20~30대 직장인, 대학 새내기, 구역 섭외자',100],['method','어떻게','진행 방식','예: 부스 체험 + 설문, 2인 1조 노방, 강연 후 1:1 상담',300],['purpose','목적','이 행사의 목적','예: 섭외 집중, 복음방 연결, 센터 소개',300]] as const).map(([key,label,help,placeholder,max])=><label className="cal-lbl classic-calendar-plan-input" key={key}><em className="cal-w">{label}</em>{help}<textarea className="cal-inp" rows={2} maxLength={max} placeholder={placeholder} value={value(key)} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
      <label className="cal-lbl">그 밖의 안내 <small>(선택)</small><textarea className="cal-inp" maxLength={1000} value={value('desc')} onChange={e=>setForm({...form,desc:e.target.value})}/></label>
      <div className="classic-personal-actions"><button type="button" className="kko-btn-outline" onClick={onBack}>뒤로</button><button className="kko-btn-main">{busy?'저장 중…':event?'저장':'등록'}</button></div>
    </fieldset></form><AppToast message={error} error onDismiss={dismissError}/>{!busy&&<MobileMenuSlot className="adq-mobile-menu"/>}
  </Modal>;
}
