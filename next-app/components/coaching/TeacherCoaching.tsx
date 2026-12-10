'use client';
import { useEffect, useRef, useState } from 'react';
import { useMember } from '../MemberArea';
import { resultText, teacherRequest } from '../../lib/coaching';
import ResultPanel, { type CoachingResult } from './ResultPanel';

export default function TeacherCoaching({ onEscalated }: { onEscalated: () => void }) {
 const { request, session, view } = useMember();
 const [text, setText] = useState(view?.teacherDraft || '');
 const [result, setResult] = useState<CoachingResult | null>(null);
 const [error, setError] = useState('');
 const [busy, setBusy] = useState(false);
 const alive = useRef(true);
 const lock = useRef(false);
 useEffect(() => {
  alive.current = true;
  return () => { alive.current = false; };
 }, []);

 async function generate() {
  if (lock.current) return;
  const situation = text.trim();
  if (!situation) {
   window.alert('상황을 입력해주세요.');
   return;
  }
  lock.current = true;
  setBusy(true);
  setError('');
  setResult(null);
  try {
   const response = await request<{ coachText: string; receiptNo: string }>('aiCoach', teacherRequest(situation));
   const answer = resultText(response.coachText);
   if (alive.current) setResult({ text: answer, situation, receiptNo: response.receiptNo });
  } catch (failure) {
   if (alive.current) setError(failure instanceof Error ? failure.message : '코칭을 만들지 못했어요.');
  } finally {
   lock.current = false;
   if (alive.current) setBusy(false);
  }
 }

 return <>
  <p className="classic-coach-identity">{session.account.name}님 ({session.account.memberId})</p>
  <section className="kko-card kko-card-in">
   <form onSubmit={event => { event.preventDefault(); void generate(); }}>
    <label><span className="sr-only">상황과 고민</span><textarea className="kko-input" placeholder="겪고 계신 어려움이나 상황을 구체적으로 적어주세요." rows={5} value={text} disabled={busy} onChange={event => {
     setText(event.target.value);
     if (view) view.teacherDraft = event.target.value;
    }}/></label>
    <button className="kko-btn-main" disabled={busy}>{busy ? 'AI가 코칭 대본을 생성 중입니다...' : 'AI 코칭 받기'}</button>
   </form>
  </section>
  {error ? <section className="classic-coach-result classic-teacher-result" aria-label="상담 결과">
   <div className="kko-card kko-card-in classic-teacher-answer" role="alert">오류가 발생했습니다: {error}</div>
  </section> : null}
  {result ? <ResultPanel key={result.receiptNo} result={result} onEscalated={onEscalated}/> : null}
 </>;
}
