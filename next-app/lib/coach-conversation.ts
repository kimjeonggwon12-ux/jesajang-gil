import {appStorage} from '../../shared/app-path.mjs';
import {maskName} from './status-extra.ts';
export type CoachChoice={coachId:string;name:string;dept:string;region:string};
export type CoachJournal={stage:string;todayWork:string;nextWork:string};
export type CoachDelivery='sent'|'unknown';

// 원본 requestCoachForJournal/glToCoach의 문구. 교관 선택 전에 그대로 보여 준다.
export function journalCoachDraft(targetName:string,journal:CoachJournal){
 const parts=[`대상자: ${maskName(targetName)}`];
 if(journal.stage)parts.push(`단계: ${journal.stage}`);
 if(journal.todayWork)parts.push(`오늘 한 일: ${journal.todayWork}`);
 if(journal.nextWork)parts.push(`다음 할 일: ${journal.nextWork}`);
 return parts.join(' / ');
}
export function planCoachDraft(target:{targetName:string;stage:string;goalCohort:string}){
 const goal=target.goalCohort?`${Number(target.goalCohort.slice(5))}월 개강`:'';
 return `[센터 인도 계획 상의] 대상자: ${maskName(target.targetName)} / 지금 단계: ${target.stage||'섭외'} / 목표: ${goal} 센터 인도`;
}

type DeliveryStore=Pick<Storage,'getItem'|'setItem'>;
const deliveries=new Map<string,Promise<CoachDelivery>>();

function tabStorage(){
 try{return typeof window==='undefined'?undefined:appStorage(window.sessionStorage);}
 catch{return undefined;}
}

export async function deliverCoachSummary(sender:string,recipient:string,text:string,send:()=>Promise<unknown>,storage:DeliveryStore|undefined=tabStorage()):Promise<CoachDelivery>{
 let key:string;
 try{
  const bytes=new TextEncoder().encode(JSON.stringify([sender,recipient,text]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  key='ts-coach-summary:'+Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
 }catch{return 'unknown';}
 const pending=deliveries.get(key);
 if(pending)return pending;
 try{
  const saved=storage?.getItem(key);
  if(saved==='sent'||saved==='unknown')return saved;
 }catch{/* 세션 저장소를 사용할 수 없으면 이 페이지 메모리에서 중복을 막는다. */}
 const remember=(delivery:CoachDelivery)=>{try{storage?.setItem(key,delivery);}catch{}};
 // 응답 유실 뒤 같은 요청을 다시 눌러도 이미 쓰인 메시지를 중복 생성하지 않는다.
 remember('unknown');
 const attempt=Promise.resolve().then(send).then(()=>{
  remember('sent');
  return 'sent' as const;
 },()=> 'unknown' as const);
 deliveries.set(key,attempt);
 return attempt;
}
