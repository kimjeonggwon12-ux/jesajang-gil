'use client';

import {useMemo} from 'react';
import {activityAnalysis,roleBreakdown,orderedRegions,ROLES,type DistrictReport} from '../../lib/status';
import {activityChart,displayedRoleTotal,regionLabel,roleItems,sampleRoleBreakdown,strongItems,wholePercent} from '../../lib/status-charts';
import {useQuery} from '../../lib/use-query';
import DistrictCoaching from '../coaching/DistrictCoaching';
import {ErrorNote,Loading} from '../Ui';
import PercentChart from './PercentChart';
import ClassicIcon from '../presentation/ClassicIcon';
import styles from './DepartmentStatus.module.css';

export default function MonthlyAnalysis({dept,report,sample,allowHistory,month:selected,onMonth,role,onRole,chart,onChart}:{dept:string;report:DistrictReport;sample:boolean;allowHistory:boolean;month:string|null;onMonth:(month:string)=>void;role:string;onRole:(role:string)=>void;chart:boolean;onChart:()=>void}){
 const month=(allowHistory&&selected)||report.month,history=month!==report.month;
 const result=useQuery<DistrictReport>('getDistrictReport',{dept,analysis:true,analysisMonth:month},history);
 const data=history?result.data:report;
 const analysis=useMemo(()=>data?activityAnalysis(data):null,[data]);
 const roles=useMemo(()=>sample?sampleRoleBreakdown():data?roleBreakdown({...data,byRegion:orderedRegions(data.byRegion)}):null,[data,sample]);
 const items=roleItems(role),strong=useMemo(()=>roles?strongItems(roles):[],[roles]);

 return <>
  <ErrorNote message={result.error} retry={result.reload}/>{result.loading?<Loading/>:null}
  {roles?.allRegions.length?<>
   <section>
    <h2 className={styles.band} data-tone="mint">🧭 지역별 4역할 활동</h2>
    <p className={styles.help}>역할 탭을 누르면 그 역할만 지역별 활동 항목 건수로 전환됩니다 (강세·약세 파악용).</p>
    {sample&&allowHistory?<p className="notice" role="status">4역할 활동·강세 항목·AI 분석에 샘플 자료를 표시하고 있습니다.</p>:null}
    <div className={allowHistory?'classic-status-depts':styles.roleTabs} role="group" aria-label="지역별 활동 역할">
     {ROLES.map(value=><button className={allowHistory?'secondary':undefined} type="button" key={value} aria-pressed={role===value} onClick={()=>onRole(value)}>{value}</button>)}
    </div>
    <div className="table-wrap">
     <table className="data-table">
      <caption className="sr-only">{sample?'샘플':month} {role} 활동 항목</caption>
      <thead><tr><th>지역</th>{items.map(item=><th key={item}>{item}</th>)}<th>합계</th></tr></thead>
      <tbody>
       {roles.allRegions.map(region=><tr key={region}><th scope="row">{regionLabel(dept,region)}</th>{items.map(item=><td key={item}>{roles.counts[region]?.[role]?.[item]||'-'}</td>)}<td className={styles.total}>{displayedRoleTotal(roles,region,role)}</td></tr>)}
       {roles.allRegions.every(region=>displayedRoleTotal(roles,region,role)===0)?<tr><td className={styles.empty} colSpan={items.length+2}>{allowHistory?`선택한 달의 ${role} 활동 기록이 없어요.`:`이번 달 ${role} 활동 기록이 없습니다.`}</td></tr>:null}
      </tbody>
     </table>
    </div>
   </section>
   <section>
    <h2 className={styles.band} data-tone={allowHistory?'gold':'strength'}>🏆 지역별 강세 항목</h2>
    <p className={styles.help}>지역마다 활동 건수가 가장 많은 항목입니다 (이번 달 기준).</p>
    <div className="table-wrap"><table className="data-table">
     <caption className="sr-only">{sample?'샘플':month} 지역별 활동 상위 항목</caption>
     <thead><tr><th>지역</th><th>강세 항목</th><th>건수</th><th>이어서 많은 항목</th></tr></thead>
     <tbody>{strong.map(row=><tr key={row.region}><th scope="row">{regionLabel(dept,row.region)}</th><td>{!allowHistory&&row.items[0]?<span className={styles.strength}>{row.items[0].item}</span>:row.items[0]?.item||'-'}</td><td>{row.items[0]?`${row.items[0].count}건`:'-'}</td><td>{row.items.slice(1).map(item=>`${item.item} ${item.count}건`).join(' · ')||'-'}</td></tr>)}</tbody>
    </table></div>
   </section>
  </>:null}
  {roles&&!history?<DistrictCoaching key={`${dept}:${month}:${sample}`} dept={dept} breakdown={roles} sample={sample}/>:null}
  <section>
   <div className={styles.sectionHeader}>
    <div className={styles.sectionTitle}>
     <h2 className={styles.band}>{allowHistory?'▤':<ClassicIcon name="chart"/>} 지역별 활동 분석 ({history?month:'이번 달'})</h2>
     {!allowHistory?<p className={styles.help}>각 지역 교사들이 이번 달 어떤 활동을 얼마나 했는지 한눈에 확인합니다.</p>:null}
    </div>
    <button className={allowHistory?'secondary':undefined} type="button" onClick={onChart}>{!allowHistory?<ClassicIcon name={chart?'clipboardList':'chart'}/>:null} {chart?'표로 보기':'그래프로 보기'}</button>
   </div>
   {allowHistory?<p className={styles.help}>각 지역 교사들이 이번 달 어떤 활동을 얼마나 했는지 한눈에 확인합니다.</p>:null}
   {analysis?chart?<PercentChart key={month} data={activityChart(dept,analysis)} stacked title="지역별 활동 유형 비중" classicHeading={allowHistory?undefined:'지역별 활동 유형 비중 (이번 달, 지역 막대 100% 기준)'}/>:
    !analysis.regionStats.length||!analysis.types.length?<p className={allowHistory?'empty':styles.emptyAnalysis}>{allowHistory?'선택한 달의 활동 기록이 없어요.':'이번 달 활동 기록이 없습니다.'}</p>:
    <div className="table-wrap"><table className="data-table">
     <caption className="sr-only">{month} 지역별 활동 항목 비중</caption>
     <thead><tr><th>지역</th><th>총 활동</th>{analysis.types.map(type=><th key={type}>{type}</th>)}<th>평가</th></tr></thead>
     <tbody>{analysis.regionStats.map(row=><tr key={row.region}><th scope="row">{row.region?regionLabel(dept,row.region):'(미상)'}</th><td>{row.total}건</td>{analysis.types.map(type=><td key={type}>{row.counts[type]||0}건 <small>({wholePercent(row.counts[type]||0,row.total)}%)</small></td>)}<td><span className={styles.grade} data-grade={row.grade}>{row.grade}</span></td></tr>)}</tbody>
    </table></div>:null}
   {allowHistory?<label className={styles.month}>다른 달 조회<input aria-label="분석 조회 월" type="month" value={selected??report.month} onChange={event=>onMonth(event.target.value)}/></label>:null}
  </section>
 </>;
}
