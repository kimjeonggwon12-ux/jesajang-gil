'use client';
import {useState,type ReactNode} from 'react';
import type {Settlement,SettlementPerson} from '../../lib/status';
import {transition} from '../../lib/status-extra';
import {displayId} from '../../lib/roster-admin';
import {useQuery} from '../../lib/use-query';
import {useRememberSettlement} from '../../lib/analysis-settlement';
import {TIER_ORDER} from '../../lib/status-charts';
import ClassicIcon from '../presentation/ClassicIcon';
import CenterLeadReport from './CenterLeadReport';
import styles from './SettlementReport.module.css';

export type DetailKind='promotions'|'demotions'|'pendingApprovals'|'inactive'|'leaders';
export const DETAIL_LABELS:Record<DetailKind,string>={promotions:'승급 대상',demotions:'강등 대상',pendingApprovals:'허가 대기',inactive:'비활동자',leaders:'센터 인도'};

function SettlementTable({headers,sticky=false,children,foot}:{headers:string[];sticky?:boolean;children:ReactNode;foot?:ReactNode}){
 const table=<table className={styles.table}><thead><tr>{headers.map(heading=><th key={heading} scope="col">{heading}</th>)}</tr></thead><tbody>{children}</tbody></table>;
 return <div className={styles.tableFrame}>{sticky?<div className={styles.scroll}>{table}</div>:table}{foot}</div>;
}

function TierChange({current='',next=''}:{current?:string;next?:string}){
 const higher=TIER_ORDER.indexOf(next)>TIER_ORDER.indexOf(current);
 return <span className={styles.nowrap}><span className={styles.soft}>{current}</span> <span className={styles.muted}>→</span> <span className={styles.badge} data-tone={higher?'success':'error'}>{next}</span></span>;
}

function InactivityBadge({stage,label}:{stage?:string;label?:string}){
 return stage?<span className={styles.badge} data-tone={stage==='danger'?'error':'warning'}>{label||(stage==='danger'?'경고':'주의')}</span>:'-';
}

function Empty({framed=false,compact=false,children}:{framed?:boolean;compact?:boolean;children:ReactNode}){
 return <div className={[styles.silent,styles.tiny,framed?styles.empty:'',compact?styles.emptySmall:''].join(' ')}>{children}</div>;
}

function Changes({kind,settlement,filter,setFilter}:{kind:'promotions'|'demotions';settlement:Settlement;filter:string;setFilter:(value:string)=>void}){
 const source=settlement[kind]||[],promotion=kind==='promotions';
 const title=promotion?'승급 대상자':'강등 대상자',icon=promotion?'⬆️':'⬇️';
 if(!source.length)return <Empty>{icon} {title} 없음</Empty>;
 const types=[...new Set(source.map(transition))], rows=filter?source.filter(row=>transition(row)===filter):source;
 const total=settlement[promotion?'promotionsTotal':'demotionsTotal'];
 return <>
  <div className={styles.controls+' '+styles.changeControls}>
   <div className={styles.changeHeading} data-kind={kind}>{icon} {title} ({total}{total>source.length?', '+source.length+'명 표시':''})</div>
   <select aria-label={title+' 유형'} data-size="types" className={styles.select} value={filter} onChange={e=>setFilter(e.target.value)}>
    <option value="">전체 유형 ({types.length}종)</option>
    {types.map(type=><option key={type}>{type}</option>)}
   </select>
  </div>
  {rows.length?<SettlementTable headers={promotion?['이름','등급 변경','사유']:['이름','등급 변경','비활동','승급·강등 조건 내역']} sticky={!promotion}>
   {rows.map((row,index)=><tr key={row.memberId+'-'+index}>
    <td className={styles.nameCell}>{row.name}<div className={styles.rowSub}>{row.region||row.dept||''}</div></td>
    <td><TierChange current={row.currentTier} next={row.suggestedTier}/></td>
    {!promotion?<td><InactivityBadge stage={row.inactivity}/></td>:null}
    <td className={styles.tiny+' '+styles.soft}>{row.reason}</td>
   </tr>)}
  </SettlementTable>:<Empty framed compact>이 유형에 해당하는 {title}가 없습니다.</Empty>}
 </>;
}

function Approver({name}:{name?:string}){
 return name?<span className={styles.badge} data-tone="success">✓ {name}</span>:<span className={styles.tiny+' '+styles.muted}>대기</span>;
}

function Approvals({rows}:{rows:SettlementPerson[]}){
 if(!rows.length)return <Empty><ClassicIcon name="hourglass"/> 허가 대기 없음</Empty>;
 return <>
  <SettlementTable headers={['이름','제안 등급','유형','🎧 교관','🗺️ 지역장']}>
   {rows.map((row,index)=><tr key={row.memberId+'-'+index}>
    <td className={styles.nameCell}>{row.name||row.memberId}</td>
    <td><TierChange current={row.currentTier||'?'} next={row.suggestedTier}/></td>
    <td>{row.type==='reason'?<span className={styles.badge} data-tone="outline">사유자{row.reason?' · '+row.reason:''}</span>:<span className={styles.tiny+' '+styles.muted}>자동 감지</span>}</td>
    <td><Approver name={row.coachApprover}/></td><td><Approver name={row.leaderApprover}/></td>
   </tr>)}
  </SettlementTable>
  <div className={styles.approvalHint}>허가 처리는 부서별 화면(district-dashboard.html)에서 진행합니다.</div>
 </>;
}

function Inactive({settlement,filter,setFilter}:{settlement:Settlement;filter:string;setFilter:(value:string)=>void}){
 const source=settlement.inactive||[],rows=filter?source.filter(row=>row.inactivity===filter):source;
 if(!source.length)return <Empty framed><ClassicIcon name="checkCircle"/> 2개월 이상 비활동 교사가 없습니다.</Empty>;
 return <>
  <div className={styles.controls}>
   <div className={styles.badges}>
    <InactivityBadge stage="danger" label={'경고 '+(settlement.inactiveDanger||0)+'명'}/>
    <InactivityBadge stage="warning" label={'주의 '+(settlement.inactiveWarn||0)+'명'}/>
    <span className={styles.tiny+' '+styles.muted}>· 마지막 활동일 기준 (활동 종류 무관)</span>
   </div>
   <select aria-label="비활동 단계" data-size="inactive" className={styles.select} value={filter} onChange={e=>setFilter(e.target.value)}>
    <option value="">전체 단계</option><option value="danger">경고만</option><option value="warning">주의만</option>
   </select>
  </div>
  {rows.length?<SettlementTable headers={['단계','이름','지역/부서','등급','마지막 활동','이번 달']} sticky
   foot={settlement.inactiveTotal>source.length?<div className={styles.overflowNote}>외 {settlement.inactiveTotal-source.length}명 더(전체 기준, 필터 적용 전)</div>:null}>
   {rows.map((row,index)=><tr key={row.memberId+'-'+index}>
    <td><InactivityBadge stage={row.inactivity}/></td>
    <td className={styles.nameCell}>{row.name}<div className={styles.rowSub}>{displayId(row.memberId)}</div></td>
    <td className={styles.tiny+' '+styles.soft}>{row.region||''}{row.dept?' · '+row.dept:''}</td>
    <td className={styles.soft}>{row.tier}</td>
    <td className={styles.tiny+' '+styles.nowrap+(row.lastActivityDate?'':' '+styles.muted)}>{row.lastActivityDate||'기록 없음'}</td>
    <td className={styles.center}>{row.monthlyCount}건</td>
   </tr>)}
  </SettlementTable>:<Empty framed>이 단계에 해당하는 비활동자가 없습니다.</Empty>}
 </>;
}

export default function StatusDetail({kind,opened,leadsOpened}:{kind:DetailKind|null;opened:boolean;leadsOpened:boolean}){
 const result=useQuery<Settlement>('getSettlementReport',{},opened);
 useRememberSettlement(result.data);
 const [filters,setFilters]=useState<Partial<Record<DetailKind,string>>>({});
 const filter=kind?filters[kind]||'':'';
 function select(value:string){if(kind)setFilters(current=>({...current,[kind]:value}));}

 return <section id="settlement-details" className={styles.detail} aria-label={kind?DETAIL_LABELS[kind]:undefined} hidden={!kind}>
  {result.loading?<div role="status">상세 불러오는 중…</div>:null}
  {result.error?<div role="alert">상세를 불러오지 못했어요. <button type="button" className={styles.retry} onClick={result.reload}>다시 불러오기</button></div>:null}
  {result.data?<>
   {kind==='promotions'||kind==='demotions'?<Changes kind={kind} settlement={result.data} filter={filter} setFilter={select}/>:null}
   {kind==='pendingApprovals'?<Approvals rows={result.data.pendingApprovals||[]}/>:null}
   {kind==='inactive'?<Inactive settlement={result.data} filter={filter} setFilter={select}/>:null}
   <CenterLeadReport recent={result.data.leaders||[]} month={filters.leaders||''} setMonth={select} opened={leadsOpened} visible={kind==='leaders'}/>
  </>:null}
 </section>;
}
