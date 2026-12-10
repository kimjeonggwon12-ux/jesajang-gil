'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {emptyOrgAnalysisState,runAnalysis,type OrgAnalysisState} from '../../lib/org-analysis-view';
import styles from './AdminAnalysisCard.module.css';

const titles=['📊 전체 활동 패턴','🏆 강세 지역/항목','⚠️ 보완 필요 지역/항목','💡 다음 달 제안'];

function BotIcon(){
  return <svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2m16 0h2m-7-1v2m-6-2v2"/>
  </svg>;
}

export function AdminAnalysisResult({text}:{text:string}){
  const sections=new Map<string,string>();
  for(const match of text.matchAll(/^##[ \t]*(.+?)[ \t]*\r?\n([\s\S]*?)(?=^##[ \t]|(?![\s\S]))/gm)){
    sections.set(match[1].trim(),match[2].trim());
  }
  const visible=titles.filter(title=>sections.get(title));
  if(!visible.length)return <div className={styles.plain}>{text}</div>;
  return <div className={styles.results}>{visible.map(title=>
    <section key={title}><h3>{title}</h3><p>{sections.get(title)}</p></section>
  )}</div>;
}

type DistrictProps={district:true;generate:(isCurrent:()=>boolean)=>Promise<string>;children?:ReactNode};
type CardProps={district?:boolean;view:OrgAnalysisState;run:()=>void;children?:ReactNode};

function DistrictAnalysisCard({generate,children}:DistrictProps){
  const [view,setView]=useState(emptyOrgAnalysisState);
  const pending=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  async function run(){
    if(pending.current)return;
    pending.current=true;setView({busy:true,text:'',error:''});
    try{
      const result=await runAnalysis(generate,()=>mounted.current);
      if(result&&mounted.current)setView({busy:false,...result});
    }finally{pending.current=false;}
  }
  return <AnalysisCardView district view={view} run={run}>{children}</AnalysisCardView>;
}

function AnalysisCardView({district=false,view:{busy,text,error},run,children}:CardProps){
  const trigger=<button type="button" className={styles.trigger} disabled={busy} onClick={run}>
    {busy?'분석 중...':district?'🤖 AI 지역 분석':<><BotIcon/> 전체 현황 AI 분석</>}
  </button>;
  return <section className={district?styles.district:styles.org} aria-label={district?'지역 AI 분석':'전체 현황 AI 분석'}>
    {district?<header className={styles.districtHead}><h2>🤖 AI 분석</h2>{trigger}</header>:<>
      <header className={styles.orgHead}><span aria-hidden="true"><BotIcon/></span><div><h2>AI 분석</h2><small>6개 부서 통합 데이터 기반</small></div></header>
      <div className={styles.actions}>{trigger}</div>
    </>}
    {error?<div role="alert" className={styles.error}><div><svg className="lucide-i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg> {error}</div></div>:busy?<p role="status" className={styles.loading}>데이터 분석 중...</p>:
      text?<AdminAnalysisResult text={text}/>:<p className={styles.empty}>{district?'위 데이터를 AI가 요약·제안해드려요. 버튼을 눌러보세요.':'전체 등급분포·결산현황·부서별 피드백 지표를 AI가 요약·제안해드려요.'}</p>}
    {children}
  </section>;
}

export default function AdminAnalysisCard(props:DistrictProps|(CardProps&{district?:false})){
  return props.district?<DistrictAnalysisCard {...props}/>:<AnalysisCardView {...props}/>;
}
