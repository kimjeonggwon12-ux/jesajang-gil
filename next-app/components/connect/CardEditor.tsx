'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useCallback,useId,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {useMember} from '../MemberArea';
import {AppToast,ImageZoom} from '../Ui';
import {CONNECT_ROLES,CONNECT_ITEMS,COOP_ITEMS,CONNECT_LANGS,CONNECT_TARGETS,CONNECT_FIELDS,cardPhoto,splitIntroduction,type ConnectCard} from '../../lib/connect';
import {imageSource} from '../../lib/activity-photo';

const schedules=[['언제나','✨ 언제나 가능'],['상의','💬 상의 후 결정'],['등록','📅 일정 등록']];
const cooperation=COOP_ITEMS.filter(item=>!CONNECT_ITEMS.includes(item));

export function Choices({title,options,values,onChange,disabled=false,prefix=''}:{title:ReactNode;options:string[];values:string[];onChange:(values:string[])=>void;disabled?:boolean;prefix?:string}){
 return <fieldset className="connect-choices classic-connect-choices" disabled={disabled}>
  <legend>{title}</legend>
  <div className="cn-seg small">{options.map(option=>{
   const selected=values.includes(option);
   return <button type="button" key={option} className={selected?'on':''} aria-pressed={selected}
    onClick={()=>onChange(selected?values.filter(value=>value!==option):[...values,option])}>{prefix}{option}</button>;
  })}</div>
 </fieldset>;
}

export default function CardEditor({initial,exists,onSaved,onRemoved,onChanged}:{initial:ConnectCard;exists:boolean;onSaved:(card:ConnectCard)=>void;onRemoved:()=>void;onChanged:()=>void}){
 const {request}=useMember();
 const [card,setCard]=useState(initial);
 const [introduction,setIntroduction]=useState([initial.oneLiner,initial.intro].filter(Boolean).join('\n'));
 const [busy,setBusy]=useState(false);
 const [uploading,setUploading]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [invalid,setInvalid]=useState('');
 const dismissNotice=useCallback(()=>{setError('');setMessage('');setInvalid('');},[]);
 const [zoom,setZoom]=useState(false);
 const pending=useRef(false);
 const formHost=useRef<HTMLDivElement>(null);
 const nameId=useId(),phoneId=useId();

 function field<K extends keyof ConnectCard>(key:K,value:ConnectCard[K]){
  setCard(previous=>({...previous,[key]:value}));
 }
 function need(message:string,field:string){
  setError(message);setMessage('');setInvalid(field);
  const element=formHost.current?.querySelector<HTMLInputElement>(`[data-card-field="${field}"]`);
  element?.scrollIntoView({behavior:'smooth',block:'center'});
  element?.focus({preventScroll:true});
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(pending.current)return;
  if(!card.name.trim())return need('이름을 입력해주세요.','name');
  if(!card.phone.trim())return need('전화번호를 입력해주세요.','phone');
  if(!card.schedType)return need('활동 가능 일정을 선택해주세요.','schedule');
  if(card.schedType==='등록'&&(!card.from||!card.to))return need('가능 기간(시작일~종료일)을 입력해주세요.',card.from?'to':'from');
  if(card.schedType==='등록'&&card.to<card.from)return need('종료일은 시작일보다 빠를 수 없습니다.','to');
  pending.current=true;
  setBusy(true);
  setError('');
  setMessage('');
  try{
   const result=await request<{card:ConnectCard}>('saveConnectCard',{data:{...card,...splitIntroduction(introduction)}});
   setCard(result.card);
   setIntroduction([result.card.oneLiner,result.card.intro].filter(Boolean).join('\n'));
   onSaved(result.card);
   setMessage(exists?'내 명함을 업데이트했어요.':'등록했어요! 이제 활동신청자에 노출돼요.');
  }catch(e){setError((e as Error).message);}
  finally{pending.current=false;setBusy(false);}
 }
 async function photo(file?:File){
  if(pending.current)return;
  pending.current=true;
  setBusy(true);
  setUploading(true);
  setError('');
  setMessage('');
  try{
   const url=file?await cardPhoto(file):'';
   if(exists){
    const result=await request<{card:ConnectCard}>('setConnectCardPhoto',{photoUrl:url});
    setCard(previous=>({...previous,photoUrl:result.card.photoUrl,updatedAt:result.card.updatedAt}));
    onChanged();
    setMessage(url?'명함 사진을 바꿨어요.':'명함 사진을 지웠어요.');
   }else{
    field('photoUrl',url);
   }
  }catch(e){setError((e as Error).message);}
  finally{pending.current=false;setUploading(false);setBusy(false);}
 }
 async function remove(){
  if(pending.current)return;
  pending.current=true;
  setBusy(true);
  setError('');
  try{await request('deleteConnectCard');onRemoved();}
  catch(e){setError((e as Error).message);}
  finally{pending.current=false;setBusy(false);}
 }

 return <>
  <div className="pz-case-banner cn-card-banner"><div className="pz-cb-main">
   <div className="pz-cb-eye"><b>EVENT</b>내 명함을 잘 꾸민 교사께 커피 쿠폰!</div>
   <div className="pz-cb-t">명함을 꾸미면<br/><span>함께할 교사</span>와 연결돼요</div>
   <div className="pz-cb-s">사진·기능·소개 멘트까지 정성껏 채운 명함을 골라 <b>☕ 커피 쿠폰</b>을 드려요. 등록한 명함은 활동신청자 목록에 올라가요.</div>
   <div className="cn-cb-chk"><span>📷 사진</span><span>🛠 기능</span><span>💬 소개 멘트</span></div>
   <button type="button" className="pz-cb-btn" onClick={()=>formHost.current?.scrollIntoView({behavior:'smooth',block:'start'})}>✍️ 내 명함 꾸미고 쿠폰 받기</button>
   <span className="pz-cb-art" aria-hidden="true"><i>☕</i><b>COUPON</b><small>우수 명함</small></span>
  </div></div>
  <div ref={formHost} className="classic-card-editor">
   <h2 className="cn-sec-title">{exists?'내 명함':'내 명함 만들기'}</h2>
   {exists&&<p className="cn-hint classic-card-existing">
    이미 등록된 명함이에요. 새로 쌓이지 않고, 고친 내용이 기존 명함에 업데이트돼요.{card.updatedAt&&' (마지막 수정 '+card.updatedAt.slice(0,16)+')'}
   </p>}
   <form onSubmit={save} noValidate>
    <fieldset className="connect-form" disabled={busy}>
     <div className="kko-card classic-card-editor-panel">
      <div className="cn-idrow">
       {card.photoUrl?<button type="button" className="cn-photobox photo-button" onClick={()=>setZoom(true)} aria-label="내 명함 사진 확대">
        <img src={appPath(imageSource(card.photoUrl))} alt="내 명함 사진"/>
       </button>:<div className="cn-photobox" aria-hidden="true">👤</div>}
       <div className="cn-idfields">
        <label className="cn-lbl" htmlFor={nameId}>이름 <span className="cn-req">*</span></label>
        <input id={nameId} className="kko-input" data-card-field="name" aria-invalid={invalid==='name'||undefined} value={card.name} maxLength={30} required onChange={e=>field('name',e.target.value)}/>
        <label className="cn-lbl" htmlFor={phoneId}>전화번호 <span className="cn-req">*</span></label>
        <input id={phoneId} type="tel" className="kko-input" data-card-field="phone" aria-invalid={invalid==='phone'||undefined} value={card.phone} maxLength={20} required placeholder="010-0000-0000" onChange={e=>field('phone',e.target.value)}/>
        <div className="classic-card-photo-actions">
         <label className="cn-photo-btn">{uploading?'사진 저장 중…':card.photoUrl?'사진 바꾸기':'사진 올리기'}
          <input className="sr-only" type="file" accept="image/*" onChange={e=>{const file=e.currentTarget.files?.[0];if(file)void photo(file);e.currentTarget.value='';}}/>
         </label>
         {!!card.photoUrl&&!uploading&&<button type="button" className="cn-photo-btn classic-card-photo-remove" onClick={()=>{if(window.confirm('명함 사진을 지울까요?'))void photo();}}>사진 삭제</button>}
        </div>
        {!card.photoUrl&&<p className="cn-photo-need">📷 사진을 등록해주세요.</p>}
        {exists&&<p className="cn-hint">사진은 고르면 바로 저장돼요</p>}
       </div>
      </div>
      <p className="cn-hint">부서·지역은 교사 명단과 자동 연동: {card.dept||'-'} · {card.region||'-'} · 증명사진 크기로 저장돼요.</p>
      <label className="cn-lbl">소개 <small>(첫 줄이 카드에 크게 보여요)</small>
       <textarea className="kko-input" rows={4} maxLength={880} placeholder={'처음 만나는 분과도 편안하게 대화해요\n주중 저녁에 복음방 동행 가능합니다. 20~30대 형제 상담 경험이 많아요.'} value={introduction} onChange={e=>setIntroduction(e.target.value)}/>
      </label>
      <div className="cn-lbl">전공</div>
      <div className="cn-seg small" role="group" aria-label="전공">
       <button type="button" className={!card.hasMajor?'on':''} aria-pressed={!card.hasMajor} onClick={()=>field('hasMajor',false)}>없음</button>
       <button type="button" className={card.hasMajor?'on':''} aria-pressed={card.hasMajor} onClick={()=>field('hasMajor',true)}>있음</button>
      </div>
      {card.hasMajor&&<input className="kko-input" aria-label="전공명" placeholder="전공명" maxLength={40} value={card.majorName} onChange={e=>field('majorName',e.target.value)}/>}
      <label className="cn-lbl">자격증 <small>(예: 상담사 등)</small><input className="kko-input" maxLength={100} value={card.cert} placeholder="예: 청소년상담사 2급" onChange={e=>field('cert',e.target.value)}/></label>
     </div>
     <div className="kko-card classic-card-editor-panel">
      <h3>나를 표현하는 태그 <small>(복수 선택)</small></h3>
      <Choices title="가능 역할 (인·교·섬·협)" options={CONNECT_ROLES} values={card.roles} onChange={value=>field('roles',value)}/>
      <Choices title="가능 항목 (인도·교사·섬김 — 활동 기록과 같은 11항목)" options={CONNECT_ITEMS} values={card.roles} onChange={value=>field('roles',value)}/>
      <Choices title="협력 항목 (협력 — 활동 기록과 같은 9항목)" options={cooperation} values={card.roles} onChange={value=>field('roles',value)}/>
      <Choices title="가능 외국어" options={CONNECT_LANGS} values={card.langs} onChange={value=>field('langs',value)}/>
      <Choices title="가능 대상" options={CONNECT_TARGETS} values={card.targets} onChange={value=>field('targets',value)}/>
      <Choices title="전문 분야 · 전도 기능" prefix="#" options={CONNECT_FIELDS} values={card.fields} onChange={value=>field('fields',value)}/>
      <label className="cn-lbl">추가 기록 <small>(목록에 없는 것을 직접 적어주세요)</small><input className="kko-input" maxLength={100} value={card.tools} placeholder="예: 사군자, 보드게임, 캘리그라피" onChange={e=>field('tools',e.target.value)}/></label>
     </div>
     <div className="kko-card classic-card-editor-panel">
      <h3 id="card-schedule-label">활동 가능 일정 <span className="cn-req">*</span></h3>
      <div className="classic-card-schedule" role="group" aria-labelledby="card-schedule-label">
       {schedules.map(([value,label])=>(
        <label className={'cn-radio-row'+(card.schedType===value?' on':'')} key={value}>
         <input type="radio" name="schedule" data-card-field="schedule" aria-invalid={invalid==='schedule'||undefined} value={value} checked={card.schedType===value} required onChange={()=>field('schedType',value)}/>{label}
        </label>
       ))}
      </div>
      {card.schedType==='등록'&&<>
       <div className="classic-card-dates">
        <input type="date" className="kko-input" data-card-field="from" aria-invalid={invalid==='from'||undefined} aria-label="시작일" value={card.from} required onChange={e=>field('from',e.target.value)}/>
        <span aria-hidden="true">~</span>
        <input type="date" className="kko-input" data-card-field="to" aria-invalid={invalid==='to'||undefined} aria-label="종료일" value={card.to} min={card.from} required onChange={e=>field('to',e.target.value)}/>
       </div>
       <Choices title="요일 (복수 선택)" options={['월','화','수','목','금','토','일']} values={card.days} onChange={value=>field('days',value)}/>
       <Choices title="시간대" options={['오전','오후','저녁']} values={card.times} onChange={value=>field('times',value)}/>
       <label className="cn-lbl">한 마디<input className="kko-input" value={card.schedNote} maxLength={60} placeholder="예: 저녁 7시 이후 가능" onChange={e=>field('schedNote',e.target.value)}/></label>
      </>}
     </div>
     <AppToast message={error||message} error={!!error} onDismiss={dismissNotice}/>
     <div className="classic-card-save"><button className="kko-btn-main" type="submit">{busy&&!uploading?'저장 중…':exists?'수정 내용 업데이트':'명함 등록'}</button></div>
     {exists&&<div className="classic-connect-sheet-footer"><button className="text-button" type="button" onClick={()=>{setError('');if(window.confirm('내 명함을 내릴까요? 활동신청자에서 더 이상 보이지 않아요.'))void remove();}}>내 명함 내리기</button></div>}
    </fieldset>
   </form>
   {zoom&&<ImageZoom src={imageSource(card.photoUrl)} onClose={()=>setZoom(false)}/>}
  </div>
 </>;
}
