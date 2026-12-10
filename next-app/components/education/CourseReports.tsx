'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useState} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote} from '../Ui';
import {useQuery} from '../../lib/use-query';
import {educationToday,mondayOf,shortDate,type CourseDetail,type CourseSheet as CourseSheetData} from '../../lib/education';
import {educationWorkbook} from '../../lib/education-results';
import {CourseSheet,useEducationTask} from './EducationUi';
import styles from './Education.module.css';
type BoardKind='timetable'|'attend'|'assign'|'score';
const BOARD_LABELS={timetable:'시간표',attend:'출석부',assign:'과제 제출 현황',score:'시험 결과 및 순위'};
type Send={kind:BoardKind|'all'|'summary'|'text';week?:string;text?:string};
export function CourseBoardActions({data,kind,week='',namedButtons=false}:{
 data:CourseDetail;kind:BoardKind;week?:string;namedButtons?:boolean;
}){
 const [image,setImage]=useState(false),{request}=useMember(),task=useEducationTask();
 async function send(){await task.run(async()=>{await request('cohortSendBoard',{cohortId:data.cohort.cohortId,kind,week});if(task.active())task.setNotice('텔레그램 방에 보냈어요.');});}
 return <>
  <div className={styles.boardActions}>
   <button type="button" className="secondary" onClick={()=>setImage(true)}>
    {namedButtons?BOARD_LABELS[kind]+' 이미지 보기':'🖼 이미지로 보기·복사'}
   </button>
   {data.permissions.includes('reports')?<button type="button" className="secondary" disabled={task.busy||!data.cohort.tgChat} onClick={()=>void send()}>
    {namedButtons?'텔레그램으로 '+BOARD_LABELS[kind]+' 전달':'✈️ 텔레그램으로 보내기'}
   </button>:null}
  </div>
  {image?<BoardImage cohortId={data.cohort.cohortId} kind={kind} week={week} onClose={()=>setImage(false)}/>:null}
  <ErrorNote message={task.error}/>{task.notice?<p className={styles.courseNote} role="status">{task.notice}</p>:null}
 </>;
}
function BoardImage({cohortId,kind,week,onClose}:{cohortId:string;kind:BoardKind;week:string;onClose:()=>void}){
 const q=useQuery<{title:string;image:string}>('cohortBoardImage',{cohortId,kind,week});
 const image=q.data?.image.startsWith('data:image/png;base64,')?q.data.image:'';
 const title=q.data?.title||BOARD_LABELS[kind]+' 이미지';
 return <CourseSheet title={title} onClose={onClose} busy={false}>
  <ErrorNote message={q.error} retry={q.reload}/>
  {q.loading?<p role="status">이미지를 만들고 있어요.</p>:image?<>
   <p className={styles.boardNote}>PC는 이미지에서 <b>마우스 오른쪽 → 이미지 복사</b>, 휴대폰은 <b>길게 눌러</b> 복사·저장하세요.</p>
   <img className={styles.boardImage} src={appPath(image)} alt={title}/>
   <a className={styles.boardDownload} href={appPath(image)} download={title+'.png'}>이미지 저장</a>
  </>:null}
 </CourseSheet>;
}
function SendReport({data:d,value:v,onClose}:{data:CourseDetail;value:Send;onClose:()=>void}){const {request}=useMember(),task=useEducationTask(),[sent,setSent]=useState(false),label=v.kind==='all'?'출석·과제·시험 표':v.kind==='summary'?'종합 보고와 출석·과제·시험 표':v.kind==='text'?'안내 글':BOARD_LABELS[v.kind];return <CourseSheet title={label+' 전달'} onClose={onClose} busy={task.busy}><p>{d.cohort.title}에 연결된 텔레그램 방 ({d.cohort.tgChat||'미연결'})으로 전달합니다.</p><p>교육생 {d.total}명 · 과제 {d.assignments.length}개 · 시험 기록 {d.exams.length}개. 실행 시 최신 자료로 만듭니다.</p>{v.week?<p>시간표 주차: {v.week}</p>:null}{v.text?<blockquote className="edu-pre">{v.text}</blockquote>:null}<p className="muted">전달에는 교육생 이름과 기록이 포함됩니다. 응답이 끊기면 일부가 전달됐을 수 있으니 방을 확인한 뒤 다시 시도해 주세요.</p><ErrorNote message={task.error}/>{sent?<p role="status">전달을 완료했어요.</p>:<button className="primary" disabled={task.busy||!d.cohort.tgChat} onClick={()=>{void task.run(async()=>{await request(v.kind==='text'?'cohortSendText':v.kind==='summary'?'cohortSendSummary':'cohortSendBoard',{cohortId:d.cohort.cohortId,kind:v.kind,week:v.week||'',text:v.text||''});if(task.active())setSent(true);});}}>{task.busy?'전달 중…':'내용 확인 후 전달'}</button>}</CourseSheet>;}
export default function CourseReports({data,legacyOpen,onCloseLegacy}:{
 data:CourseDetail;legacyOpen:boolean;onCloseLegacy:()=>void;
}){
 const {request}=useMember(),task=useEducationTask();
 const [tableOpen,setTableOpen]=useState(false),[limit,setLimit]=useState(50);
 const [text,setText]=useState(''),[send,setSend]=useState<Send|null>(null);
 const [week,setWeek]=useState(mondayOf(data.today));
 const canReport=data.permissions.includes('reports');
 const {cohort,sheet}=data;
 async function sendSummary(){await task.run(async()=>{await request('cohortSendSummary',{cohortId:cohort.cohortId});if(task.active())task.setNotice('텔레그램 방에 집계를 보냈어요.');});}

 async function download(){
  await task.run(async()=>{
   const workbookData=await request<CourseSheetData>('cohortSheet',{cohortId:cohort.cohortId,content:true});
   if(!task.active())return;
   const xlsx=await import('xlsx');
   if(!task.active())return;
   const book=xlsx.utils.book_new(),today=educationToday();
   for(const entry of educationWorkbook(workbookData,today)){
    xlsx.utils.book_append_sheet(book,xlsx.utils.aoa_to_sheet(entry.rows),entry.name);
   }
   xlsx.writeFile(book,`${workbookData.cohort.title}_취합_${today}.xlsx`.replace(/[\\/:*?"<>|]/g,'_'));
   task.setNotice('전체 교육생의 6개 시트 엑셀을 준비했어요.');
  });
 }
 function closeTable(){
  setTableOpen(false);
  setLimit(50);
  if(legacyOpen)onCloseLegacy();
 }
 const downloadButton=<button className="secondary" disabled={task.busy} onClick={()=>void download()}>{task.busy?'엑셀 준비 중…':'엑셀 받기'}</button>;
 const status=<><ErrorNote message={task.error}/>{task.notice?<p role="status">{task.notice}</p>:null}</>;
 return <>
  <div className={styles.courseActions}>
   <button className="primary" onClick={()=>setTableOpen(true)}>취합 표</button>
   {canReport?<>
    {downloadButton}
    <button className="secondary" disabled={task.busy||!cohort.tgChat} onClick={()=>void sendSummary()}>지금 집계 보내기</button>
   </>:null}
  </div>
  {!tableOpen&&!legacyOpen?status:null}
  {(tableOpen||legacyOpen)&&!send?<CourseSheet title={cohort.title+' 취합'} onClose={closeTable} busy={task.busy}>
   <p className={styles.courseNote}>교육생 {sheet.rows.length}명{canReport?' · 날짜별 출석·과제는 [엑셀 받기]에 시트로 들어 있어요.':''}</p>
   <div className={styles.courseReportTable}>
    <table><thead><tr>
     {['교회','이름','출석','과제'].map(label=><th scope="col" key={label}>{label}</th>)}
     {sheet.assignments.map(assignment=><th scope="col" key={assignment.assignmentId}>{assignment.title}</th>)}
     {sheet.exams.map(exam=><th scope="col" key={exam.date+'|'+exam.subject}>{shortDate(exam.date)} {exam.subject}</th>)}
    </tr></thead><tbody>{sheet.rows.slice(0,limit).map(row=><tr key={row.memberId}>
     <td>{row.church}</td><th scope="row">{row.name}</th><td>{row.attended}/{row.held}</td><td>{row.submitted}/{row.expected}</td>
     {row.perAssign.map((value,index)=><td key={'assignment-'+index}>{value}</td>)}
     {row.scores.map((value,index)=><td key={'exam-'+index}>{value??''}</td>)}
    </tr>)}</tbody></table>
   </div>
   {sheet.rows.length>limit?<button className="secondary" onClick={()=>setLimit(n=>n+50)}>더 보기</button>:null}
   {canReport?<div className={styles.editActions}><button className="primary" disabled={task.busy} onClick={()=>void download()}>{task.busy?'엑셀 준비 중…':'엑셀 받기'}</button></div>:null}
   {status}
   <details>
    <summary>표 이미지·추가 전달</summary>
    <label>일정표 주차<input type="date" value={week} onChange={e=>{if(e.target.value)setWeek(mondayOf(e.target.value));}}/></label>
    {(['timetable','attend','assign','score'] as const).map(kind=><CourseBoardActions key={kind} data={data} kind={kind} namedButtons week={kind==='timetable'?week:''}/>)}
    {canReport?<>
     <button className="secondary" disabled={!cohort.tgChat} onClick={()=>setSend({kind:'all'})}>출석·과제·시험 표 함께 전달</button>
     <label>교육생 안내 글<textarea maxLength={3900} rows={5} value={text} onChange={e=>setText(e.target.value)}/></label>
     <button className="secondary" disabled={!text.trim()||!cohort.tgChat} onClick={()=>setSend({kind:'text',text})}>안내 글 전달 내용 확인</button>
    </>:null}
   </details>
  </CourseSheet>:null}
  {canReport&&send?<SendReport data={data} value={send} onClose={()=>setSend(null)}/>:null}
 </>;
}
