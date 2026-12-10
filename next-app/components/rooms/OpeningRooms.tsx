'use client';
import {useEffect,useRef} from 'react';
import {ErrorNote,Loading} from '../Ui';
import {filterOpeningRooms,ROOM_DEPTS,ROOM_STAGES,roomDept,roomRegion,roomRegionNo,type OpeningRoom,type OpeningFilter} from '../../lib/rooms';

type Result={data:{rows:OpeningRoom[]}|null;error:string;loading:boolean;reload:()=>void};
type FilterOption={value:string;label:string;count:number};
function OpeningSelect({icon,title,options,selected,onToggle,onClear}:{icon:string;title:string;options:FilterOption[];selected:string[];onToggle:(value:string)=>void;onClear:()=>void}){
 const panel=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
  function closeOutside(event:MouseEvent){
   const details=panel.current;
   if(details?.open&&event.target instanceof Node&&!details.contains(event.target))details.open=false;
  }
  document.addEventListener('click',closeOutside);
  return()=>document.removeEventListener('click',closeOutside);
 },[]);
 return <details ref={panel} className="ofb-dd" name="opening-filter">
  <summary className="ofb-dd-b"><span>{icon} {title}</span><i aria-hidden="true">▾</i></summary>
  <div className="ofb-dd-p">
   {options.length?<div className="ofb-dd-l">{options.map(option=><label key={option.value}>
    <input type="checkbox" checked={selected.includes(option.value)} onChange={()=>onToggle(option.value)}/><span>{option.label}</span><i>{option.count}</i>
   </label>)}</div>:<p className="tr-note">고를 것이 없어요.</p>}
   <div className="ofb-dd-f"><button type="button" onClick={onClear}>모두 해제</button><button className="ok" type="button" onClick={()=>{
    if(panel.current)panel.current.open=false;
   }}>확인</button></div>
  </div>
 </details>;
}

export default function OpeningRooms({result,navigate,filter,onFilter,adminHome=false}:{adminHome?:boolean;result:Result;navigate:(id:string)=>void;filter:OpeningFilter;onFilter:(value:Partial<OpeningFilter>)=>void}){
 const rows=result.data?.rows||[],filtered=filterOpeningRooms(rows,filter);
 const inDept=(row:OpeningRoom)=>filter.dept==='전체'||roomDept(row)===filter.dept;
 const inRegion=(row:OpeningRoom)=>!filter.regions.length||filter.regions.includes(roomRegion(row));
 const inStage=(row:OpeningRoom)=>!filter.stages.length||filter.stages.includes(row.stage);
 const regionLabel=(value:string)=>/^\d+$/.test(value)?value+'지역':value;
 const regions=[...new Set(rows.filter(inDept).map(roomRegion))].sort((a,b)=>roomRegionNo(a)-roomRegionNo(b)||a.localeCompare(b));
 const selectedRegionLabel=filter.regions.length
  ?filter.regions.join('·')+(filter.regions.every(region=>/^\d+$/.test(region))?'지역':'')
  :'모든 지역';
 function toggle(key:'regions'|'stages',value:string){
  const selected=new Set(filter[key]);
  if(selected.has(value))selected.delete(value);
  else selected.add(value);
  const options=key==='regions'?regions:ROOM_STAGES;
  onFilter({[key]:options.filter(option=>selected.has(option))});
 }
 return <section className="classic-opening">
  {adminHome?<div className="ofb-hero">
   <h2 className="classic-opening-heading">상담1 이상 섭외자 <small>(상담1·2 · 복음방 · 센터)</small></h2>
   <span>👆 누르면 피드백방 → 담당 교사에게 피드백 <b>교사 앱에 바로 떠요</b></span>
   <span>👥 초대 → 인교섬협 부르기</span>
  </div>:<div className="ofb-hero"><h2>🎯 개강피드백</h2>
   <span>담당 부서·지역 또는 직접 담당·초대 관계가 있는 상담 이상 섭외자예요. 누르면 그 <b>피드백방</b>에서 기록을 보고 대화를 나눠요. 관리 권한이 있으면 <b>👥 초대</b> 칸에서 인교섬협을 불러 모을 수 있어요. 남긴 피드백은 교사 앱에 바로 떠요.</span>
  </div>}
  <ErrorNote message={result.error} retry={result.reload}/>
  {result.loading?<Loading/>:result.data?<>
   <nav className="ofb-depts" aria-label="개강피드백 부서">{['전체',...ROOM_DEPTS,'그 밖'].map(dept=>
    <button type="button" className={filter.dept===dept?'on':''} key={dept} aria-pressed={filter.dept===dept} onClick={()=>onFilter({dept,regions:[]})}>
     <b>{rows.filter(row=>dept==='전체'||roomDept(row)===dept).length}</b><span>{dept==='그 밖'?'그밖':dept}</span>
    </button>)}</nav>
   <div className="ofb-sels">
    <OpeningSelect icon="📍" title={selectedRegionLabel}
      options={regions.map(region=>({value:region,label:regionLabel(region),count:rows.filter(row=>inDept(row)&&roomRegion(row)===region&&inStage(row)).length}))}
      selected={filter.regions} onToggle={value=>toggle('regions',value)} onClear={()=>onFilter({regions:[]})}/>
    <OpeningSelect icon="🎯" title={filter.stages.join('·')||'모든 단계'}
      options={ROOM_STAGES.map(stage=>({value:stage,label:stage,count:rows.filter(row=>inDept(row)&&row.stage===stage&&inRegion(row)).length}))}
      selected={filter.stages} onToggle={value=>toggle('stages',value)} onClear={()=>onFilter({stages:[]})}/>
   </div>
   <div className="ofb-bar"><input type="search" aria-label="이름·교사·지역 찾기" placeholder="이름·교사·지역 찾기 (예: 3지역)" value={filter.query} autoComplete="off" onChange={event=>onFilter({query:event.target.value})}/>
    <label><input type="checkbox" checked={filter.only} onChange={event=>onFilter({only:event.target.checked})}/>방 있는 것만</label>
   </div>
   {filtered.length?<><div className="ofb-grp">{filtered.length}명</div>{filtered.slice(0,300).map(row=>
    <button type="button" className={'ofb-card'+(row.room?' has':'')} key={row.id} onClick={()=>navigate(row.id)}>
     <span className="ofb-av" aria-hidden="true">{row.name.charAt(0)||'?'}</span><span className="ofb-m">
      <b>{row.name}</b><span className="ofb-st">{row.stage}</span>{row.lastReport?<span className="ofb-rep">📝 {row.lastReport.slice(5,10).replace('-','/')} 보고</span>:null}
      <small>{[row.dept,row.region,row.teacher?row.teacher+' 교사':'',row.gender,row.ageGroup,row.goalMonth?row.goalMonth+'월 개강 목표':''].filter(Boolean).join(' · ')}</small>
      <em className={row.room?'':'no'}>{row.room?`💬 피드백방 ${row.members}명${row.admins.length?' · 관리자 '+row.admins.join(', '):''}${row.lastAt?' · '+row.lastAt:''}`:'피드백방 아직 없음 — 누르면 만들어져요'}</em>
     </span><span className="ofb-go">{row.unread?<span className="n">{row.unread>99?'99+':row.unread}</span>:null}{row.inRoom?'들어가기 ›':'피드백 ›'}</span>
    </button>)}
    {filtered.length>300?<p className="tr-note">300명까지만 보여요. 부서·단계·찾기로 좁혀 주세요.</p>:null}
   </>:<p className="tr-note">해당하는 섭외자가 없어요.</p>}
  </>:null}
 </section>;
}
