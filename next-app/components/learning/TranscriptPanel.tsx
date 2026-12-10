'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {ErrorNote} from '../Ui';
import {VT_TABS,VT_AUTO_SKIP,vtText,vtMsgs,vtLesson,esc} from '../../lib/learning-content.mjs';
import {browserDownload,type Video,type Transcript} from '../../lib/learning';
import {useLearningJobs} from './LearningJobs';
import {useLearningTask} from './useLearningTask';
type PanelProps = {
  video: Video;
  duration: number;
  seek: (seconds: number) => void;
  tab: string;
  selectTab: (tab: string) => void;
};

function TimeLinks({text, seek}: {text:string; seek:PanelProps['seek']}) {
  const pieces = text.split(/(\[(?:\d{1,2}:)?\d{1,2}:\d{2}\])/g);
  return pieces.map((piece, index) => {
    if (index % 2 === 0) return piece;
    const time = piece.slice(1, -1);
    const seconds = time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
    return <button key={index} type="button" className="vt-ts" onClick={() => seek(seconds)}>{time}</button>;
  });
}

function Inline({text, seek}: {text:string; seek:PanelProps['seek']}) {
  return text.split(/(\*\*.+?\*\*)/g).map((part, i) => i % 2
    ? <strong key={i}><TimeLinks text={part.slice(2,-2)} seek={seek}/></strong>
    : <TimeLinks key={i} text={part} seek={seek}/>);
}

function TranscriptText({text, seek}: {text:string; seek:PanelProps['seek']}) {
  const nodes:ReactNode[] = [];
  let list:string[] = [];
  function flushList() {
    if (!list.length) return;
    nodes.push(<ul key={nodes.length}>{list.map((line, i) => <li key={i}><Inline text={line} seek={seek}/></li>)}</ul>);
    list = [];
  }
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (/^[-*] /.test(t)) {list.push(t.slice(2));continue;}
    flushList();
    if (!t) continue;
    const key = nodes.length;
    const heading = t.match(/^(#{1,4})\s+(.*)$/);
    if (/^-{3,}$/.test(t)) nodes.push(<hr key={key}/>);
    else if (heading) {
      const H = heading[1].length === 1 ? 'h2' : heading[1].length === 2 ? 'h3' : 'h4';
      nodes.push(<H key={key}><Inline text={heading[2]} seek={seek}/></H>);
    } else if(t.startsWith('>')) nodes.push(<blockquote key={key}><Inline text={t.replace(/^>\s?/, '')} seek={seek}/></blockquote>);
    else nodes.push(<p key={key}><Inline text={t} seek={seek}/></p>);
  }
  flushList();
  return <>{nodes}</>;
}

export default function TranscriptPanel({video, duration, seek, tab, selectTab}:PanelProps) {
  const {access} = useMember();
  const result = useQuery<Transcript>('getVideoTranscript',{id:video.id});
  const {jobs, run} = useLearningJobs();
  const job = jobs[video.id];
  const task = useLearningTask();
  const [confirmRestart, setConfirmRestart] = useState(false);
  useEffect(() => { if (job?.version) result.reload(); }, [job?.version, result.reload]);
  const data = result.data;
  const hasMaterials = !!(data?.exists && (data.summary || data.transcript));
  const text = data ? vtText(video, data, tab) : '';
  const makeButton = access.isAdmin && !job?.running &&
    <button type="button" className="vt-make" onClick={() => run(video,{duration})}>✨ 지금 바로 만들기</button>;

  async function copy(message?:string) {
    await task.run(async () => {
      if(message !== undefined) await navigator.clipboard.writeText(message);
      else {
        const doc = vtLesson(video,data,tab);
        try {
          if (typeof ClipboardItem === 'undefined' || !navigator.clipboard.write) await navigator.clipboard.writeText(doc.plain);
          else await navigator.clipboard.write([new ClipboardItem({
            'text/html':new Blob([doc.html],{type:'text/html'}),
            'text/plain':new Blob([doc.plain],{type:'text/plain'})
          })]);
        } catch { await navigator.clipboard.writeText(doc.plain); }
      }
      if(task.alive.current) task.setNotice(message === undefined ? '교안 모양으로 복사했어요. 붙여 넣어 보세요.' : '문구를 복사했어요. 카톡에 붙여 넣으세요.');
    });
  }

  function download(kind:string) {
    const doc = vtLesson(video,data,kind);
    const label = kind==='all' ? '전체자료' : VT_TABS.find(t => t[0]===kind)?.[2] || kind;
    const file = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"><meta name="ProgId" content="Word.Document"><title>${esc(video.title)}</title></head>
<body>${doc.html}</body></html>`;
    browserDownload(file,'application/msword;charset=utf-8',`${video.title}_${label.replace(/ /g,'')}.doc`);
    task.setNotice('파일을 준비했어요. 다운로드 목록에서 확인해 주세요.');
  }

  function restart() {
    if(!confirmRestart) {setConfirmRestart(true);return;}
    setConfirmRestart(false);
    run(video,{restart:true,duration});
  }

  return <section className="vt-box" aria-label="녹취·교안 자료">
    {!hasMaterials && <div className="vt-head">📝 녹취·교안 자료</div>}
    {job?.running && <><div className="vt-prog" role="status">{job.message}</div><p className="vt-note">영상 길이에 따라 몇 분 걸려요. 이 화면을 닫아도 앱을 켜 두면 계속 만들어요.</p></>}
    <ErrorNote message={job?.error||''}/>
    <ErrorNote message={result.error} retry={result.reload}/>
    {result.loading && !data && <p className="vt-note" role="status">불러오는 중...</p>}
    {data && !hasMaterials && !job?.running && <>
      <p className="vt-note">{VT_AUTO_SKIP.test(video.title) ? '말 없는 음악 영상이라 자동으로 만들지 않아요.' : <>녹취·요약·교안·나눔 질문·퀴즈·전도 문구를 AI가 <b>자동으로 만들고 있어요.</b> 새 영상은 보통 1~2시간 안에 준비돼요.</>}</p>
      {access.isAdmin && data.error && <p className="vt-note">최근 오류: {data.error}</p>}
      {makeButton}
    </>}
    {hasMaterials && <>
      <nav className="vt-tabs" aria-label="영상 자료">{VT_TABS.map(([key,label]) =>
        <button type="button" key={key} className={tab===key?'on':''} aria-pressed={tab===key} onClick={() => {if (key===tab && !result.loading) result.reload();selectTab(key);setConfirmRestart(false);task.setNotice('');}}>{label}</button>
      )}</nav>
      {text && <div className="vt-acts">
        <button type="button" onClick={() => download(tab)}>⬇ 워드로 받기</button>
        <button type="button" disabled={task.busy} onClick={() => void copy()}>📋 교안으로 복사</button>
      </div>}
      <div className="vt-body">{!text ? <><p className="vt-note">이 자료는 자동으로 만드는 중이에요. 조금 뒤에 다시 열어 보세요.{access.isAdmin && data?.error && <><br/>최근 오류: {data.error}</>}</p>{makeButton}</>
        : tab==='outreach' ? vtMsgs(text).map((m:{title:string;body:string},i:number) =>
          <div className="vt-msg" key={i}><b>{m.title}</b><p className="preserve-lines">{m.body}</p>
            <button type="button" disabled={task.busy} onClick={() => void copy(m.body)}>📋 이 문구 복사</button></div>)
        : <TranscriptText text={text} seek={seek}/>}</div>
      <div className="vt-foot">
        <button type="button" className="vt-link" onClick={() => download('all')}>⬇ 전체 자료 한 파일로 받기 (워드)</button>
        <span>AI가 만든 자료라 성경 구절·이름이 틀릴 수 있어요. 쓰기 전에 한 번 확인해 주세요.</span>
        {access.isAdmin && <button type="button" className="vt-link vt-redo" disabled={job?.running} onClick={restart}>{confirmRestart?'한 번 더 누르면 처음부터 다시 만들어요':'↻ 다시 만들기'}</button>}
      </div>
    </>}
    {data && !text && <button type="button" className="vt-link vt-refresh" disabled={result.loading||job?.running} onClick={result.reload}>자료 새로고침</button>}
    <ErrorNote message={task.error}/>
    {task.notice && <p className="vt-note" role="status">{task.notice}</p>}
  </section>;
}
