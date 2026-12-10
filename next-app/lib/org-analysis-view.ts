import {appStorage} from '../../shared/app-path.mjs';
import type {MemberAccess} from './contracts';

export type OrgAnalysisView={text:string;error:string};
export type OrgAnalysisState=OrgAnalysisView&{busy:boolean};
type Generate=(isCurrent:()=>boolean)=>Promise<string>;
type OrgRun={token:string;scope:string;view:OrgAnalysisState;task?:Promise<void>};

const key='ts_org_analysis_view';
const empty:OrgAnalysisState={busy:false,text:'',error:''};
const failed:OrgAnalysisView={text:'',error:'잠시 후 다시 시도해주세요.'};
const listeners=new Set<()=>void>();
let entered=false;
let currentRun:OrgRun|null=null;
let revision=0;

function forgetSavedView(){try { appStorage(sessionStorage).removeItem(key); } catch {}}

export function clearOrgAnalysisView(){
 const hadRun=!!currentRun;
 currentRun=null;
 revision++;
 forgetSavedView();
 if(hadRun)listeners.forEach(listener=>listener());
}

function enterTab(){
 if(entered)return;
 entered=true;
 const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
 if(navigation?.type==='reload'||!document.referrer||new URL(document.referrer).origin!==location.origin)clearOrgAnalysisView();
}

async function sessionTag(token:string,scope:string){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope?JSON.stringify([token,scope]):token));
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function restoreOrgAnalysisView(token:string,isCurrent:()=>boolean,scope=''):Promise<OrgAnalysisView|null>{
 try {
  enterTab();
  const raw=appStorage(sessionStorage).getItem(key);
  if(!raw)return null;
  const saved=JSON.parse(raw),tag=await sessionTag(token,scope);
  if(!isCurrent()||appStorage(sessionStorage).getItem(key)!==raw)return null;
  if(saved?.tag===tag&&typeof saved.view?.text==='string'&&typeof saved.view?.error==='string')return saved.view;
  forgetSavedView();
 } catch {}
 return null;
}

// 결과만 현재 탭에 보관한다. 분석 입력과 로그인 표는 저장하지 않는다.
export async function rememberOrgAnalysisView(token:string,view:OrgAnalysisView,isCurrent:()=>boolean,scope=''){
 try {
  enterTab();
  const tag=await sessionTag(token,scope);
  if(isCurrent())appStorage(sessionStorage).setItem(key,JSON.stringify({tag,view}));
 } catch {}
}

export function orgAnalysisScope(access:MemberAccess){
 return access.isAdmin?JSON.stringify([access.dept,access.position,Object.entries(access.permissions).sort()]):'';
}

export function retainOrgAnalysisScope(token:string,scope:string){
 if(currentRun&&(currentRun.token!==token||currentRun.scope!==scope))clearOrgAnalysisView();
}

export function subscribeOrgAnalysis(listener:()=>void){
 listeners.add(listener);
 return ()=>{listeners.delete(listener);};
}

export function orgAnalysisState(token:string,scope:string){
 return currentRun?.token===token&&currentRun.scope===scope?currentRun.view:empty;
}

export function emptyOrgAnalysisState(){return empty;}

export async function loadOrgAnalysis(token:string,scope:string,isCurrent:()=>boolean){
 if(!scope||currentRun||!isCurrent())return;
 enterTab();
 const started=revision;
 const view=await restoreOrgAnalysisView(token,isCurrent,scope);
 if(view&&!currentRun&&revision===started&&isCurrent()){
  currentRun={token,scope,view:{busy:false,...view}};
  listeners.forEach(listener=>listener());
 }
}

export async function runAnalysis(generate:Generate,isCurrent:()=>boolean):Promise<OrgAnalysisView|null>{
 for(let attempt=1;attempt<=3&&isCurrent();attempt++){
  try{
   const text=await generate(isCurrent);
   if(text&&isCurrent())return {text,error:''};
  }catch{}
  if(attempt<3&&isCurrent())await new Promise(resolve=>setTimeout(resolve,1000));
 }
 return isCurrent()?failed:null;
}

// 전체 분석의 상태는 현재 문서에 둔다. 화면이 닫혀도 실행을 구독하는 화면만 사라진다.
export function startOrgAnalysis(token:string,scope:string,isSessionCurrent:()=>boolean,generate:Generate,verifyScope:()=>Promise<string>){
 if(!scope||!isSessionCurrent())return;
 if(currentRun?.token===token&&currentRun.scope===scope&&currentRun.view.busy)return currentRun.task;
 enterTab();
 forgetSavedView();
 revision++;
 const run:OrgRun={token,scope,view:{busy:true,text:'',error:''}};
 currentRun=run;
 const isCurrent=()=>currentRun===run&&isSessionCurrent();
 run.task=(async()=>{
  try{
   let view=await runAnalysis(generate,isCurrent);
   if(!view||!isCurrent())return;
   if(view.text){
    try{
     const confirmed=await verifyScope();
     if(!isCurrent()||confirmed!==scope)return;
    }catch{view=failed;}
   }
   if(!isCurrent())return;
   run.view={busy:false,...view};
   listeners.forEach(listener=>listener());
   await rememberOrgAnalysisView(token,view,isCurrent,scope);
  }finally{
   if(currentRun===run&&run.view.busy)clearOrgAnalysisView();
  }
 })();
 listeners.forEach(listener=>listener());
 return run.task;
}
