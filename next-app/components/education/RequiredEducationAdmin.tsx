'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {useQuery} from '../../lib/use-query';
import {DEFAULT_EDUCATION, type RequiredEducation} from '../../lib/directory-detail';
import {ORG_DEPTS} from '../../lib/directory';
import {educationToday, type EducationPerson, type EducationLog} from '../../lib/required-education';
import {displayId} from '../../lib/roster-admin';
import {ErrorNote, Loading} from '../Ui';
import styles from './RequiredEducationAdmin.module.css';

const educationIcons = ['🌟', '📣', '💬', '📖', '🎓'];
const deptIcons = ['⛪', '🧭', '👨‍👩‍👧', '👩', '🧑‍🎓', '📁'];

function CompletionForm({person, category, date, onCategory, onDate, onSaved}: {
  person: EducationPerson; category: string; date: string;
  onCategory: (category: string) => void; onDate: (date: string) => void; onSaved: () => void;
}) {
  const {access, request} = useMember();
  const current = useQuery<RequiredEducation>('getRequiredEducation', {memberId: person.memberId});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const completedOn = date || educationToday();
      await request('updateRequiredEducation', {memberId: person.memberId, name: person.name, category, date: completedOn});
      setMessage(`✅ ${person.name} 교사 · ${category} · ${completedOn} 이수로 등록했습니다.`);
      current.reload();
      onSaved();
    } catch (error) {
      setError(`⚠️ 등록 실패: ${(error as Error).message}`);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <div className={styles.selected}>
      <strong>선택됨: {person.name}</strong> <span>({person.dept} {person.region})</span>
      <ErrorNote message={current.error} retry={current.reload}/>
      {current.loading ? <p>현재 이수 현황 불러오는 중...</p> : current.data && (
        <div className={styles.badges}>
          {DEFAULT_EDUCATION.map((item, index) => {
            const completed = current.data?.[item];
            return <span key={item} className={completed ? styles.registered : styles.cancelled}>
              {educationIcons[index]} {item}{completed ? ' ' + completed : ''}
            </span>;
          })}
        </div>
      )}
    </div>
    {access.permissions.canManageRoster ? <form className={styles.form} onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className={styles.fields}>
          <label>② 이수 항목<select value={category} onChange={event => onCategory(event.target.value)}>
            {DEFAULT_EDUCATION.map(item => <option key={item} value={item}>{item}</option>)}
          </select></label>
          <label>③ 이수일<input type="date" max={educationToday()} value={date} onChange={event => onDate(event.target.value)}/></label>
        </div>
        <label>④ 등록자 (전도부 담당자 또는 교관 이름)<input value={access.name} readOnly/></label>
        <button className="primary">{busy ? '등록 중...' : '이수 등록'}</button>
        <ErrorNote message={error}/>
        {message ? <p role="status" className={styles.saved}>{message}</p> : null}
      </fieldset>
    </form> : <p className="muted">이수일 등록은 교육·전도 담당자에게 요청해 주세요.</p>}
  </>;
}

function Management() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [picked, setPicked] = useState<{person: EducationPerson; revision: number} | null>(null);
  const [category, setCategory] = useState<string>(DEFAULT_EDUCATION[0]);
  const [date, setDate] = useState(educationToday);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const settling = query.trim() !== search;
  const roster = useQuery<{rows: EducationPerson[]}>('getRoster', {indexOnly: true, query: search, dept}, !!search && !settling);
  const log = useQuery<{rows: EducationLog[]}>('getRequiredEducationLog');
  const rows = roster.data?.rows ?? [];

  return <>
    <section className={styles.card}>
      <header className={styles.cardHeader}>
        <span aria-hidden="true">🎓</span>
        <div><h2>필수교육 이수 등록</h2><p>담당자는 교사의 필수교육 이수를 등록할 수 있어요. 교사 어플 공부방에서는 이수 현황을 확인해요.</p></div>
      </header>
      <p className={styles.label}>조직별 필터</p>
      <div role="group" aria-label="조직별 필터" className={styles.depts}>
        {['', ...ORG_DEPTS].map((item, index) => <button key={item} type="button" className={dept === item ? 'primary' : 'secondary'} aria-pressed={dept === item} onClick={() => setDept(item)}>
          {item ? <><span aria-hidden="true">{deptIcons[index - 1]} </span>{item}</> : '전체'}
        </button>)}
      </div>
      <label className={styles.label}>① 교사 검색 (고유번호 또는 이름)
        <input type="search" maxLength={120} placeholder="예: 00210118-00001 또는 홍길동" value={query} onChange={event => setQuery(event.target.value)}/>
      </label>
      <ErrorNote message={roster.error} retry={roster.reload}/>
      {settling || roster.loading ? <Loading/> : rows.length ? <div className={styles.results}>
        {rows.map(person => <button type="button" key={person.memberId} aria-pressed={picked?.person.memberId === person.memberId}
          onClick={() => setPicked(previous => ({person, revision: (previous?.revision ?? 0) + 1}))}>
          <strong>{person.name}</strong><span> · {person.dept} {person.region}</span>
        </button>)}
      </div> : query.trim() && !roster.error ? <p className="muted">검색 결과가 없습니다.</p> : null}
      {picked ? <CompletionForm key={picked.revision} person={picked.person} category={category} date={date}
        onCategory={setCategory} onDate={setDate} onSaved={log.reload}/> : <p className="muted">교사를 검색해서 선택하면 이수 항목·이수일을 입력할 수 있습니다.</p>}
    </section>
    <section className={styles.card}>
      <header className={styles.cardHeader}>
        <span aria-hidden="true">🗂️</span>
        <div><h2>등록 이력 목록</h2><p>최근 등록·취소 이력 최대 300건</p></div>
      </header>
      <ErrorNote message={log.error} retry={log.reload}/>
      {log.loading ? <Loading/> : log.data && (
        log.data.rows.length ? <div className={styles.logWrap} role="region" aria-label="등록 이력 표" tabIndex={0}>
          <table className={styles.logTable}>
            <thead><tr>{['등록일시', '교사명', '항목', '이수일', '등록자', '구분'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>
              {log.data.rows.map((row, index) => (
                <tr key={index}>
                  <td className="muted">{row.at}</td>
                  <td className={styles.logName}>{row.name}{displayId(row.memberId) ? <small>{displayId(row.memberId)}</small> : null}</td>
                  <td>{educationIcons[DEFAULT_EDUCATION.indexOf(row.category)]} {row.category}</td>
                  <td>{row.kind === '취소' ? '-' : row.date}</td>
                  <td>{row.registrar || '미기재'}</td>
                  <td><span className={row.kind === '취소' ? styles.cancelled : styles.registered}>{row.kind || '등록'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div> : <p className={styles.empty}>아직 등록 이력이 없습니다.</p>
      )}
    </section>
  </>;
}

export default function RequiredEducationAdmin() {
  const {access} = useMember();
  if (access.isAdmin) return <Management/>;
  return <section className="panel"><h1>필수교육 이수 관리</h1><p>교육·전도 담당자만 등록할 수 있어요. 이수 현황은 교사 명단에서 확인할 수 있어요.</p></section>;
}
