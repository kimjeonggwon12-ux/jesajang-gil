'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useCallback,useId,useRef,useState,type FormEvent} from 'react';
import {downloadBase64} from '../../lib/download';
import {useMember} from '../MemberArea';
import {AppToast,ErrorNote,Modal} from '../Ui';
import {useAttendanceTask} from '../attendance/useAttendanceTask';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';

type BackupHealth={state:string;lastSuccessAt:string|null};
type BackupDetails={rows:unknown[];health:BackupHealth};
const backupStates:Record<string,string>={healthy:'정상',missing:'확인된 백업 없음',unverified:'이전 파일만 있음 · 완료 확인 필요',failed:'최근 백업 실패',running:'백업 진행 중',interrupted:'백업 완료 응답 없음',stale:'최근 성공 후 8일 경과',file_invalid:'저장 파일 검증 실패',file_missing:'완료 기록의 파일 없음'};
function Backups({data}:{data:BackupDetails}){
 const lastSuccess=data.health.lastSuccessAt;
 const time=lastSuccess?new Date(lastSuccess).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'아직 없음';
 return <div role="status">
   <p>{backupStates[data.health.state]||'확인 필요'}</p>
   <p>마지막 확인된 성공: {time} (한국 시간)</p>
   <p className="ra-note">예약 실행 표시와 실제 파일 완료를 구분합니다. 보관된 파일 {data.rows.length}개.</p>
  </div>;
}
export default function RosterDataTools(){
 const {request,access}=useMember(),[dialog,setDialog]=useState<'export'|'backup'|'status'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[made,setMade]=useState<{name:string;sizeKB:number;rows:number;tables:number;url:string;retentionWarning?:boolean}|null>(null);
 const pending=useRef(false),canBackup=access.permissions.canManageBackup===true,sheetHeading=useId();
 const statusTask=useAttendanceTask(),[status,setStatus]=useState<BackupDetails|null>(null);
 const clearStatusError=useCallback(()=>statusTask.setError(''),[statusTask.setError]);
 async function download(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');const form=event.currentTarget;
  try{const result=await request<{fileName:string;base64:string}>('exportRosterSheet',{password:String(new FormData(form).get('password'))});downloadBase64(result.fileName,result.base64);setDialog(null);}
  catch(e){setError((e as Error).message);}finally{const input=form.elements.namedItem('password');if(input instanceof HTMLInputElement)input.value='';pending.current=false;setBusy(false);}
 }
 async function backup(){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{const result=await request<NonNullable<typeof made>>('createBackup');const url=new URL(result.url,location.origin);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&url.hostname==='127.0.0.1'))throw Error('백업 파일 주소를 확인하지 못했어요.');setMade(result);}
  catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);}
 }
 function open(value:'export'|'backup'|'status'){setError('');setMade(null);setDialog(value);}
 function viewBackupStatus(){
  void statusTask.run(async()=>{
   const result=await request<BackupDetails>('getBackups');
   if(!statusTask.active())return;
   setStatus(result);
   open('status');
  });
 }
 return <>
  <AppToast message={statusTask.error} error onDismiss={clearStatusError}/>
  <button className="secondary" type="button" onClick={()=>open('export')}>명단 엑셀 받기</button>
  {canBackup?<><button className="secondary" type="button" onClick={()=>open('backup')}>백업 받기</button>
   <button className="secondary" type="button" disabled={statusTask.busy} onClick={viewBackupStatus}>백업 상태 확인</button></>:null}
  {dialog&&(dialog==='export'||canBackup)?<Modal variant="sheet" sheetTitleId={sheetHeading} title={dialog==='export'?'원본 명단 엑셀':dialog==='status'?'백업 상태':'전체 자료 백업'} busy={busy} onClose={()=>setDialog(null)}>{dialog==='export'?<form className="classic-roster-export" onSubmit={download}><h3 id={sheetHeading}>원본 명단 엑셀</h3><fieldset disabled={busy}><p className="ra-note">검색어나 현재 페이지와 관계없이 전체 명단을 받습니다. 다운로드 권한·비밀번호를 확인하고 기록을 남깁니다.</p><label className="ra-f" htmlFor="raw-roster-password">다운로드 비밀번호<input id="raw-roster-password" name="password" type="password" autoComplete="off" required/></label><ErrorNote message={error}/><div className="ra-acts"><button className="ra-btn">{busy?'만드는 중…':'엑셀 받기'}</button></div></fieldset></form>:<><h3 id={sheetHeading}>{dialog==='status'?'백업 상태':'전체 자료 백업'}</h3>{dialog==='status'?(status?<Backups data={status}/>:null):made?<><p role="status">저장된 백업 파일을 확인했어요. {made.tables}개 표 · {made.rows.toLocaleString()}건 · {made.sizeKB.toLocaleString()} KB</p>{made.retentionWarning?<p role="alert">파일은 저장했지만 과거 백업 정리는 확인이 필요해요.</p>:null}<a className="primary download-link" href={appPath(made.url)} download={made.name}>백업 파일 받기</a><p className="help">이 링크는 10분 동안 사용할 수 있어요. 계정·개인 정보가 포함되어 있으므로 담당자만 보관해 주세요.</p></>:<><p>현재 자료 전체를 백업하고 보관합니다. 확인된 최근 백업 8개를 유지합니다. 이전 미확인 파일은 자동으로 지우지 않습니다.</p><p className="help">이 작업은 현재 명단을 변경하지 않습니다. 명단을 되돌릴 필요가 있으면 복구 담당자에게 요청해 주세요.</p><ErrorNote message={error}/><button className="primary full" disabled={busy} onClick={backup}>{busy?'백업 만드는 중…':'확인하고 백업 만들기'}</button></>}</>}<MobileMenuSlot className="roster-data-menu"/></Modal>:null}
 </>;
}
