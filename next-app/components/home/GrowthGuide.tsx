'use client';
import {useState,type ReactNode} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {afterCurrentDialogCloses} from '../../lib/use-dialog-history';
import {Modal} from '../Ui';
import {TIER_GUIDE,REST_REASONS} from '../../lib/growth-guide';
import {growthConditions} from '../../lib/home-activity';
import type {TierStatus} from '../../lib/contracts';
const routes:Record<string,string>={connect:'/connect',textbook:'/library',ai:'/coaching',calendar:'/calendar',activity:'/activities'};
const icons:Record<string,string>={'휴교사':'⚪','활동교사':'🟡','정교사':'🟢','우수교사':'🟣','기타':'🙋'};
export default function GrowthGuide({tier,trigger,buttonClass='secondary',openOnly=false,onClose}:{tier:TierStatus;trigger?:ReactNode;buttonClass?:string;openOnly?:boolean;onClose?:()=>void}){
 const router=useRouter(),[open,setOpen]=useState(openOnly),[reason,setReason]=useState(''),guide=TIER_GUIDE[tier.tier],picked=REST_REASONS.find(r=>r.key===reason),conditions=growthConditions(tier);
 if(!guide)return null;
 function close(){setOpen(false);onClose?.();}
 const links=(items:string[][])=><div className="gg-gos">{items.map(([label,tab])=><Link className="gg-go" key={tab} href={routes[tab]} prefetch={false} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();afterCurrentDialogCloses(()=>router.push(routes[tab]));close();}}>{label} ›</Link>)}</div>;
 return <>{!openOnly?<button className={buttonClass} onClick={()=>setOpen(true)}>{trigger||'교사 구분·다음 활동 안내'}</button>:null}{open?<Modal title="내 등급 안내" variant="growth" onClose={close}>
  <section className="gg">
   <div className="gg-head"><span className="gg-emoji">{icons[tier.tier]||'🌱'}</span><div className="gg-headtxt"><div className="gg-tier">{tier.tier}</div><div className="gg-who">{guide.who}</div></div><span className="gg-goal">{guide.goal}</span></div>
   <div className="gg-why">{guide.why}</div>
   {tier.tier==='휴교사'?<><div className="gg-q">어떤 상황에 더 가까우세요?</div><div className="gg-chips">{REST_REASONS.map(r=><button type="button" key={r.key} className={'gg-chip'+(reason===r.key?' on':'')} aria-pressed={reason===r.key} onClick={()=>setReason(reason===r.key?'':r.key)}>{r.label}</button>)}</div>{picked?<div className="gg-answer"><div className="gg-tip">{picked.tip}</div><ul className="gg-dos">{picked.dos.map(text=><li key={text}>{text}</li>)}</ul>{links(picked.go)}</div>:null}</>:links(tier.tier==='우수교사'?[['‘도와주세요’ 글에 응답하기','connect'],['내 활동 기록 남기기','activity']]:[['연결 탭에서 함께할 사람 찾기','connect'],['교재 확인하기','textbook']])}
  </section>
  {tier.nextTier?<><p className="classic-growth-next">{tier.nextTier} 승급까지 필요한 조건이에요. 하나씩 달성해봐요!</p><div className="classic-growth-conditions">{conditions.length?conditions.map(row=>{const done=row.goal>0&&row.count>=row.goal;return <div className="classic-growth-condition" data-done={done} key={row.label}><span className="classic-growth-check">{done?'✅':'⬜'}</span><div><strong>{row.label}</strong><small>{row.description}</small></div><b>{row.count}/{row.goal}{done?' 달성!':''}</b></div>}):<p>조건 정보가 없습니다.</p>}</div></>:<p className="classic-growth-next">축하드려요! 이미 최고 등급이에요 🎉</p>}
  <div className="classic-growth-footer"><button type="button" onClick={close}>닫기</button></div>
 </Modal>:null}</>;
}
