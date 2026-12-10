'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import type {MemberAccess} from '../../lib/contracts';
import {Counts,ErrorNote,Loading} from '../Ui';
import {buildOrgAiPrompt} from '../../lib/org-coaching-prompt.mjs';
import {extractGenText} from '../../lib/coaching-prompts.mjs';
import {resultText} from '../../lib/coaching';
import AdminAnalysisCard,{AdminAnalysisResult} from './AdminAnalysisCard';
import {analysisSettlementScope} from '../../lib/analysis-settlement';
import {emptyOrgAnalysisState,loadOrgAnalysis,orgAnalysisScope,orgAnalysisState,retainOrgAnalysisScope,startOrgAnalysis,subscribeOrgAnalysis} from '../../lib/org-analysis-view';
import {loadSession} from '../../lib/session';
type Stats={total:number;answeredCount:number;aiPct:number;escPct:number;avgHours:string|number};
type Snapshot={총교사수:number;부서별_교사수:{부서:string;인원:number}[];부서별_등급분포:({부서:string}&Record<string,string|number>)[];피드백_전체?:Stats;피드백_부서별?:({부서:string}&Stats)[];이번달_결산?:{승급대상:number;강등대상:number;허가대기:number;비활동자:number;센터인도_상위:{이름:string;지역:string;건수:number}[]}};
async function generateOrgText(request:ReturnType<typeof useMember>['request'],data:Snapshot){
  const response=await request('generateContent',{payload:{contents:[{role:'user',parts:[{text:buildOrgAiPrompt(data)}]}]}});
  return resultText(extractGenText(response));
}

export function InlineOrgAnalysis(){
  const {access,query,request,session}=useMember();
  const {token}=session;
  const scope=orgAnalysisScope(access);
  const isCurrent=useCallback(()=>loadSession()?.token===token,[token]);
  const readState=useCallback(()=>orgAnalysisState(token,scope),[token,scope]);
  const view=useSyncExternalStore(subscribeOrgAnalysis,readState,emptyOrgAnalysisState);
  useEffect(()=>{
    let active=true;
    void loadOrgAnalysis(token,scope,()=>active&&isCurrent());
    return ()=>{active=false;};
  },[token,scope,isCurrent]);
  function run(){
    let snapshot:Snapshot|undefined;
    const verifyScope=async()=>orgAnalysisScope(await request<MemberAccess>('checkAdmin'));
    void startOrgAnalysis(token,scope,isCurrent,async(current)=>{
      if(snapshot){
        const confirmed=await verifyScope();
        if(!current())return '';
        if(confirmed!==scope){retainOrgAnalysisScope(token,confirmed);return '';}
      }else{
        const settlement=await analysisSettlementScope(token);
        if(!current())return '';
        const prepared=await query<{snapshot:Snapshot}>('getOrgAiSnapshot',{includeSettlement:settlement==='detail'?true:settlement});
        if(!current())return '';
        if(!prepared.snapshot.총교사수)throw Error('아직 데이터가 없습니다.');
        snapshot=prepared.snapshot;
      }
      return generateOrgText(request,snapshot);
    },verifyScope);
  }
  if(!scope)return null;
  return <AdminAnalysisCard view={view} run={run}/>;
}

function AnalysisBody(){const {request}=useMember(),[include,setInclude]=useState(false),result=useQuery<{snapshot:Snapshot;settlementIncluded:boolean}>('getOrgAiSnapshot',{includeSettlement:include}),[answer,setAnswer]=useState<{text:string;source:Snapshot}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),lock=useRef(false),alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);const data=result.data?.snapshot;async function generate(){if(!data||lock.current)return;lock.current=true;setBusy(true);setError('');setAnswer(null);try{const text=await generateOrgText(request,data);if(alive.current)setAnswer({text,source:data});}catch(e){if(alive.current)setError(e instanceof Error?e.message:'분석하지 못했어요.');}finally{lock.current=false;if(alive.current)setBusy(false);}}return <><section className="panel"><h2>분석할 자료</h2><label className="checkbox-label"><input type="checkbox" checked={include} disabled={busy} onChange={e=>{setInclude(e.target.checked);setAnswer(null);setError('');}}/>이번 달 결산 포함</label><p className="help">전체 명단·등급 분포와 누적 상담 집계를 사용합니다. 결산을 포함하면 센터 인도 상위 10명의 실적도 함께 분석합니다.</p><button className="secondary" disabled={busy} onClick={()=>{setAnswer(null);result.reload();}}>자료 새로고침</button><ErrorNote message={result.error} retry={result.reload}/>{result.loading?<Loading/>:data?<><Counts values={{'총 교사':data.총교사수,'누적 상담·요청':data.피드백_전체?.total||0,'완료':data.피드백_전체?.answeredCount||0}}/><div className="table-wrap"><table className="data-table"><caption>부서별 교사 수</caption><thead><tr><th>부서</th><th>인원</th><th>등급 분포</th></tr></thead><tbody>{data.부서별_교사수.map(row=><tr key={row.부서}><th>{row.부서}</th><td>{row.인원}</td><td>{Object.entries(data.부서별_등급분포.find(d=>d.부서===row.부서)||{}).filter(([k])=>k!=='부서').map(([k,v])=>`${k} ${v}명`).join(' · ')}</td></tr>)}</tbody></table></div>{data.피드백_전체?<><p>AI 완료 비율 {data.피드백_전체.aiPct}% · 교관 전달 비율 {data.피드백_전체.escPct}% · 전달 후 평균 답변 {data.피드백_전체.avgHours}시간</p><p className="muted">비율은 전체 상담·요청을 분모로 계산합니다. 평균 답변 시간은 교관 전달 건 중 답변 시각이 있는 완료 건 기준입니다.</p><div className="table-wrap"><table className="data-table"><caption>부서별 누적 상담 집계</caption><thead><tr><th>부서</th><th>전체</th><th>완료</th><th>AI 완료</th><th>교관 전달</th><th>평균 답변 시간</th></tr></thead><tbody>{data.피드백_부서별?.map(row=><tr key={row.부서}><th>{row.부서}</th><td>{row.total}</td><td>{row.answeredCount}</td><td>{row.aiPct}%</td><td>{row.escPct}%</td><td>{row.avgHours}</td></tr>)}</tbody></table></div></>:null}{data.이번달_결산?<><h3>이번 달 결산</h3><Counts values={{'승급 대상':data.이번달_결산.승급대상,'강등 대상':data.이번달_결산.강등대상,'허가 대기':data.이번달_결산.허가대기,'비활동자':data.이번달_결산.비활동자}}/><details><summary>센터 인도 상위 실적 {data.이번달_결산.센터인도_상위.length}명</summary><ul>{data.이번달_결산.센터인도_상위.map((row,i)=><li key={i}>{row.이름} · {row.지역} · {row.건수}건</li>)}</ul></details></>:null}<button className="primary" disabled={busy||data.총교사수===0} onClick={()=>void generate()}>{busy?'분석하는 중…':'전체 현황 AI 분석'}</button></>:null}<ErrorNote message={error}/></section>{answer?<section className="panel"><h2>전체 현황 AI 분석 결과</h2><p className="muted">교사 {answer.source.총교사수}명 · 상담 {answer.source.피드백_전체?.total||0}건 · 결산 {answer.source.이번달_결산?'포함':'미포함'}</p><AdminAnalysisResult text={answer.text}/></section>:null}</>;}
export default function OrgAnalysis(){const {access}=useMember();return <><div className="page-title"><div><p className="eyebrow">관리자</p><h1>전체 현황 AI 분석</h1></div><Link href="/status" className="secondary">전체·지역 현황</Link></div>{access.isAdmin?<AnalysisBody/>:<p className="error" role="alert">관리자만 이용할 수 있어요.</p>}</>;}
