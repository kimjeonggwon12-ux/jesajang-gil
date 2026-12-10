'use client';
import type {SettlementPerson} from '../../lib/status';
import {leadMonths,monthlyLeaders,type CenterLead} from '../../lib/status-extra';
import {useQuery} from '../../lib/use-query';
import {displayId} from '../../lib/roster-admin';
import ClassicIcon from '../presentation/ClassicIcon';
import styles from './SettlementReport.module.css';

export default function CenterLeadReport({recent,month,setMonth,opened,visible}:{recent:SettlementPerson[];month:string;setMonth:(value:string)=>void;opened:boolean;visible:boolean}) {
 const records=useQuery<{rows:CenterLead[]}>('getAllCenterLeads',{},opened);
 const months=leadMonths(records.data?.rows||[]);
 const summary=monthlyLeaders(records.data?.rows||[],month);
 const rows=month?summary.people.map(row=>({...row,leadCount:row.count,region:'',tier:''})):recent;
 const reportTitle=(month||'최근 6개월')+' 센터 인도';
 const showRows=!month||!!records.data;
 if(!visible)return null;
 return <>
  <div className={styles.leadHeading}><ClassicIcon name="target"/> 센터 인도 실적 현황</div>
  <div className={styles.leadDescription}>활동방 "센터 인도 등록"으로 집계 · ※ OO월 개강 기준(정확한 개강월 확정되면 문구 반영 예정) · 랭킹은 최근 6개월 기준(승급 판정에 사용)</div>
  <div className={styles.filter}>
   <label htmlFor="lead-month"><ClassicIcon name="search"/> 월별 검색</label>
   <select id="lead-month" className={styles.select} value={month}
     onChange={event=>setMonth(event.target.value)} disabled={records.loading}>
    <option value="">최근 6개월 랭킹</option>
    {months.map(value=><option key={value}>{value}</option>)}
   </select>
   {records.loading?<span role="status" className={styles.loading} aria-label="월별 기록 조회 중"/>:null}
   {records.error?<><span className={styles.tiny} role="status">월별 기록을 불러오지 못했어요.</span><button type="button" className={styles.retry} onClick={records.reload}>다시 불러오기</button></>:null}
  </div>
  {month&&records.data?<div className={styles.leadTotal}>{month} 총 <strong>{summary.total}건</strong> · 인도자 {summary.people.length}명</div>:null}
  {showRows&&rows.length>0?
   <div className={styles.tableFrame}>
    <div className={styles.scroll}>
     <table className={styles.table} aria-label={reportTitle}>
      <thead>
       <tr><th>#</th><th>이름</th>{!month?<><th>지역</th><th>등급</th></>:null}<th>{reportTitle}</th></tr>
      </thead>
      <tbody>{rows.map((row,index)=><tr key={row.memberId+'-'+index}>
       <td className={styles.muted}>{index+1}</td>
       <td className={styles.nameCell}>{row.name}<div className={styles.rowSub}>{displayId(row.memberId)}</div></td>
       {!month?<><td className={`${styles.soft} ${styles.tiny}`}>{row.region}</td><td className={styles.soft}>{row.tier}</td></>:null}
       <td className={styles.leadCount}>{row.leadCount}명</td>
      </tr>)}</tbody>
     </table>
    </div>
   </div>
  :null}
  {showRows&&!rows.length?<div className={`${styles.empty} ${styles.muted} ${styles.tiny}`}>{month?'이 달에는 센터 인도 실적이 없습니다.':'최근 6개월간 센터 인도 실적(활동방 "센터 인도 등록")이 있는 교사가 없습니다.'}</div>:null}
 </>;
}
