'use client';
import {useCallback,useId,useState} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,Modal} from '../Ui';
import {attendanceDistricts,attendanceLabel,districtLabel} from '../../lib/attendance';
import {affectsAttendanceAnswers,attendanceForm,attendanceFormBody,MEETING_ORGS,WEEKDAYS,DEPARTMENT_OPTIONS,type AdminMeeting,type AttendSeries,type AttendanceForm} from '../../lib/attendance-admin';
import {useAttendanceTask} from './useAttendanceTask';
const openOptions=[0,10,20,30,60,120];
export default function MeetingForm({value,repeat,onClose,onSaved}:{value:AdminMeeting|AttendSeries|null;repeat:boolean;onClose:()=>void;onSaved:(message:string)=>void}){
 const {request}=useMember(),task=useAttendanceTask(),[f,setF]=useState(()=>attendanceForm(value,repeat)),[confirm,setConfirm]=useState(false);
 const titleId=useId();
 const title=repeat?(value?'정기 교육 수정':'정기 교육 만들기 (매주 반복)'):(value?'모임 수정':'새 모임 만들기');
 const districts=attendanceDistricts(f.org),orgLabel=attendanceLabel({org:f.org});
 const {setError}=task;
 const dismissError=useCallback(()=>setError(''),[setError]);
 const put=<K extends keyof AttendanceForm>(key:K,v:AttendanceForm[K])=>{setF(old=>({...old,[key]:v}));setConfirm(false);};
 const updateQuestion=(index:number,fields:Partial<AttendanceForm['questions'][number]>)=>put('questions',f.questions.map((q,i)=>i===index?{...q,...fields}:q));
 const addQuestion=(department=false)=>put('questions',[...f.questions,{id:'',key:crypto.randomUUID(),label:department?'소속 부서':'',type:'choice',required:department,options:[],optionsText:department?DEPARTMENT_OPTIONS.join(', '):''}]);
 const hasRecords=!!value&&'count'in value&&value.count>0;
 function save(){
  const body=attendanceFormBody(f);
  if(!body.title.trim()){setError('모임 이름을 입력해 주세요.');return;}
  if(repeat&&!f.weekdays.length){setError('반복할 요일을 골라 주세요.');return;}
  if(repeat&&!body.slots.some(s=>s.start&&s.end)){setError('교육 타임(시작~끝)을 넣어 주세요. 그 시간에만 출석이 열려요.');return;}
  if(body.slots.some(s=>!s.start||!s.end||s.end<=s.start)){setError('타임마다 시작과 끝을 넣고, 끝이 시작보다 뒤여야 해요.');return;}
  const bad=body.questions.find(q=>q.type!=='text'&&!q.options.length);
  if(bad){setError(`"${bad.label}" 문항의 보기를 입력해 주세요.`);return;}
  if(hasRecords&&value&&!confirm&&affectsAttendanceAnswers(value.questions,body.questions)){setConfirm(true);return;}
  void task.run(async()=>{
   await request(repeat?'saveAttendSeries':'saveAttendMeeting',repeat?{series:body}:{meeting:body});
   if(!task.active())return;
   const message=repeat
    ? value?'정기 교육을 수정했어요. 오늘·앞으로의 출석에 반영돼요.':'정기 교육을 만들었어요. [QR 띄우기]의 QR을 매주 그대로 쓰세요.'
    : value?'모임을 수정했어요.':'모임을 만들었어요. [QR 띄우기]로 출석을 받으세요.';
   onSaved(message);
  });
 }
 return <Modal variant="sheet" title={title} sheetTitleId={titleId} onClose={onClose} busy={task.busy}><form className="att-sheet att-admin-form" noValidate onSubmit={e=>{e.preventDefault();save();}}><fieldset disabled={task.busy}>
 <h2 className="att-title" id={titleId}>{title}</h2>
 {repeat?<p>QR 한 장을 계속 써요. 고른 요일의 정한 타임(오전·저녁 등)에만 출석이 열리고, 끝나면 그날 출석이 자동 마감·서머리돼요.</p>:null}
 <label>모임 이름<input required maxLength={80} placeholder="예) 10월 교사 교육" value={f.title} onChange={e=>put('title',e.target.value)}/></label>
 <label>모임 부서<select value={f.org} onChange={e=>{setF({...f,org:e.target.value,district:''});setConfirm(false);}}>{MEETING_ORGS.map(org=><option value={org} key={org}>{org==='전체'?'전체 (모든 부서)':attendanceLabel({org})||'선택 안 함'}</option>)}</select></label>
 {districts.length?<div role="group" aria-label="모임 지역"><strong>지역 </strong><span className="att-muted">(고르지 않으면 {orgLabel} 전체)</span><div className="att-org-chips">{districts.map(d=><button type="button" key={d} className={'att-opt'+(f.district===d?' on':'')} aria-pressed={f.district===d} onClick={()=>put('district',f.district===d?'':d)}>{districtLabel(d)}</button>)}</div></div>:f.org?<p className="att-muted">{f.org==='교역자'?'교역자는 지역 구분 없이 한 부서로 출석을 받아요.':'이 모임은 지역 구분 없이 출석을 받아요.'}</p>:null}
 <label className="checkbox-label"><input type="checkbox" checked={f.askDistrict} onChange={e=>{const on=e.target.checked;setF({...f,askDistrict:on,questions:on?f.questions.filter(q=>!(q.label==='소속 부서'&&q.optionsText.split(/[,，\n]/).map(v=>v.trim()).join()===DEPARTMENT_OPTIONS.join())):f.questions});setConfirm(false);}}/>지역별 집계·내보내기 표시</label><label className="checkbox-label"><input type="checkbox" checked={f.askDept} onChange={e=>put('askDept',e.target.checked)}/>24부서 집계·내보내기 표시</label><p className="help">교사의 소속·지역은 명단과 모임 설정을 기준으로 기록해요. 비교사는 부서와 지역을 직접 선택해요.</p>
 {repeat?<fieldset className="att-form-section"><legend>반복 요일</legend><div className="attendance-options">{WEEKDAYS.map((day,i)=><button type="button" key={day} aria-pressed={f.weekdays.includes(i)} className={f.weekdays.includes(i)?'primary':'secondary'} onClick={()=>put('weekdays',f.weekdays.includes(i)?f.weekdays.filter(n=>n!==i):[...f.weekdays,i].sort())}>{day}</button>)}</div></fieldset>:<label>날짜<input type="date" required value={f.date} onChange={e=>put('date',e.target.value)}/></label>}
 {!repeat?<><label className="att-toggle"><input type="checkbox" checked={f.selfCheck} onChange={e=>{
  const on=e.target.checked;
  const code=on&&!f.attendCode?String(1000+Math.floor(Math.random()*9000)):f.attendCode;
  setF({...f,selfCheck:on,attendCode:code});
  setConfirm(false);
 }}/><span><b>앱 버튼 출석(줌·단회 모임)</b><small>모임 시간에 교사광장 나의교실에 출석 버튼이 떠요 · 로그인한 분 모두에게 보임</small></span></label>{f.selfCheck?<label>출석 번호 <span className="att-muted">(숫자 4~6자리 · 사회자가 모임 중에 알려 줌 · 비우면 번호 없이 버튼만)</span><input aria-label="출석 번호" inputMode="numeric" maxLength={6} placeholder="예) 4827" value={f.attendCode} onChange={e=>put('attendCode',e.target.value.replace(/\D/g,''))}/></label>:null}</>:null}
 <label>장소<input maxLength={80} value={f.place} onChange={e=>put('place',e.target.value)}/></label><fieldset className="att-form-section"><legend>교육 시간</legend><p className="help">어느 타임에 와도 그날 출석은 한 번이에요.{repeat?' 타임 사이에는 출석을 받지 않아요.':' 시간을 모두 비우면 하루 종일 출석을 받아요.'}</p>{f.slots.map((s,i)=><div className="att-form-row" key={i}><label>{i+1}타임 시작<input type="time" value={s.start} onChange={e=>put('slots',f.slots.map((t,j)=>j===i?{...t,start:e.target.value}:t))}/></label><label>{i+1}타임 끝<input type="time" value={s.end} onChange={e=>put('slots',f.slots.map((t,j)=>j===i?{...t,end:e.target.value}:t))}/></label>{f.slots.length>1?<button type="button" className="secondary" aria-label={`${i+1}타임 삭제`} onClick={()=>put('slots',f.slots.filter((_,j)=>j!==i))}>빼기</button>:null}</div>)}{f.slots.length<5?<button type="button" className="secondary" onClick={()=>put('slots',[...f.slots,{start:'',end:''}])}>타임 추가</button>:null}</fieldset>
 <label>출석 받기 시작<select value={f.openBefore} onChange={e=>put('openBefore',Number(e.target.value))}>{(openOptions.includes(f.openBefore)?openOptions:[...openOptions,f.openBefore]).map(minutes=><option value={minutes} key={minutes}>{minutes?`시작 ${minutes}분 전부터`:'시작 시간부터'}</option>)}</select></label><h3>출석 설문 문항</h3>
 {f.questions.map((q,i)=><fieldset className="att-form-question" key={q.key}><legend>질문 {i+1}</legend><label>질문 {i+1} 내용<input maxLength={120} value={q.label} onChange={e=>updateQuestion(i,{label:e.target.value})}/></label><label>질문 {i+1} 형식<select value={q.type} onChange={e=>updateQuestion(i,{type:e.target.value as typeof q.type})}><option value="choice">하나 고르기</option><option value="multi">여러 개 고르기</option><option value="text">글로 쓰기</option></select></label>{q.type!=='text'?<label>질문 {i+1} 보기 (쉼표로 구분)<input value={q.optionsText} onChange={e=>updateQuestion(i,{optionsText:e.target.value})}/></label>:null}<label className="checkbox-label"><input type="checkbox" checked={q.required} onChange={e=>updateQuestion(i,{required:e.target.checked})}/>질문 {i+1} 필수</label><button type="button" className="text-button" onClick={()=>put('questions',f.questions.filter((_,j)=>j!==i))}>질문 {i+1} 삭제</button></fieldset>)}
 <div className="att-actions"><button type="button" className="secondary" disabled={f.questions.length>=20} onClick={()=>addQuestion()}>문항 추가</button><button type="button" className="secondary" disabled={f.questions.length>=20} onClick={()=>addQuestion(true)}>소속 부서 문항 추가</button></div>
 {confirm?<p role="alert" className="notice">이미 출석한 사람이 있어요. 바꾸기 전 문항과 답변은 이력에 남아요. 변경 내용을 확인한 뒤 한 번 더 저장해 주세요.</p>:null}
 <AppToast message={task.error} error onDismiss={dismissError}/>
 <div className="att-actions"><button type="button" className="kko-btn-outline" style={{flex:1}} onClick={onClose}>취소</button><button className="kko-btn-main" style={{flex:2}}>{task.busy?'저장 중…':value?'수정 저장':repeat?'정기 교육 만들기':'모임 만들기'}</button></div></fieldset></form></Modal>;
}
