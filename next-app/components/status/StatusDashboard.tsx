'use client';
import {appRelativePath} from '../../../shared/app-path.mjs';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {ORG_DEPTS} from '../../lib/directory';
import type {DistrictReport,OrgSummary,Settlement,Summary} from '../../lib/status';
import NonParticipation from './NonParticipation';
import RegionOverview from './RegionOverview';
import {maskName,monthlyMvp,percent} from '../../lib/status-extra';
import ParticipationChart,{ParticipationNumbers} from './ParticipationChart';
import StatusRankings from './StatusRankings';
import ActivityDistribution from './ActivityDistribution';
import {useQuery} from '../../lib/use-query';
import {useRememberSettlement} from '../../lib/analysis-settlement';
import {STATUS_TOOLS_PATH} from '../../lib/classic-navigation.mjs';
import {readStatusToolsView,rememberStatusToolsView} from '../../lib/status-tools-view';
import {Counts,ErrorNote,Loading} from '../Ui';
import MonthlyAnalysis from './MonthlyAnalysis';
import StatusDetail,{DETAIL_LABELS,type DetailKind} from './StatusDetail';
import {regionLabel,TIER_ORDER} from '../../lib/status-charts';
import ClassicIcon from '../presentation/ClassicIcon';
import styles from './DepartmentStatus.module.css';
import closingStyles from './SettlementReport.module.css';

function SummaryCard({summary,embedded}:{summary:Summary;embedded:boolean}){
 return <section className={styles.summary}>
  <h2 className={styles.band}>{embedded?<ClassicIcon name="chart"/>:'▤'} 부서 전체 요약</h2>
  <dl className={styles.metrics}>
   <div><dt>총 교사 수</dt><dd>{summary.totalTeachers.toLocaleString()}명</dd></div>
   {TIER_ORDER.map(tier=><div key={tier}><dt data-tier={tier}>{tier}</dt><dd>{(summary.tierCounts[tier]||0).toLocaleString()}명 <small>({Math.round(percent(summary.tierCounts[tier]||0,summary.totalTeachers))}%)</small></dd></div>)}
   <div><dt>활동자 수</dt><dd>{summary.activeCount.toLocaleString()}명</dd></div>
   <div><dt>이번 달 활동</dt><dd>{summary.monthlyActivityCount.toLocaleString()}건</dd></div>
   <div><dt>승급 대상</dt><dd data-promotions={summary.promotionCount>0}>{summary.promotionCount.toLocaleString()}명</dd></div>
  </dl>
 </section>;
}
const targetStages=['섭외','친분','만남1','만남2','상담1','상담2','복음방','센터소개','센터수강'];
const deptIcon:Record<string,string>={'교역자':'⛪','자문회':'🧭','장년회':'👨‍👩‍👧','부녀회':'👩','청년회':'🧑‍🎓','기타':'📁'};
function DeferredStatus({children}:{children:ReactNode}){const ref=useRef<HTMLDivElement>(null),[show,setShow]=useState(false);useEffect(()=>{const node=ref.current;if(!node)return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setShow(true);observer.disconnect();}},{rootMargin:'300px'});observer.observe(node);return()=>observer.disconnect();},[]);return <div ref={ref} style={{minHeight:show?0:180}}>{show?children:<p className="help">활동 기록 항목별 현황</p>}</div>;}
function Overall({onDept,embedded,afterParticipation}:{onDept:(dept:string)=>void;embedded:boolean;afterParticipation?:ReactNode}) {
 const org=useQuery<OrgSummary>('getOrgSummary'),settlement=useQuery<Settlement>('getSettlementReport',{summary:true});
 useRememberSettlement(settlement.data);
 const [detail,setDetail]=useState<DetailKind|null>(null),[rankings,setRankings]=useState(false);
 const [opened,setOpened]=useState<DetailKind[]>([]);
 function toggleDetail(kind:DetailKind){
  setOpened(current=>current.includes(kind)?current:[...current,kind]);
  setDetail(current=>current===kind?null:kind);
 }
 return <div className="classic-status-overview">
  <ParticipationChart report={org.data} error={org.error} retry={org.reload}/>
  {afterParticipation}
  <NonParticipation embedded={embedded}/>
  <section className={closingStyles.card}><div className={closingStyles.body}>
   <header className={closingStyles.header}><span className={closingStyles.headerIcon} aria-hidden="true">📅</span><div><h2>이번 달 결산 현황</h2>
    {settlement.data?<small className={closingStyles.subtitle}>{settlement.data.month} 결산 기준 (기준일 {settlement.data.asOf}) · 매월 말일 기준으로 자동 계산</small>:settlement.loading?<small className={closingStyles.subtitle}>전 교사 스캔 중...</small>:null}
   </div></header>
   <ErrorNote message={settlement.error} retry={settlement.reload}/>
   {settlement.loading?<div role="status" className={closingStyles.empty+' '+closingStyles.muted+' '+closingStyles.tiny}><span className={closingStyles.loading} aria-hidden="true"/> 결산 계산 중 (교사 수가 많아 20초 정도 걸릴 수 있습니다)</div>:settlement.data?<>
    <div className={closingStyles.metrics}>
     {([
       ['promotions',settlement.data.promotionsTotal,'⬆️'],
       ['demotions',settlement.data.demotionsTotal,'⬇️'],
       ['pendingApprovals',settlement.data.pendingApprovalCount,<ClassicIcon key="hourglass" name="hourglass"/>],
       ['inactive',settlement.data.inactiveTotal,'😴'],
       ['leaders',settlement.data.centerLeadTotal||0,<ClassicIcon key="target" name="target"/>],
     ] as [DetailKind,number,ReactNode][]).map(([key,value,icon])=>
       <button type="button" key={key} data-kind={key} aria-expanded={detail===key} aria-controls="settlement-details"
        onClick={()=>toggleDetail(key)}>
        <span className={closingStyles.metricIcon} aria-hidden="true">{icon}</span><strong className={closingStyles.metricValue}>{value}</strong><span className={closingStyles.metricName}>{DETAIL_LABELS[key]}</span>
       </button>
     )}
    </div>
    <StatusDetail kind={detail} opened={opened.length>0} leadsOpened={opened.includes('leaders')}/>
    {!detail?<div className={closingStyles.guide}>▲ 박스를 눌러 상세 내용을 확인하세요</div>:null}
   </>:null}
  </div></section>
  <DeferredStatus><ActivityDistribution/></DeferredStatus>
  {org.data?<><p className="help">{org.data.month} 기준 · 교역자/자문회/장년회/부녀회/청년회/기타 6개 조직 · 카드 클릭 시 그 부서 상세로 이동</p><div className="summary-grid classic-org-grid">{org.data.orgs.map(row=><button className="org-card" key={row.dept} onClick={()=>onDept(row.dept)}><h2>{deptIcon[row.dept]} {row.dept}</h2><dl>{[['총 교사 수',row.totalTeachers],...['휴교사','활동교사','정교사','우수교사'].map(t=>[t,row.tierCounts[t]||0])].map(([label,count])=><div key={String(label)}><dt>{label}</dt><dd>{count}명 {label!=='총 교사 수'?<small>({Math.round(percent(Number(count),row.totalTeachers))}%)</small>:null}</dd></div>)}</dl></button>)}</div></>:null}
  {!embedded&&<>{org.data&&<ParticipationNumbers report={org.data}/>}
   <details className="classic-status-extra"><summary>활동 우수 지역</summary><button className="secondary" onClick={()=>setRankings(true)}>순위 조회</button>{rankings?<StatusRankings/>:null}</details>
  </>}
 </div>;
}
type DetailView={role:string;regionChart:boolean;activityChart:boolean};
const defaultDetailView:DetailView={role:'인도자',regionChart:false,activityChart:false};

function Department({dept,month,onMonth,onDirectory,onBack,sample,embedded,detailView,onViewChange,reselection}:{dept:string;month:string|null;onMonth:(month:string)=>void;onDirectory:()=>void;onBack:()=>void;sample:boolean;embedded:boolean;detailView:DetailView;onViewChange:(patch:Partial<DetailView>)=>void;reselection:number}) {
 const report=useQuery<DistrictReport>('getDistrictReport',{dept,analysis:true});
 const lastReselection=useRef(reselection);
 useEffect(()=>{
  if(lastReselection.current===reselection)return;
  lastReselection.current=reselection;
  if(report.error)report.reload();
 },[reselection,report.error,report.reload]);
 const mvp=monthlyMvp(report.data?.rows||[]);
 const stages=Object.fromEntries(targetStages.map(stage=>[stage,report.data?.targetStageCounts[stage]||0]));
 const totalStages=Object.values(stages).reduce((sum,count)=>sum+count,0);

 return <div className={embedded?`${styles.detail} ${styles.embedded}`:styles.detail}>
  <div className={styles.header}>
   <button type="button" className={embedded?styles.embeddedBack:'text-button'} onClick={onBack}>← 전체 요약</button>
   <h2>{deptIcon[dept]} {dept}</h2>
  </div>
  <p className={styles.guide}>🧭 이 화면은 지역장·교관이 담당 지역 교사들의 4역할(인도자·교사·섬김이·협력) 활동 항목을 체계적으로 관찰·관리하는 직무 공간입니다. 지역별 강세·약세를 파악하고 보완 방향을 제시하세요.</p>
  {embedded?report.error&&<p className={styles.embeddedError} role="alert">
   <svg className="lucide-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>
   </svg> {report.error}
  </p>:<ErrorNote message={report.error} retry={report.reload}/>}
  {report.loading?<Loading/>:report.data?<>
   {mvp?<section className={styles.mvp}><span aria-hidden="true">🥇</span><div><h2>이번 달 MVP</h2><p><strong>{regionLabel(dept,mvp.region)} {maskName(mvp.name)} 교사님</strong></p><p>이번 달 활동 {mvp.monthlyCount.toLocaleString()}건</p></div></section>:null}
   <SummaryCard summary={report.data.summary} embedded={embedded}/>
   <section><h2 className={styles.band} data-tone={embedded?'stages':'mint'}>🌱 전도 대상자 단계별 현황 (진행 중, 총 {totalStages}명)</h2>{embedded?<>
    <p className={styles.help}>교사들이 관리 중인 전도 대상자가 섭외→센터수강 9단계 중 어디에 있는지 보여줍니다.</p>
    <dl className={styles.stages}>{Object.entries(stages).map(([stage,count])=><div key={stage}><dt>{stage}</dt><dd>{count}명</dd></div>)}</dl>
   </>:<Counts values={stages}/>}</section>
   {report.data.byRegion.length?<RegionOverview dept={dept} rows={report.data.byRegion} embedded={embedded} chart={detailView.regionChart} onChart={()=>onViewChange({regionChart:!detailView.regionChart})}/>:null}
   <MonthlyAnalysis dept={dept} report={report.data} sample={sample} allowHistory={!embedded} month={month} onMonth={onMonth} role={detailView.role} onRole={role=>onViewChange({role})} chart={detailView.activityChart} onChart={()=>onViewChange({activityChart:!detailView.activityChart})}/>
   {!embedded&&<Link className="text-button" href={'/members?'+new URLSearchParams({dept,view:'directory',from:'status-tools'})} onClick={onDirectory}>이 부서 교사 명단 보기</Link>}
  </>:null}
 </div>;
}
export default function StatusDashboard({afterParticipation,embedded=false}:{afterParticipation?:ReactNode;embedded?:boolean}){
 const [dept,setDept]=useState(''),[month,setMonth]=useState<string|null>(null),[sample,setSample]=useState(false);
 const [detailView,setDetailView]=useState(defaultDetailView);
 const [reselection,setReselection]=useState(0);
 const [restoreScroll,setRestoreScroll]=useState<number|null>(null);
 const contentRef=useRef<HTMLDivElement>(null);
 const rememberView=useCallback(()=>{
  if(embedded||appRelativePath(location.pathname)!==STATUS_TOOLS_PATH)return;
  const scrollTop=Math.max(0,document.getElementById('main-content')?.scrollTop||0);
  try{history.replaceState(rememberStatusToolsView(history.state,{dept,month,scrollTop}),'');}catch{}
 },[dept,month,embedded]);
 useEffect(()=>{
  if(embedded)return;
  const previous=readStatusToolsView(history.state);
  if(previous){setDept(previous.dept);setMonth(previous.month);setRestoreScroll(previous.scrollTop);}
 },[embedded]);
 useEffect(()=>{
  if(embedded)return;
  window.addEventListener('pagehide',rememberView);
  return()=>window.removeEventListener('pagehide',rememberView);
 },[embedded,rememberView]);
 useEffect(()=>{
  const content=contentRef.current,scroller=document.getElementById('main-content');
  if(restoreScroll===null||!content||!scroller)return;
  const stop=()=>setRestoreScroll(null);
  const restore=()=>{
   if(scroller.scrollHeight-scroller.clientHeight+1<restoreScroll)return;
   scroller.scrollTop=restoreScroll;
   stop();
  };
  const observer=new ResizeObserver(restore);
  observer.observe(content);
  const frame=requestAnimationFrame(restore);
  for(const name of ['wheel','touchmove','pointerdown'])scroller.addEventListener(name,stop,{passive:true});
  return()=>{
   observer.disconnect();cancelAnimationFrame(frame);
   for(const name of ['wheel','touchmove','pointerdown'])scroller.removeEventListener(name,stop);
  };
 },[restoreScroll]);
 function selectDepartment(value:string){
  if(embedded&&value&&dept===value)setReselection(count=>count+1);
  if(!embedded){
   setSample(false);
   if(dept!==value){setDetailView(defaultDetailView);setMonth(null);}
  }
  setDept(value);
 }
 const content=<>
  {dept?<header className={embedded?styles.embeddedHeader:styles.workspaceHeader}>
   <h1>{embedded?<ClassicIcon name="map"/>:'🗺️'} 부서별 활동 관리</h1>
   <button type="button" className={embedded?undefined:'secondary'} aria-pressed={sample} onClick={()=>setSample(value=>!value)}>{embedded?<ClassicIcon name="chart"/>:null} {sample?'샘플 데이터 ON':'샘플 데이터 보기'}</button>
  </header>:null}
  <nav className={embedded?styles.embeddedNav:'classic-status-depts'} aria-label="현황 부서">
   {['',...ORG_DEPTS].map(value=><button key={value} className={embedded?undefined:'secondary'} aria-pressed={dept===value} onClick={()=>selectDepartment(value)}>{value?deptIcon[value]+' '+value:embedded?<><ClassicIcon name="clipboardList"/> 전체 요약</>:'▤ 전체 요약'}</button>)}
  </nav>
  {dept?<Department key={dept} dept={dept} month={month} onMonth={setMonth} onDirectory={rememberView} onBack={()=>selectDepartment('')} sample={sample} embedded={embedded} detailView={detailView} onViewChange={patch=>setDetailView(view=>({...view,...patch}))} reselection={reselection}/>:<Overall onDept={selectDepartment} embedded={embedded} afterParticipation={afterParticipation}/>}
 </>;
 return embedded?content:<div ref={contentRef}>{content}</div>;
}
