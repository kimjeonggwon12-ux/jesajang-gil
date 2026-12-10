'use client';
import {useMemo} from 'react';
import {orderedRegions,type RegionSummary} from '../../lib/status';
import {regionLabel,tierChart,TIER_ORDER,wholePercent} from '../../lib/status-charts';
import PercentChart from './PercentChart';
import ClassicIcon from '../presentation/ClassicIcon';
import styles from './DepartmentStatus.module.css';

export default function RegionOverview({dept,rows,embedded,chart,onChart}:{dept:string;rows:RegionSummary[];embedded:boolean;chart:boolean;onChart:()=>void}){
 const ordered=useMemo(()=>orderedRegions(rows),[rows]);
 return <section><div className={styles.sectionHeader}><h2 className={styles.band}>{embedded?<ClassicIcon name="map"/>:'🗺️'} 교사 역할별 활동 분포</h2><button className={embedded?undefined:'secondary'} type="button" onClick={onChart}>{embedded?<ClassicIcon name={chart?'clipboardList':'chart'}/>:null} {chart?'표로 보기':'그래프로 보기'}</button></div>
  <p className={styles.guide}>ℹ️ 지금 보고 있는 부서 안에서 <b>지역별로</b> 교사 현황을 나눠 보여드립니다. 지역마다 총 교사 수, 등급별 인원(휴교사·활동교사·정교사·우수교사, 각 인원과 비율), 이번 달 활동한 교사 수(활동자), 이번 달 총 활동 건수, 승급 대상자 수가 나옵니다. 우리 지역이 다른 지역과 비교해 활동이 활발한 편인지, 등급이 잘 유지되고 있는지 확인하실 때 이 표를 보시면 됩니다.</p>
  {chart?<PercentChart data={tierChart(dept,ordered)} title="지역별 교사 구분 비율" classicHeading={embedded?<>지역별 교사 구분 비율 — 지역 한 세트당 휴교사·활동교사·정교사·우수교사 4개 막대(색상 구분)</>:undefined} description={embedded?<p className={styles.guide}>ℹ️ 지역마다 교사 등급 분포를 막대 4개(휴교사·활동교사·정교사·우수교사, 색깔로 구분)로 나란히 비교할 수 있는 그래프입니다. 각 막대의 길이는 <b>그 지역 전체 교사 중 그 등급이 차지하는 비율(%)</b>을 뜻합니다 — 인원 수가 아니라 비율이라, 교사 수가 다른 지역끼리도 바로 비교할 수 있습니다. 정교사·우수교사 막대가 길수록 활동이 활발한 지역이고, 휴교사 막대가 길면 관리가 더 필요한 지역입니다. 지역별 막대를 나란히 비교해 보시면 어느 지역에 더 신경 써야 할지 한눈에 파악하실 수 있습니다.</p>:undefined}/>:<div className="table-wrap"><table className="data-table"><caption className="sr-only">{dept} 전체 지역 현황</caption><thead><tr><th>지역</th><th>총 교사</th>{TIER_ORDER.map(tier=><th key={tier}>{tier}</th>)}<th>활동자</th><th>이번 달 활동</th><th>승급 대상</th></tr></thead><tbody>{ordered.map(row=><tr key={row.region}><th scope="row">{regionLabel(dept,row.region)}</th><td>{row.totalTeachers}명</td>{TIER_ORDER.map(tier=><td key={tier}>{row.tierCounts[tier]||0}명 <small>({wholePercent(row.tierCounts[tier]||0,row.totalTeachers)}%)</small></td>)}<td>{row.activeCount}명</td><td>{row.monthlyActivityCount}건</td><td>{row.promotionCount}명</td></tr>)}</tbody></table>{!ordered.length?<p className="empty">해당 부서의 지역 기록이 없어요.</p>:null}</div>}
 </section>;
}
