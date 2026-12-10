'use client';

import {useRef, useState, type FormEvent} from 'react';
import {ORG_DEPTS} from '../../lib/directory';
import {downloadBase64} from '../../lib/download';
import {useMember} from '../MemberArea';
import {ErrorNote} from '../Ui';
import styles from './TeacherDirectory.module.css';

export default function TeacherExport({regionsByDept, initialDept}: {regionsByDept: Record<string, string[]>; initialDept: string}) {
  const {request} = useMember();
  const [dept, setDept] = useState(initialDept);
  const [region, setRegion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    const passwordInput = event.currentTarget.elements.namedItem('password');
    pending.current = true;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const result = await request<{fileName: string; base64: string}>('exportTeacherList', {
        dept, region, period: String(data.get('period')), password: String(data.get('password')),
      });
      downloadBase64(result.fileName, result.base64);
      setMessage(`엑셀을 받았어요: ${result.fileName}`);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      if (passwordInput instanceof HTMLInputElement) passwordInput.value = '';
      pending.current = false;
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className={styles.exportForm} aria-label="교사 명단 엑셀">
    <fieldset disabled={busy}>
      <label><span className="sr-only">다운로드 부서</span><select aria-label="다운로드 부서" value={dept} onChange={event => {setDept(event.target.value); setRegion('');}}>
        <option value="">전체 부서</option>{ORG_DEPTS.map(item => <option key={item}>{item}</option>)}
      </select></label>
      {dept ? <label><span className="sr-only">다운로드 지역</span><select aria-label="다운로드 지역" value={region} onChange={event => setRegion(event.target.value)}>
        <option value="">부서 전체 + 지역별 시트</option>{(regionsByDept[dept] || []).map(item => <option key={item}>{item}</option>)}
      </select></label> : null}
      <label><span className="sr-only">활동 집계 기간</span><select aria-label="활동 집계 기간" name="period" defaultValue="prev">
        <option value="this">이번 달</option><option value="prev">지난 달</option><option value="all">누적</option>
      </select></label>
      <label><span className="sr-only">다운로드 비밀번호</span><input aria-label="다운로드 비밀번호" name="password" type="password" placeholder="비밀번호" autoComplete="off" required/></label>
      <button className="primary" type="submit">{busy ? '만드는 중…' : '받기'}</button>
    </fieldset>
    <p className={styles.hint}>전체 부서에서는 부서별 시트를, 한 부서를 고르면 부서 전체와 지역별 시트를 받을 수 있어요. 활동 항목은 고른 기간의 건수예요.</p>
    <ErrorNote message={error}/>
    {message ? <p role="status">{message}</p> : null}
  </form>;
}
