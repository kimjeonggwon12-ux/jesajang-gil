'use client';
import {useEffect,useRef,useState} from 'react';
import type {OrgSummary} from '../../lib/status';
import {participationRows,participationTitle} from '../../lib/status-extra';
import {drawParticipation} from '../../lib/participation-chart';
import {ErrorNote} from '../Ui';

export function ParticipationNumbers({report}:{report:OrgSummary}) {
 return <details className="classic-status-extra"><summary>참여 수치 보기</summary>
  <table className="data-table"><thead><tr><th>부서</th><th>참여</th><th>전체</th></tr></thead>
   <tbody>{participationRows(report).map(row=><tr key={row.dept}><th scope="row">{row.dept}</th><td>{row.active}</td><td>{row.total}</td></tr>)}</tbody>
  </table>
  <p className="muted">교역자·자문회·장년회·부녀회·청년회 기준입니다.</p>
 </details>;
}

export default function ParticipationChart({report,error,retry}:{report?:OrgSummary|null;error:string;retry:()=>void}) {
 const canvas=useRef<HTMLCanvasElement>(null),host=useRef<HTMLElement>(null);
 const [fileError,setFileError]=useState(''),[shareable,setShareable]=useState(false);
 useEffect(()=>{setShareable(typeof navigator.canShare==='function');},[]);
 useEffect(()=>{
  const node=canvas.current,card=host.current;
  if(!node||!card||!report)return;
  const draw=()=>drawParticipation(node,report,card.clientWidth-12);
  let active=true;
  draw();
  void document.fonts?.ready.then(()=>{if(active)draw();});
  const observer=new ResizeObserver(draw);
  observer.observe(card);
  return ()=>{active=false;observer.disconnect();};
 },[report,error]);
 const filename=`부서별참여현황_${report?.asOf||''}.png`;
 function save(){
  if(!canvas.current)return;
  setFileError('');
  try{
   const link=document.createElement('a');
   link.download=filename;link.href=canvas.current.toDataURL('image/png');link.click();
  }catch{setFileError('이미지를 저장하지 못했어요. 다시 시도해 주세요.');}
 }
 function share(){
  if(!report||!canvas.current)return;
  setFileError('');
  canvas.current.toBlob(async blob=>{
   if(!blob){setFileError('이미지를 만들지 못했어요.');return;}
   try{
    const file=new File([blob],filename,{type:'image/png'});
    if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:participationTitle(report.month)});
    else save();
   }catch(e){if((e as Error).name!=='AbortError')setFileError('공유하지 못했어요. 이미지로 저장해 주세요.');}
  },'image/png');
 }
 return <section ref={host} className="classic-participation" aria-label="부서별 참여 현황">
  <div className="part-head">{report&&!error&&<div className="part-btns">
   <button type="button" className="part-btn" onClick={save}>⬇ 이미지 저장</button>
   {shareable&&<button type="button" className="part-btn ghost" onClick={share}>공유</button>}
  </div>}</div>
  {error?<ErrorNote message={error} retry={retry}/>:report?<canvas ref={canvas} className="part-canvas" role="img" aria-label={participationTitle(report.month)}/>:<p className="part-wait" role="status">교사 명단과 이번 달 기록을 집계하는 중이에요 (20초 정도)</p>}
  <ErrorNote message={fileError}/>
 </section>;
}
