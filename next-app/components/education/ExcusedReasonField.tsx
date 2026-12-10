'use client';

import type {ExcusedReason} from '../../lib/edu-excused-self';

export function ExcusedReasonField({options, value, onChange, disabled=false}:{
  options:string[]; value:ExcusedReason; onChange:(reason:ExcusedReason)=>void; disabled?:boolean;
}) {
  return <div className="att-form-row">
    <label>공무 항목<select aria-label="공무 항목" value={value.category} disabled={disabled} onChange={(event)=>onChange({category:event.target.value,detail:''})}>
      <option value="">공무 항목 고르기</option>
      {options.map((option)=><option key={option}>{option}</option>)}
    </select></label>
    {value.category==='기타'&&<label>기타 사유 직접 입력(필수)
      <input value={value.detail} disabled={disabled} maxLength={196} onChange={(event)=>onChange({...value,detail:event.target.value})}/>
    </label>}
  </div>;
}
