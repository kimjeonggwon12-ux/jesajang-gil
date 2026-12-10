'use client';
import {appStorage} from '../../../shared/app-path.mjs';
import {useCallback,useEffect,useRef,useState} from 'react';
import {callApi} from '../../lib/api';
import {AppToast} from '../Ui';
import {ATTEND_ORGS,attendanceDistricts,districtLabel,attendanceLabel,attendanceWhen,attendancePick,attendanceAnswer,attendanceAnswerQuestions,attendanceQuestionLabel,missingAttendanceAnswer,type AttendanceData,type AttendanceMine,type AttendanceIdentity} from '../../lib/attendance';
type Reply=AttendanceData&{badLogin?:boolean;error?:string};
export default function AttendanceCheck({titleId,meetingId,method,identity,current,onChange}:{titleId:string;meetingId:string;method:string;identity:AttendanceIdentity;current:()=>boolean;onChange:()=>void}){
 const [notice,setNotice]=useState('');
 const [surveyChanged,setSurveyChanged]=useState(false);
 const [data,setData]=useState<AttendanceData|null>(null),[error,setError]=useState(''),[submitFailed,setSubmitFailed]=useState(false),[loadError,setLoadError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0),[answers,setAnswers]=useState<Record<string,string|string[]>>({}),[guest,setGuest]=useState(()=>{let org='',district='';try{const saved=JSON.parse(appStorage(localStorage).getItem('att_guest:'+identity.memberId)||'{}');if(ATTEND_ORGS.includes(saved.org)){org=saved.org;if(attendanceDistricts(org).includes(String(saved.district)))district=String(saved.district);}}catch{}return {org,district,name:identity.name};});
 const sessionSeen=useRef<string|undefined>(undefined),alive=useRef(false),busyRef=useRef(false),automatic=useRef(false),refreshingSurvey=useRef(false),read=useRef<{attempt:number;promise:Promise<Reply>}|null>(null);
 const valid=useCallback(()=>alive.current&&current(),[current]);
 const submit=useCallback(async(value:AttendanceData,response:Record<string,string|string[]>,person:typeof guest)=>{
  if(busyRef.current||!valid())return;setSubmitFailed(false);
  const missing=missingAttendanceAnswer(value.meeting.questions,response);if(missing){setError(`“${missing.label}” 항목에 답해 주세요.`);return;}
  if(value.me?.guest&&(!person.org||(!person.district&&attendanceDistricts(person.org).length)||!person.name.trim())){setError('부서와 지역, 이름을 확인해 주세요.');return;}
  const code=value.meeting.needCode?(window.prompt('사회자가 알려 준 출석 번호를 넣어 주세요')||'').replace(/\D/g,''):'';
  if(value.meeting.needCode&&!code)return;
  busyRef.current=true;setBusy(true);setError('');
  try{const result=await callApi<{record:AttendanceMine;already?:boolean;badCode?:boolean;surveyChanged?:boolean}>('submitAttendance',{meetingId:value.meeting.meetingId,sessionStart:value.meeting.sessionStart,surveyVersion:value.meeting.surveyVersion,memberId:identity.memberId,name:identity.name,answers:response,code,method,pickOrg:'',pickDistrict:'',dept24:'',...(value.me?.guest?{guest:true,name:person.name.replace(/\s/g,''),guestOrg:person.org,guestDistrict:person.district}:{})},identity.token);if(!valid())return;
   if(result.surveyChanged&&result.error){setSurveyChanged(true);setError(result.error);return;}
   if(result.badCode&&result.error){setError(result.error);return;}
   if(result.error)throw Error(result.error);if(!result.record)throw Error('출석 결과를 확인하지 못했어요. 다시 눌러 확인해 주세요.');if(value.me?.guest){try{appStorage(localStorage).setItem('att_guest:'+identity.memberId,JSON.stringify({org:person.org,district:person.district}));}catch{}}setData({...value,mine:result.record});
   const late='late' in result.record ? result.record.late : '';
   setNotice(result.already?'이미 출석했어요.':late?.includes('지각')?late+'입니다.':'정상 출석했어요!');}
  catch(e){if(valid()){setSubmitFailed(true);setError(e instanceof Error?e.message:'출석 결과를 확인하지 못했어요. 다시 시도해 주세요.');}}
  finally{busyRef.current=false;if(valid())setBusy(false);}
 },[identity,method,valid]);
 useEffect(()=>{alive.current=true;setLoading(true);setLoadError('');
  if(!read.current||read.current.attempt!==attempt)read.current={attempt,promise:callApi<Reply>('getAttendMeeting',{meetingId,memberId:identity.memberId,name:identity.name,...(refreshingSurvey.current?{fresh:true}:{})},identity.token)};
  read.current.promise.then(value=>{
   if(!valid())return;
   if(value.error)throw Error(value.error);
   if(sessionSeen.current!==value.meeting.sessionStart)setAnswers({});
   else setAnswers(previous=>Object.fromEntries(value.meeting.questions.filter(q=>Object.hasOwn(previous,q.id)).map(q=>[q.id,previous[q.id]])));
   sessionSeen.current=value.meeting.sessionStart;
   if(refreshingSurvey.current){refreshingSurvey.current=false;setSurveyChanged(false);setError('');}
   setData(value);
   setLoading(false);
   if(!automatic.current&&!value.mine&&value.meeting.open&&!value.meeting.questions.length&&!value.meeting.needCode&&!value.me?.guest){automatic.current=true;void submit(value,{},guest);}
  }).catch(e=>{
   if(!valid())return;
   const message=e instanceof Error?e.message:'출석 정보를 불러오지 못했어요.';
   if(refreshingSurvey.current)setError(message);
   else setLoadError(message);
   setLoading(false);
  });
  return()=>{alive.current=false;};
 // guest/answers 편집은 조회나 자동 출석을 다시 시작하지 않는다.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[attempt,identity,meetingId,valid,submit]);
 const m=data?.meeting,mine=data?.mine,limited=!!mine&&'limited'in mine;
 const who=(record?:Exclude<AttendanceMine,{limited:true}>)=>{const text=[record?attendancePick(record):data?.me?.label,data?.me?.position].filter(Boolean).join(' · ');return text?<div className="att-ans"><span>내 부서·지역</span><b>{text}</b></div>:null;};
 return <section className="att-sheet">
  <AppToast message={notice} onDismiss={()=>setNotice('')}/>
  {m?<><div className="att-title" id={titleId}>{m.title}</div>{attendanceLabel(m)?<div style={{marginTop:4}}><span className="att-org">{attendanceLabel(m)}</span></div>:null}<div className="att-muted">{attendanceWhen(m)}{m.place?' · '+m.place:''}</div></>:<span className="sr-only" id={titleId}>모임 출석</span>}
  {!mine&&m?.sessionLabel?<p><strong>{m.sessionLabel} 출석</strong></p>:null}
  {loading?<div className="att-muted" role="status" style={{padding:'30px 0',textAlign:'center'}}>출석 정보를 불러오는 중...</div>:loadError?<><div className="att-result" role="alert"><div className="att-big">⚠️</div><b>{loadError}</b></div><button className="att-link" onClick={()=>setAttempt(n=>n+1)}>다시 확인</button><button className="att-link" onClick={onChange}>이름·번호 다시 입력</button></>:mine?<>
   <div className="att-result"><div className="att-big" aria-hidden="true">{!limited&&mine.late?.includes('지각')?'⏰':'✅'}</div><b role="status">{limited?'이미 출석했어요.':'출석 완료'}</b>
    {limited?<div className="att-muted">이전 설문 답변은 본인 계정으로 로그인하면 확인할 수 있어요.</div>:<>{mine.late?<div className={'att-late att-late-big'+(mine.late.includes('지각')?' is-late':'')}>{mine.late.includes('지각')?mine.late+'입니다.':'정상 출석'}</div>:null}<div className="att-muted">{mine.at.slice(5,16).replace('-','/')}에 출석했어요.</div></>}
   </div>
   {!limited?<>{who(mine)}{mine.tierUpdatePending?<p className="notice">출석은 저장했지만 등급 반영은 완료하지 못했어요. 출석을 다시 제출하지 않아도 됩니다.</p>:mine.tierNow?<p className="notice">활동교사로 바뀌었어요.</p>:null}{m?attendanceAnswerQuestions(m,[mine]).map(q=><div className="att-ans" key={q.id}><span>{attendanceQuestionLabel(q)}</span><b>{attendanceAnswer(mine.answers[q.id])||'-'}</b></div>):null}</>:null}
  </>:m&&!m.open?<div className="att-result" role="status"><div className="att-big">⏰</div><b>{m.reason||'지금은 출석을 받지 않아요.'}</b></div>:data&&m?<form noValidate onSubmit={e=>{e.preventDefault();if(!surveyChanged)void submit(data,answers,guest);}}><fieldset disabled={busy}>
   {data.me?.guest?<div className="att-guest"><div className="att-guest-h">🙋 교사 명단에 없는 분이에요</div><div className="att-guest-p">교자장부청 <b>부서와 지역</b>을 고르고 <b>이름</b>을 쓰면, 그 지역 출석으로 똑같이 집계돼요.</div>{data.me.sameName?.length?<p className="att-guest-warn">교사 명단에 같은 이름({data.me.sameName.join(', ')})이 있어요. 교사라면 고유번호가 틀렸을 수 있어요. <button type="button" className="att-guest-link" onClick={onChange}>고유번호 다시 넣기</button></p>:null}
    <div className="att-q"><div className="att-q-l">교자장부청 부서 <i>*</i></div><div className="att-opts">{ATTEND_ORGS.map(org=><button type="button" key={org} className={'att-opt'+(guest.org===org?' on':'')} aria-pressed={guest.org===org} onClick={()=>setGuest({...guest,org,district:''})}>{attendanceLabel({org})}</button>)}</div></div>
    {attendanceDistricts(guest.org).length?<div className="att-q"><div className="att-q-l">지역 <i>*</i></div><div className="att-org-chips">{attendanceDistricts(guest.org).map(d=><button type="button" key={d} className={'att-opt'+(guest.district===d?' on':'')} aria-pressed={guest.district===d} onClick={()=>setGuest({...guest,district:d})}>{districtLabel(d)}</button>)}</div></div>:null}
    <label className="att-q"><span className="att-q-l">이름 <i>*</i></span><input className="cal-inp" aria-label="출석할 이름" required autoComplete="name" maxLength={20} value={guest.name} onChange={e=>setGuest({...guest,name:e.target.value})}/></label>
   </div>:<><div className="att-who">👤 {identity.name} 님으로 출석합니다</div>{who()}</>}
   {data.me?.late?.includes('지각')?<div className="att-late is-late">지금 출석하면 {data.me.late}이에요.</div>:null}
   {m.questions.map(q=><fieldset className="att-q" key={q.id}><legend className="att-q-l">{q.label}{q.required?<i> *</i>:null}{q.type==='multi'?<small> (여러 개 선택)</small>:null}</legend>{q.type==='text'?<textarea className="cal-inp" aria-label={q.label} placeholder="입력해 주세요" maxLength={500} value={typeof answers[q.id]==='string'?answers[q.id]:''} onChange={e=>setAnswers({...answers,[q.id]:e.target.value})}/>:<div className="att-opts">{q.options.map(o=>{const selected=q.type==='multi'?Array.isArray(answers[q.id])&&(answers[q.id] as string[]).includes(o):answers[q.id]===o;return <button type="button" aria-pressed={selected} className={'att-opt'+(selected?' on':'')} key={o} onClick={()=>{const old=Array.isArray(answers[q.id])?answers[q.id] as string[]:[];setAnswers({...answers,[q.id]:q.type==='multi'?(selected?old.filter(v=>v!==o):[...old,o]):selected?'':o});}}>{o}</button>;})}</div>}</fieldset>)}
   {error?<p className="error" role="alert">{error}{submitFailed?<><br/>연결이 끊겼다면 같은 출석을 다시 눌러 확인할 수 있어요.</>:null}</p>:null}{surveyChanged?<button type="button" className="kko-btn-main" style={{width:'100%',marginTop:18}} onClick={()=>{automatic.current=true;refreshingSurvey.current=true;setAttempt(n=>n+1);}}>현재 문항 다시 확인</button>:<button type="submit" className="kko-btn-main" style={{width:'100%',marginTop:18}}>{busy?'출석을 처리하고 있어요…':m.questions.length?'✔ 설문 내고 출석':'✔ 출석하기'}</button>}
  </fieldset></form>:null}
  {m&&!mine&&m.slots.length>1?<button type="button" className="att-link" disabled={busy||loading||surveyChanged} onClick={()=>{automatic.current=true;setError('');setAttempt(n=>n+1);}}>현재 타임 다시 확인</button>:null}
 </section>;
}
