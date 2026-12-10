'use client';
import ClassicFeedbackText from './ClassicFeedbackText';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {AppToast,ErrorNote} from '../Ui';
import {checkedFeedbackText,type TargetInfo,type TargetFile,type SavedFeedback} from '../../lib/target-insights';

export type MasterFeedbackProps={targetId:string;feedbackCount:number|string;total?:number;hasPlan?:boolean;onBusy:(busy:boolean)=>void};
type MasterRead<T>={data:T|null;error:string;reload:()=>void};
type MasterFeedbackData=MasterFeedbackProps&{
 info:MasterRead<TargetInfo>;
 file:MasterRead<TargetFile>;
 request:<T>(action:string,body:Record<string,unknown>)=>Promise<T>;
};

export function MasterFeedbackCard({targetId,feedbackCount,total,hasPlan,onBusy,info,file,request}:MasterFeedbackData){
 const [confirmed,setConfirmed]=useState<SavedFeedback|null>(null);
 const [expanded,setExpanded]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),pending=useRef(false);
 const serverMaster=info.data?.master;
 const master=confirmed&&(!serverMaster||confirmed.at>=serverMaster.at)?confirmed:serverMaster;
 useEffect(()=>{
  if(serverMaster)setConfirmed(previous=>previous&&serverMaster.at>previous.at?serverMaster:previous);
 },[serverMaster]);
 const dismissError=useCallback(()=>setError(''),[]);
 async function generate(){
  if(pending.current)return;
  pending.current=true;setBusy(true);onBusy(true);setError('');
  try{
   const result=await request<SavedFeedback>('targetMasterFeedback',{targetId});
   const saved={...result,text:checkedFeedbackText(result.text)};
   setConfirmed(previous=>previous&&previous.at>saved.at?previous:saved);
   setExpanded(true);
  }catch(e){setError((e as Error).message);}
  finally{pending.current=false;setBusy(false);onBusy(false);}
 }
 const sources=[
  ['🗂 피드백 기록',info.data?.items.length??'…'],
  ['📈 단계향상',feedbackCount],
  ['❤️ HEARTS',file.data?.hearts.length??'…'],
  ['🧭 개강 계획',file.data?.plans.length??(hasPlan?1:0)],
  ['📝 기록',total??'–'],
 ];
 return <div className="ms-card">
  <div className="ms-h">🧠 종합 피드백 <span>쌓인 기록·피드백을 전부 모아 하나로</span></div>
  <div className="ms-src">{sources.map(([label,count])=><span key={label}>{label} <b>{count}</b></span>)}</div>
  <button type="button" className="ms-btn" disabled={busy} onClick={()=>void generate()}>{busy
   ?<><span className="loading loading-spinner loading-xs" aria-hidden="true"/> 전부 모아 읽는 중… (30초쯤)</>
   :master?'🔄 지금까지 쌓인 것으로 다시 취합하기':'🧠 모두 취합해 종합 피드백 받기'}</button>
  <AppToast message={error} error onDismiss={dismissError}/>
  <ErrorNote message={info.error} retry={info.reload}/>
  <ErrorNote message={file.error} retry={file.reload}/>
  {master?<details className="er-o-card ms-out" open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)}>
   <summary>📋 {master.at?.slice(5,16).replace('-','/')} 종합 피드백{master.basis?<> <i>{master.basis}</i></>:null}</summary>
   <ClassicFeedbackText text={master.text}/>
  </details>:null}
 </div>;
}

export default function ClassicMasterFeedback(props:MasterFeedbackProps){
 const {request}=useMember(),{targetId}=props;
 const info=useQuery<TargetInfo>('getTargetInfo',{targetId});
 const file=useQuery<TargetFile>('getTargetFile',{targetId});
 return <MasterFeedbackCard {...props} request={request} info={info} file={file}/>;
}
