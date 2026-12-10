'use client';
import ClassicFeedbackText from '../presentation/ClassicFeedbackText';
import {useEffect,useState} from 'react';
import {useRoomQuery} from './RoomArea';
import {ErrorNote,Loading} from '../Ui';
import type {RoomRecords as Records,RoomRecord} from '../../lib/rooms';
const tabs:[keyof Omit<Records,'goalMonth'|'concept'>,string][]=[['info','파악 정보'],['acts','활동 기록'],['history','단계 이력'],['stageFb','단계향상'],['moving','감동주기'],['plans','개강 계획'],['hearts','HEARTS·교관 답변'],['infoFeedback','파악 정보 피드백'],['master','종합 피드백']];
function RecordBody({row}:{row:RoomRecord}){return <>{row.basis?<p className="muted">{row.basis}</p>:null}{row.roles?.length?<p>{row.roles.join(' · ')} · {row.items?.join(', ')} · {row.stage}</p>:null}{row.from||row.to?<p>{row.from||'처음'} → {row.to}</p>:null}{[['내용',row.text],['상황',row.situation],['AI 피드백',row.ai],['교관 답변',row.answer],['상담·교육',[row.consult,row.subject].filter(Boolean).join(' · ')],['오늘 한 일',row.today],['다음 계획',row.next],['반응',[row.reaction,row.reactionNote].filter(Boolean).join(' · ')],['요청사항',row.special],['메모',row.memo]].map(([label,value])=>value?<div key={label}><h4>{label}{label==='교관 답변'&&row.handler?` · ${row.handler}`:''}</h4><ClassicFeedbackText text={value}/></div>:null)}</>;}
const feedbackTabs = new Set<keyof Omit<Records, 'goalMonth'>>([
  'moving', 'infoFeedback', 'master',
]);

function ActivityCard({row}:{row:RoomRecord}){
 const fields=[
  ['상담 제목',row.consult],['과목',row.subject],
  ['반응',[row.reaction,row.reactionNote].filter(Boolean).join(' — ')],
  ['한 일',row.today],['다음',row.next],['특이사항',row.special],
 ];
 return <div className="tr-card">
  <div className="h">
   <b>{row.at.slice(0,10)}</b>
   {row.by&&<span>{row.by}</span>}
   {!!row.roles?.length&&<span className="tr-chip">{row.roles.join('·')}</span>}
   {row.stage&&<span>단계 {row.stage}</span>}
  </div>
  {!!row.items?.length&&<strong>{row.items.join(', ')}</strong>}
  {fields.map(([label,value])=>value&&<div className="pre-wrap" key={label}><span className="k">{label}</span> {value}</div>)}
 </div>;
}

function StageHistory({rows}:{rows:RoomRecord[]}){
 return rows.length>0&&<>
  <div className="tr-sec">📈 단계 이력</div>
  {rows.map((row,index)=><div className="tr-card" key={index}>
   <b>{row.at}</b> · {row.from||'처음'} → <b>{row.to}</b>
   {row.memo&&<div className="muted pre-wrap">{row.memo}</div>}
  </div>)}
 </>;
}

export default function RoomRecords({ targetId, view, isOwner }: {
  targetId: string;
  view?: keyof Omit<Records, 'goalMonth'>;
  isOwner?: boolean;
}) {
  const result = useRoomQuery<Records>('getRoomRecords', { targetId });
  const [selectedTab, setSelectedTab] = useState<keyof Omit<Records, 'goalMonth'>>('info');
  const [page, setPage] = useState(1);
  const tab = view ?? selectedTab;
  const rows = result.data?.[tab] ?? [];
  const infoFeedback = result.data?.infoFeedback ?? [];
  const continuous = tab === 'stageFb' || tab === 'plans' || tab === 'hearts';
  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, totalPages);
  const pageRows = rows.slice((current - 1) * pageSize, current * pageSize);
  const tabLabel = tabs.find(([key]) => key === tab)?.[1];

  useEffect(() => { setPage(1); }, [targetId, tab]);

  return (
    <section className="classic-room-records" data-continuous={continuous||undefined}>
      {!isOwner&&<p className="tr-note">👀 담당 교사가 남긴 기록이에요. <b>보기만</b> 할 수 있어요.</p>}
      {!view && (
        <nav className="tabs" aria-label="방의 누적 기록">
          {tabs.map(([key, label]) => (
            <button className="secondary" key={key} aria-pressed={tab === key} onClick={() => setSelectedTab(key)}>
              {label}{result.data ? ` ${(result.data[key]?.length||0)}` : ''}
            </button>
          ))}
        </nav>
      )}
      <ErrorNote message={result.error} retry={result.reload} />
      {result.loading ? <Loading /> : (
        <>
          {!continuous&&<div className="pager">
            <span>{rows.length.toLocaleString()}건 · {current}/{totalPages}쪽</span>
            {totalPages > 1 && (
              <div>
                <button className="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)}>이전 기록</button>
                <button className="secondary" disabled={current >= totalPages} onClick={() => setPage(current + 1)}>다음 기록</button>
              </div>
            )}
          </div>}
          {tab === 'info' ? (
            <>
              {pageRows.map((row, index) => (
                <div className="tr-card" key={`${current}-${index}`}>
                  <div className="h">
                    {row.cat?.split(',').map((category, i) => <span className="tr-chip" key={i}>{category.trim()}</span>)}
                    <span>{row.at.slice(0, 10)}</span>
                  </div>
                  <div className="pre-wrap">{row.text}</div>
                </div>
              ))}
              {!rows.length && <p className="tr-note">아직 정보 기록이 없어요.</p>}
              {infoFeedback.length > 0 && (
                <>
                  <div className="tr-sec">🤖 정보 기록 AI 피드백</div>
                  {infoFeedback.map((row, index) => (
                    <details className="tr-card tr-fb" key={`${targetId}-${index}`} open={index === 0}>
                      <summary><b>{row.at.slice(0, 10)}</b> · {(row.basis || 'AI 피드백').slice(0, 60)}</summary>
                      <div className="tr-fb-b"><ClassicFeedbackText text={row.text||''}/></div>
                    </details>
                  ))}
                </>
              )}
            </>
          ) : tab==='acts' ? (
            <>
              <div className="tr-sec">📝 활동 이력 <span className="muted">{rows.length.toLocaleString()}건</span></div>
              {pageRows.map((row,index)=><ActivityCard key={index} row={row}/>)}
              {!rows.length&&<p className="tr-note">아직 활동 기록이 없어요.</p>}
              <StageHistory rows={result.data?.history||[]}/>
            </>
          ) : tab==='stageFb' ? (
            rows.length>0?rows.map((row,index)=>(
              <details className="tr-card tr-fb" key={`${row.at}-${index}`} open={index===0}>
                <summary><b>{row.at.slice(0,10)}</b> · {row.about||'단계향상'} 기록에 대한 피드백</summary>
                <div className="tr-fb-b"><ClassicFeedbackText text={row.text||''}/></div>
              </details>
            )):<p className="tr-note">아직 받은 단계향상 피드백이 없어요.</p>
          ) : tab==='plans' ? (
            rows.length>0?rows.map((row,index)=>(
              <details className="tr-card tr-fb" key={`plan-${row.at}-${index}`} open={index===0}>
                <summary><b>{row.at.slice(0,10)}</b> · {(row.basis||'센터 인도 계획').slice(0,60)}</summary>
                <div className="tr-fb-b"><ClassicFeedbackText text={row.text||''}/></div>
              </details>
            )):<p className="tr-note">아직 받은 센터 인도(개강) 계획이 없어요.</p>
          ) : tab==='hearts' ? (
            rows.length>0?rows.map((row,index)=>(
              <details className="tr-card tr-fb" key={`hearts-${row.at}-${index}`} open={index===0}>
                <summary><b>{row.at.slice(0,10)}</b> · {row.source||'상담'}{row.answer?' · 교관 답 있음':''}</summary>
                <div className="tr-fb-b">
                  <div className="tr-fb-sit">{row.situation||''}</div>
                  {row.ai?<ClassicFeedbackText text={row.ai}/>:null}
                  {row.answer?<div className="tr-fb-ans"><b>🧑‍🏫 {row.handler||'교관'} 답</b><ClassicFeedbackText text={row.answer}/></div>:null}
                </div>
              </details>
            )):<p className="tr-note">아직 이 섭외자 이야기로 받은 HEARTS 상담이 없어요.</p>
          ) : (
            <>
              {pageRows.map((row, index) => (
                <details className="tr-card tr-fb" key={`${tab}-${current}-${index}`} open={feedbackTabs.has(tab) && current === 1 && index === 0}>
                  <summary>{row.at} · {row.cat || row.about || row.by || row.source || tabLabel}</summary>
                  <div className="tr-fb-b"><RecordBody row={row} /></div>
                </details>
              ))}
              {!rows.length && <p className="empty">아직 남긴 기록이 없어요.</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}
