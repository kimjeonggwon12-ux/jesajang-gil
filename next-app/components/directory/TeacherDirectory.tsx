'use client';

import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote, Loading} from '../Ui';
import {useQuery} from '../../lib/use-query';
import {defaultDirectoryFilter, directoryParams, ORG_DEPTS, selectionAfterChange, tierChanges, type Directory, type DirectoryFilter, type Teacher} from '../../lib/directory';
import TeacherDetail from './TeacherDetail';
import TeacherDirectoryTable, {TeacherPositionTable} from './TeacherDirectoryTable';
import TeacherExport from './TeacherExport';
import TeacherPositionReview, {type PositionChange} from './TeacherPositionReview';
import {EncouragementComposer} from '../home/Encouragements';
import styles from './TeacherDirectory.module.css';

type ChangeResult = {changed: {memberId: string}[]; failed: {memberId: string; error: string}[]};
type TierReview = {review: string; changed: {memberId: string; name: string; prevTier: string; tier: string}[]; failed: {memberId: string; error: string}[]};
type DirectorySummary = Pick<Directory, 'total' | 'pages' | 'tiers' | 'regionsByDept' | 'adminCount' | 'pendingTotal'>;

export default function TeacherDirectory({embedded = false}: {embedded?: boolean}) {
  const {access, request} = useMember();
  const {canManageRoster, canExportTeachers, canChangeTier} = access.permissions;
  const [ready, setReady] = useState(false);
  const [filter, setFilter] = useState(defaultDirectoryFilter);
  const [search, setSearch] = useState('');
  const [composing, setComposing] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(new Map<string, Teacher>());
  const [selecting, setSelecting] = useState(false);
  const [allSelected, setAllSelected] = useState(false);
  const [detail, setDetail] = useState<Teacher | null>(null);
  const [positionChange, setPositionChange] = useState<PositionChange | null>(null);
  const [encouragementTarget,setEncouragementTarget]=useState<Teacher|null>(null);
  const [exporting, setExporting] = useState(false);
  const [tier, setTier] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const selectSequence = useRef(0);
  const mutationPending = useRef(false);
  const result = useQuery<Directory>('getTeacherDirectory', directoryParams(filter, page, limit), ready);
  const data = result.data;
  const [lastSummary, setLastSummary] = useState<DirectorySummary | null>(null);
  const summary = data ?? lastSummary;
  const rows = data?.rows ?? [];
  const displayPage = data?.page ?? page;

  useEffect(() => {
    if (!data) return;
    const {total, pages, tiers, regionsByDept, adminCount, pendingTotal} = data;
    setLastSummary({total, pages, tiers, regionsByDept, adminCount, pendingTotal});
  }, [data]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const dept = params.get('dept') ?? '';
    const query = params.get('query') ?? '';
    setFilter({...defaultDirectoryFilter, dept: ORG_DEPTS.includes(dept) ? dept : '', region: params.get('region') ?? '', query});
    setSearch(query);
    setReady(true);
    return () => {selectSequence.current++;};
  }, []);

  const changeFilter = useCallback((patch: Partial<DirectoryFilter>) => {
    selectSequence.current++;
    setSelecting(false);
    setAllSelected(false);
    setFilter(current => ({...current, ...patch}));
    setPage(1);
    setError('');
  }, []);

  useEffect(() => {
    if (!embedded || !ready || composing || busy || search.trim() === filter.query) return;
    const timer = setTimeout(() => changeFilter({query: search.trim()}), 250);
    return () => clearTimeout(timer);
  }, [busy, changeFilter, composing, embedded, filter.query, ready, search]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    if (!composing && search.trim() !== filter.query) changeFilter({query: search.trim()});
  }

  function changeDepartment(dept: string) {
    changeFilter({dept, region: ''});
  }

  function clearSelection() {
    selectSequence.current++;
    setSelecting(false);
    setSelected(new Map());
    setAllSelected(false);
  }

  async function selectAll(checked: boolean) {
    const sequence = ++selectSequence.current;
    setError('');
    setSelecting(true);
    try {
      const all = await request<Directory>('getTeacherDirectory', directoryParams(filter, 1, 0));
      if (sequence !== selectSequence.current) return;
      setSelected(current => {
        const next = new Map(current);
        for (const row of all.rows) {
          if (checked) next.set(row.memberId, row);
          else next.delete(row.memberId);
        }
        return next;
      });
      setAllSelected(checked);
    } catch (error) {
      if (sequence === selectSequence.current) setError((error as Error).message);
    } finally {
      if (sequence === selectSequence.current) setSelecting(false);
    }
  }

  function toggle(row: Teacher) {
    selectSequence.current++;
    setSelecting(false);
    setAllSelected(false);
    setSelected(current => {
      const next = new Map(current);
      if (next.has(row.memberId)) next.delete(row.memberId);
      else next.set(row.memberId, row);
      return next;
    });
  }

  async function confirmChanges(suggested: boolean) {
    if (mutationPending.current) return;
    setNote('');
    if (!canChangeTier) {
      setNote('⚠️ 전도 담당자만 변경할 수 있어요.');
      return;
    }
    if (!suggested && !tier) {
      setNote('⚠️ 변경할 등급을 선택해주세요.');
      return;
    }
    const items = tierChanges([...selected.values()], tier, suggested);
    if (!items.length) {
      setNote('⚠️ 변경할 대상이 없어요. (이미 그 등급이거나, 제안이 없는 분만 선택됐어요)');
      return;
    }
    if (items.length > 500) {
      setNote('⚠️ 승인 실패: 한 번에 최대 500명까지 승인할 수 있습니다.');
      return;
    }
    mutationPending.current = true;
    setBusy(true);
    try {
      const review = await request<TierReview>('previewTierChange', {items});
      if (!review.changed.length) throw new Error('변경할 수 있는 대상이 없어요. 명단을 다시 불러와 주세요.');
      const summary = review.changed.map(row => `${row.name}: ${row.prevTier} → ${row.tier}`).join('\n');
      if (!window.confirm(`${access.name}님 승인으로 ${review.changed.length}명의 등급을 변경합니다.\n${summary}\n변경 제외 ${review.failed.length}명\n진행할까요?`)) return;
      const result = await request<ChangeResult>('bulkChangeTier', {items, review: review.review, confirmed: true});
      setSelected(current => selectionAfterChange(current, result.changed));
      setNote(`${result.changed.length}명 승인 완료` + (result.failed.length ? ` (실패 ${result.failed.length}명)` : ''));
      reload();
    } catch (error) {
      setNote('⚠️ 승인 실패: ' + (error as Error).message);
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }

  function reload() {
    selectSequence.current++;
    setSelecting(false);
    setAllSelected(false);
    result.reload();
  }

  function changePage(next: number) {
    selectSequence.current++;
    setSelecting(false);
    setPage(next);
  }

  function reviewPosition(teacher: Teacher, position: string) {
    if(positionChange)return;
    setDetail(null);
    setPositionChange({teacher, position});
  }

  const regions = (summary?.regionsByDept[filter.dept] || [filter.region]).filter(region => region && region !== '지역 없음');
  const tiers = summary?.tiers || (filter.tier ? [filter.tier] : []);
  return <section className={embedded ? styles.embedded + ' ' + styles.directory : styles.directory} aria-labelledby="teacher-directory-title">
    <header className={`${styles.banner} tl-banner`}>
      {embedded ? <h2 className="tl-banner-t" id="teacher-directory-title">교사 명단 관리</h2> :
        <h1 className="tl-banner-t" id="teacher-directory-title">교사 명단</h1>}
      <p className="tl-banner-s">부서를 고르면 그 부서의 교사 현황과 센터 등록 실적을 보고, 교관·지역장 지정과 등급 승인을 할 수 있습니다.</p>
    </header>
    {embedded ? <div className={`${styles.departments} tl-dept-tabs`} role="group" aria-label="부서">
      {['', ...ORG_DEPTS.filter(dept => dept !== '기타')].map(dept =>
        <button type="button" key={dept} className={filter.dept === dept ? 'on' : undefined} aria-pressed={filter.dept === dept} disabled={busy} onClick={() => changeDepartment(dept)}>{dept || '전체'}</button>)}
    </div> : <div>
      <label htmlFor="teacher-dept">부서</label>
      <select id="teacher-dept" value={filter.dept} disabled={busy} onChange={event => changeDepartment(event.target.value)}>
        <option value="">전체 부서</option>{ORG_DEPTS.map(dept => <option key={dept}>{dept}</option>)}
      </select>
    </div>}
    <form onSubmit={submitSearch} className={`${styles.search} tl-search`}>
      <label htmlFor="teacher-search" className="sr-only">교사 검색</label>
      <input id="teacher-search" value={search} maxLength={120} autoComplete="off" disabled={busy} onChange={event => setSearch(event.target.value)} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} placeholder={`${filter.dept ? filter.dept + ' 안에서' : '전체 교사에서'} 이름·고유번호·지역·직책으로 찾기`}/>
      {search ? <button className="clr" type="button" aria-label="검색어 지우기" disabled={busy} onClick={() => {setSearch(''); changeFilter({query: ''});}}>✕</button> : null}
      {!embedded ? <button className="primary" type="submit" disabled={busy}>검색</button> : null}
    </form>

    {canChangeTier ? <section className={styles.bulk} aria-labelledby="teacher-tier-approval">
      <div className={styles.summary}>
        <div><h3 id="teacher-tier-approval" className="bulk-title">등급 승인</h3><span className="bulk-title-sub">전도 담당자만 할 수 있어요</span></div>
        <strong role="status">{selecting ? '다른 페이지까지 선택 중…' : `선택 ${selected.size.toLocaleString()}명`}</strong>
      </div>
      <button type="button" className="text-button" disabled={busy} onClick={clearSelection}>선택 해제</button>
      <div className={styles.bulkControls}>
        <span>전도부 · {access.name}</span>
        <select aria-label="변경할 등급" value={tier} onChange={event => setTier(event.target.value)} disabled={busy}>
          <option value="">변경할 등급</option>{tiers.map(tier => <option key={tier}>{tier}</option>)}
        </select>
        <button type="button" className="primary" disabled={!selected.size || selecting || busy} onClick={() => confirmChanges(false)}>{busy ? '처리 중…' : `선택 ${selected.size}명 승인`}</button>
      </div>
      <button type="button" className="secondary" disabled={!selected.size || selecting || busy} onClick={() => confirmChanges(true)}>제안대로 승인 (선택한 사람 중 등급 제안이 있는 분만, 각자의 제안 등급으로)</button>
      {note ? <div className={styles.bulkNote} role={note.startsWith('⚠️') ? 'alert' : 'status'}>{note}</div> : null}
      <p className={styles.hint}>근거: 표의 "최근 1년 센터 등록" 건수·이번 달 활동·등급 제안. 승인 내용은 등급변경이력에 승인자와 함께 기록돼요.</p>
    </section> : null}

    <fieldset className={styles.filters} disabled={busy}>
      <label><span className="sr-only">지역</span><select id="teacher-region" aria-label="지역" value={filter.region} disabled={!filter.dept} onChange={event => changeFilter({region: event.target.value})}>
        <option value="">지역 전체</option>{regions.map(region => <option key={region}>{region}</option>)}
      </select></label>
      <label><span className="sr-only">직책</span><select id="teacher-admin" aria-label="직책" value={filter.adminOnly ? 'admin' : ''} onChange={event => changeFilter({adminOnly: !!event.target.value, ...(event.target.value ? {dept: '', region: ''} : {})})}>
        <option value="">직책 전체</option><option value="admin">관리자만 ({summary?.adminCount ?? 0}명)</option>
      </select></label>
      <label><span className="sr-only">등급</span><select id="teacher-tier" aria-label="등급" value={filter.tier} onChange={event => changeFilter({tier: event.target.value})}>
        <option value="">등급 전체</option>{tiers.map(tier => <option key={tier}>{tier}</option>)}
      </select></label>
      <label><span className="sr-only">활동 신청</span><select id="teacher-apply" aria-label="활동 신청" value={filter.apply} onChange={event => changeFilter({apply: event.target.value})}>
        <option value="">활동 신청 전체</option><option value="yes">신청 있음</option><option value="no">신청 없음</option>
      </select></label>
      <label className={styles.numberFilter}>최근 1년 센터 등록
        <input title="최근 1년 인도 실적으로 거릅니다." aria-label="최근 1년 센터 등록 건수" type="number" min="0" placeholder="0" value={filter.minLeads || ''} onChange={event => changeFilter({minLeads: Math.max(0, Number(event.target.value) || 0)})}/> 건↑
      </label>
    </fieldset>

    <div className={styles.summary}>
      <span className="tl-count" role="status">{result.loading ? '명단 불러오는 중…' : `전체 ${(summary?.total ?? 0).toLocaleString()}명 · ${rows.length}명 표시`}</span>
      <div className={styles.listOptions}>
        {!!summary?.pendingTotal || filter.pendingOnly ? <label className={styles.checkbox}><input type="checkbox" checked={filter.pendingOnly} disabled={busy} onChange={event => changeFilter({pendingOnly: event.target.checked})}/>
          등급 제안{summary ? ` ${summary.pendingTotal}건` : ''}만 보기</label> : null}
        <div className={styles.segment} role="group" aria-label="표시 인원">
          {[20, 50, 0].map(size => <button key={size} type="button" aria-pressed={limit === size} disabled={busy} onClick={() => {setLimit(size); changePage(1);}}>{size ? `${size}명` : '전체'}</button>)}
        </div>
      </div>
    </div>

    {canExportTeachers ? <div className={styles.exportControls}>
      <button type="button" className={styles.exportButton} disabled={busy} aria-expanded={exporting} onClick={() => setExporting(open => !open)}>⬇ 엑셀 받기 {exporting ? '▴' : '▾'}</button>
    </div> : null}
    {canExportTeachers && exporting ? <TeacherExport regionsByDept={summary?.regionsByDept ?? {}} initialDept={filter.dept}/> : null}
    <ErrorNote message={result.error} retry={reload}/>
    <ErrorNote message={error}/>

    {limit !== 0 && summary && summary.pages > 1 ? <nav className={styles.pagination} aria-label="페이지">
      <button type="button" className="secondary" disabled={displayPage <= 1 || busy || result.loading} onClick={() => changePage(displayPage - 1)}>이전</button>
      <span>{displayPage} / {summary.pages}쪽</span>
      <button type="button" className="secondary" disabled={displayPage >= summary.pages || busy || result.loading} onClick={() => changePage(displayPage + 1)}>다음</button>
    </nav> : null}
    {result.loading ? <Loading/> : (data || result.error) && (filter.adminOnly ?
      <TeacherPositionTable rows={rows} onDetail={setDetail} onRemove={canManageRoster ? row => reviewPosition(row, '') : undefined}/>
      : <TeacherDirectoryTable rows={rows} selected={selected} allSelected={allSelected} selecting={selecting} busy={busy} expanded={expanded} onToggleActivity={() => setExpanded(open => !open)} onSelectAll={selectAll} onToggle={toggle} onDetail={setDetail}/>)}

    {detail ? <TeacherDetail teacher={detail} key={detail.memberId} onClose={() => setDetail(null)} onPosition={canManageRoster ? reviewPosition : undefined} onEncourage={()=>{setEncouragementTarget(detail);setDetail(null);}}/> : null}
    {encouragementTarget?<EncouragementComposer memberId={encouragementTarget.memberId} name={encouragementTarget.name} onClose={()=>setEncouragementTarget(null)}/>:null}
    {positionChange && canManageRoster ? <TeacherPositionReview change={positionChange} onClose={() => setPositionChange(null)} onChanged={reload}/> : null}
  </section>;
}
