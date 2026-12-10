'use client';

import {InlineOrgAnalysis} from '../coaching/OrgAnalysis';
import {useQuery} from '../../lib/use-query';
import {ORG_DEPTS} from '../../lib/directory';
import {ErrorNote,Loading} from '../Ui';
import TeacherDirectory from '../directory/TeacherDirectory';
import styles from './TeacherOverview.module.css';

type Count={dept:string;tier:string;n:number};
type RosterCounts={counts:Count[];tiers:string[]};
const ORGS=ORG_DEPTS.filter(dept=>dept!=='기타');
const shortTier:Record<string,string>={'휴교사':'휴','기타':'기','활동교사':'활','정교사':'정','우수교사':'우'};
const initialCounts=(tiers:string[])=>Object.fromEntries(tiers.map(tier=>[tier,0]));
const percent=(count:number,total:number)=>total?Math.round(count/total*100):0;

function OverviewCards({counts,tiers}:RosterCounts){
 const totals=initialCounts(tiers);
 const listedTotals=initialCounts(tiers);
 const departments=ORGS.map(dept=>({dept,total:0,byTier:initialCounts(tiers)}));
 let total=0,listed=0;
 for(const {dept,tier,n} of counts){
  total+=n;
  if(Object.hasOwn(totals,tier))totals[tier]+=n;
  const row=departments.find(item=>item.dept===dept);
  if(!row)continue;
  row.total+=n;
  listed+=n;
  if(Object.hasOwn(row.byTier,tier)){
   row.byTier[tier]+=n;
   listedTotals[tier]+=n;
  }
 }

 return <>
  <section className={styles.card}>
   <div className={styles.header}>
    <span className={styles.icon} aria-hidden="true">
     <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-3-12a4 4 0 0 1 0 8"/><circle cx="9" cy="7" r="4"/></svg>
    </span>
    <div><h2>전주교회 총 교사 수</h2><p>교사명단 등록 {total.toLocaleString()}명 기준</p></div>
   </div>
   <div className={styles.tiers}>
    <div><div className="ts-total-label">전주교회 총 교사 수</div><div className="ts-total-num">{total.toLocaleString()}명</div></div>
    {tiers.map(tier=><div key={tier}><span className={styles.tierName} data-tier={tier}>{tier}</span><div><strong>{totals[tier].toLocaleString()}명</strong> <small>({percent(totals[tier],total)}%)</small></div></div>)}
   </div>
  </section>
  <section className={styles.card}>
   <div className={styles.header}>
    <span className={`${styles.icon} ${styles.departmentsIcon}`} aria-hidden="true">🏢</span>
    <div><h2>부서별 교사 현황 (교·자·장·부·청)</h2><p>교사명단 등록 {total.toLocaleString()}명 기준 (부서/교사구분은 시트 값을 그대로 사용)</p></div>
   </div>
   <div className={styles.table}>
    <table className="dept-table">
     <thead><tr><th scope="col" className="dept-name">부서</th><th scope="col">총</th>{tiers.map(tier=><th key={tier} scope="col" title={tier}>{shortTier[tier]||tier}</th>)}</tr></thead>
     <tbody>{departments.filter(row=>row.total>0).map(row=>(
      <tr key={row.dept}>
       <td className="dept-name">{row.dept}</td><td className="dept-total">{row.total.toLocaleString()}</td>
       {tiers.map(tier=><td key={tier}>{row.byTier[tier]?<><b>{row.byTier[tier].toLocaleString()}</b><small className="dept-pct">{percent(row.byTier[tier],row.total)}%</small></>:<span className="dept-zero">-</span>}</td>)}
      </tr>
     ))}</tbody>
     <tfoot><tr><td className="dept-name">합계</td><td className="dept-total">{listed.toLocaleString()}</td>{tiers.map(tier=><td key={tier}>{listedTotals[tier]?<><b>{listedTotals[tier].toLocaleString()}</b><small className="dept-pct">{percent(listedTotals[tier],listed)}%</small></>:<span className="dept-zero">-</span>}</td>)}</tr></tfoot>
    </table>
   </div>
   <p className={styles.legend}>휴 = 휴교사 · 활 = 활동교사 · 정 = 정교사 · 우 = 우수교사</p>
  </section>
 </>;
}

export default function TeacherOverview(){
 const summary=useQuery<RosterCounts>('getRoster',{countsOnly:true});

 return <>
  <ErrorNote message={summary.error} retry={summary.reload}/>
  {summary.loading?<Loading/>:summary.data&&<OverviewCards {...summary.data}/>}
  <TeacherDirectory embedded/>
  {summary.data?.counts.some(row=>row.n>0)&&<InlineOrgAnalysis/>}
 </>;
}
