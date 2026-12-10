'use client';
import {useState, type CSSProperties} from 'react';
import {ROLES} from '../../lib/status';
import {ITEM_LABELS,type Distribution} from '../../lib/status-extra';
import {useQuery} from '../../lib/use-query';
import {ErrorNote,Loading} from '../Ui';
import ClassicIcon from '../presentation/ClassicIcon';

const stageColors: Record<string, string> = {
 '피드백': '#A78BFA',
 '동아리': '#34D399',
 '식구 복음방': '#F87171',
 '전도 행사 지원': '#FBBF24',
 '동행교사': '#B91C1C',
 '섭외': '#93C5FD',
 '친분': '#60A5FA',
 '만남1': '#38BDF8',
 '만남2': '#0EA5E9',
 '상담1': '#FB923C',
 '상담2': '#F97316',
 '복음방': '#EF4444',
 '센터소개': '#DC2626',
 '센터수강': '#991B1B',
};

export default function ActivityDistribution(){
 const [role,setRole]=useState(''),items=useQuery<Distribution>('getActivityItemDistribution',{role}),stages=useQuery<{gospel:number;centerIntro:number;centerAttend:number}>('getKeyStageCount');
 const max=Math.max(1,...(items.data?.stages.map(item=>item.count)||[]));
 const roleLabel=role==='협력교사'?'협력':role;
 return <section className="classic-status-card classic-activity-distribution">
  <header><i aria-hidden="true"><ClassicIcon name="chart"/></i><div><h2>활동 기록 항목별 현황</h2><small>활동 기록 화면의 항목 그대로 · 올해 기록 건수</small></div></header>
  <ErrorNote message={stages.error} retry={stages.reload}/>
  {stages.loading?<Loading/>:stages.data?<ul className="classic-key-stages">
   <li>🎯 복음방 도달: {stages.data.gospel}명</li>
   <li>📍 센터소개 도달: {stages.data.centerIntro}명</li>
   <li>✅ 센터수강 확정: {stages.data.centerAttend}명</li>
  </ul>:null}
  <nav className="classic-distribution-roles" aria-label="활동 역할">
   {['',...ROLES].map(value=><button type="button" key={value} aria-pressed={role===value} onClick={()=>setRole(value)}>{value==='협력교사'?'협력':value||'전체'}</button>)}
  </nav>
  <ErrorNote message={items.error} retry={items.reload}/>
  {items.loading?<Loading/>:items.data?<>
   <p className="classic-distribution-summary">{roleLabel?roleLabel+' 역할로 남긴 ':'인도·교사·섬김 '}활동 기록 항목별 건수 ({items.data.year||'올해'}년) · 총 {items.data.total.toLocaleString()}건</p>
   <div className="bar-chart">{items.data.stages.map(row=>{
    const label=ITEM_LABELS[row.stage]||row.stage;
    return <div className="bar-row" key={row.stage}>
     <span>{label}</span>
     <meter aria-label={label} min={0} max={max} value={row.count}
      data-positive={row.count>0} style={{'--stage-color':stageColors[row.stage]||'#00ae82'} as CSSProperties}>{row.count}</meter>
     <strong>{row.count.toLocaleString()}건</strong>
    </div>;
   })}</div>
  </>:null}
 </section>;
}
