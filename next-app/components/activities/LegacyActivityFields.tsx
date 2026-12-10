import {useId,type FormEvent} from 'react';
import {ACTIVITY_TO_STAGE,AGE_GROUP_OPTIONS,GENDER_OPTIONS,REACTION_OPTIONS,ROLE_ACTIVITY_ALL,ROLE_OPTIONS,TARGET_STAGES_FALLBACK,roleShortLabel} from '../../lib/activity-report.mjs';
import type {ActivityForm} from '../../lib/activities';
import styles from './LegacyActivityFields.module.css';

function availableItems(roles:string[]){
 return roles.some(role=>role==='교사'||role==='협력교사')?[...ROLE_ACTIVITY_ALL,'동행교사']:ROLE_ACTIVITY_ALL;
}

type Props={
 form:ActivityForm;
 today:string;
 busy:boolean;
 update:(change:(value:ActivityForm)=>void)=>void;
 submit:(event:FormEvent)=>void;
 coach:()=>void;
};

export default function LegacyActivityFields({form,today,busy,update,submit,coach}:Props){
 const id=useId();
 const isConsult=form.activityItem==='상담1'||form.activityItem==='상담2';
 const title=isConsult?'상담 제목':form.activityItem==='복음방'?'과목 제목':'';
 const options=availableItems(form.roles);
 const currentOptions=form.activityItem&&!options.includes(form.activityItem)?[...options,form.activityItem]:options;

 function toggleRole(role:string){
  update(value=>{
   value.roles=value.roles.includes(role)?value.roles.filter(item=>item!==role):[...value.roles,role];
   const options=availableItems(value.roles);
   if(!options.includes(value.activityItem))value.activityItem=value.roles.length?options[0]:'';
   value.items=value.activityItem?[value.activityItem]:[];
  });
 }

 function changeItem(item:string){
  update(value=>{
   value.activityItem=item;
   value.items=[item];
   const stage=(ACTIVITY_TO_STAGE as Record<string,string>)[item];
   if(stage)value.targetStage=stage;
   value.extraTitle='';
   value.reaction='';
   value.reactionNote='';
  });
 }

 function choose(label:string,value:string,items:string[],field:'targetGender'|'targetAgeGroup'|'targetStage'){
  return <select className={field==='targetStage'?styles.wide:undefined} aria-label={label} value={value} onChange={event=>{const selected=event.target.value;update(next=>{next[field]=selected;});}}>
   <option value="">{label}</option>
   {items.map(item=><option key={item} value={item}>{item}</option>)}
  </select>;
 }

 return <form onSubmit={submit} className={styles.form}>
  <fieldset className={styles.fields} disabled={busy}>
   <div>
    <label htmlFor={`${id}-date`}>① 날짜</label>
    <input id={`${id}-date`} aria-label="활동 날짜" type="date" value={form.date} max={today} onChange={event=>{const date=event.target.value;update(value=>{value.date=date;});}}/>
   </div>

   <fieldset>
    <legend>② 역할 (복수 선택 가능)</legend>
    <div className={styles.roles}>{ROLE_OPTIONS.map(role=><label className={styles.role} key={role}>
     <input type="checkbox" checked={form.roles.includes(role)} onChange={()=>toggleRole(role)}/>{roleShortLabel(role)}
    </label>)}</div>
   </fieldset>

   <div>
    <label htmlFor={`${id}-item`}>③ 활동 항목</label>
    <select id={`${id}-item`} value={form.roles.length?form.activityItem:''} disabled={!form.roles.length} onChange={event=>changeItem(event.target.value)}>
     {form.roles.length?currentOptions.map(item=><option key={item} value={item}>{item}</option>):<option value="">역할을 먼저 선택하세요</option>}
    </select>
   </div>

   {title?<fieldset className={styles.section} aria-labelledby={`${id}-detail`}>
    <div id={`${id}-detail`} className={styles.label}>{isConsult?'상담 상세':'복음방 상세'}</div>
    <input aria-label={title} placeholder={title} value={form.extraTitle} onChange={event=>{const text=event.target.value;update(value=>{value.extraTitle=text;});}}/>
    <fieldset className={styles.reaction}>
     <legend>반응</legend>
     {REACTION_OPTIONS.map(reaction=><label key={reaction}>
      <input type="radio" name={`${id}-reaction`} checked={form.reaction===reaction} onChange={()=>update(value=>{value.reaction=reaction;})}/>{reaction}
     </label>)}
    </fieldset>
    <input aria-label="반응 메모" placeholder="반응 메모 (선택)" value={form.reactionNote} onChange={event=>{const text=event.target.value;update(value=>{value.reactionNote=text;});}}/>
   </fieldset>:null}

   <fieldset className={styles.section} aria-labelledby={`${id}-diary`}>
    <div id={`${id}-diary`} className={styles.label}>④ 대상자 일지</div>
    <div className={styles.twoColumns}>
     <input className={styles.wide} aria-label="대상자 이름" placeholder="이름" value={form.targetName} onChange={event=>{const text=event.target.value;update(value=>{value.targetName=text;});}}/>
     {choose('성별',form.targetGender,GENDER_OPTIONS,'targetGender')}
     {choose('연령대',form.targetAgeGroup,AGE_GROUP_OPTIONS,'targetAgeGroup')}
     {choose('현재 단계',form.targetStage,TARGET_STAGES_FALLBACK,'targetStage')}
    </div>
    <textarea aria-label="오늘 한 일" placeholder="오늘 한 일" rows={2} value={form.todayWork} onChange={event=>{const text=event.target.value;update(value=>{value.todayWork=text;});}}/>
    <textarea aria-label="다음 할 일" placeholder="다음 할 일" rows={2} value={form.nextWork} onChange={event=>{const text=event.target.value;update(value=>{value.nextWork=text;});}}/>
    <p className={styles.privacy}>이름 가운데 글자는 목록/현황 화면에 자동으로 * 표시돼요 (예: 홍*동)</p>
   </fieldset>

   <div className={styles.twoColumns}>
    <button type="submit" className={styles.register}>{busy?'등록 중...':'등록'}</button>
    <button type="button" className={styles.coach} onClick={coach}>AI코칭 바로가기 →</button>
   </div>
  </fieldset>
 </form>;
}
