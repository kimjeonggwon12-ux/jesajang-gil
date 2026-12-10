'use client';
import {appPath} from '../../../shared/app-path.mjs';

import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {classicPercentChartConfig,classicPercentChartHeight,type PercentChartData} from '../../lib/status-charts';
import ClassicIcon from '../presentation/ClassicIcon';
import styles from './DepartmentStatus.module.css';

type ChartInstance = {
 destroy:()=>void;
 isDatasetVisible:(index:number)=>boolean;
 hide:(index:number)=>void;
 show:(index:number)=>void;
};
type ChartRuntime = {
 version:string;
 new(canvas:HTMLCanvasElement,config:ReturnType<typeof classicPercentChartConfig>&{
  plugins:{id:string;afterUpdate:(chart:ChartInstance)=>void}[];
 }):ChartInstance;
};
const chartWindow=()=>window as Window&{Chart?:ChartRuntime};
let runtime:Promise<ChartRuntime>|undefined;

function loadChart(){
 const existing=chartWindow().Chart;
 if(existing?.version==='4.4.0')return Promise.resolve(existing);
 if(runtime)return runtime;
 runtime=new Promise<ChartRuntime>((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=appPath('/vendor/chart-4.4.0.umd.js');
  const fail=()=>{
   script.remove();
   reject(new Error('그래프를 불러오지 못했어요.'));
  };
  script.onerror=fail;
  script.onload=()=>{
   const chart=chartWindow().Chart;
   if(chart?.version==='4.4.0')resolve(chart);
   else fail();
  };
  document.head.appendChild(script);
 }).catch(error=>{runtime=undefined;throw error;});
 return runtime;
}

export default function ClassicPercentChart({data,title,stacked,heading,description}:{
 data:PercentChartData;title:string;stacked:boolean;heading:ReactNode;description?:ReactNode;
}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const chart=useRef<ChartInstance|null>(null);
 const [visible,setVisible]=useState<boolean[]>([]);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 const headingId=useId();
 const hasData=data.labels.length>0&&data.datasets.length>0;

 useEffect(()=>{
  if(!hasData)return;
  let active=true;
  setError('');
  loadChart().then(Chart=>{
   if(!active||!canvas.current)return;
   chart.current=new Chart(canvas.current,{
    ...classicPercentChartConfig(data,stacked),
    plugins:[{
     id:'teacher-accessible-legend',
     afterUpdate(instance){
      if(!active)return;
      const next=data.datasets.map((_,index)=>instance.isDatasetVisible(index));
      setVisible(current=>current.length===next.length&&current.every((value,index)=>value===next[index])?current:next);
     },
    }],
   });
  }).catch((error:Error)=>{if(active)setError(error.message);});
  return ()=>{
   active=false;
   chart.current?.destroy();
   chart.current=null;
  };
 },[attempt,data,hasData,stacked]);

 return <figure className={styles.chartFrame} aria-labelledby={headingId}>
  <figcaption id={headingId} data-stacked={stacked}><ClassicIcon name="chart"/> {heading}</figcaption>
  {description}
  <div className={styles.chartCanvas} style={{height:classicPercentChartHeight(data.labels.length)}}>
   <canvas ref={canvas} aria-hidden="true" data-chart={stacked?'activity-percent':'tier-percent'}/>
   {hasData&&!error&&<div className={styles.chartControls} role="group" aria-label={title+' 표시 항목'}>
    {data.datasets.map((series,index)=><button key={series.label} type="button" disabled={visible[index]===undefined}
     aria-pressed={visible[index]??true} onClick={()=>{
      const instance=chart.current;
      if(!instance)return;
      if(instance.isDatasetVisible(index))instance.hide(index);
      else instance.show(index);
     }}>{series.label}</button>)}
   </div>}
   {error&&<p role="alert">{error} <button type="button" onClick={()=>setAttempt(value=>value+1)}>다시 불러오기</button></p>}
  </div>
  {hasData&&<div className="sr-only">
   <table>
    <caption>{title} 비율 자료</caption>
    <thead><tr><th scope="col">지역</th>{data.datasets.map(series=><th scope="col" key={series.label}>{series.label}</th>)}</tr></thead>
    <tbody>{data.labels.map((label,index)=><tr key={index}><th scope="row">{label}</th>
     {data.datasets.map(series=><td key={series.label}>{series.data[index]}%</td>)}
    </tr>)}</tbody>
   </table>
  </div>}
 </figure>;
}
