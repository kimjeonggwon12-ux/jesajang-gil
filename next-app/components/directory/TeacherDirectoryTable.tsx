'use client';

import {scheduleText, type Teacher} from '../../lib/directory';
import {DETAIL_GROUPS} from '../../lib/directory-detail';
import styles from './TeacherDirectory.module.css';

const groupNames = ['피드백', '섭외', '만남·교육', '동행복', '식구복', '동호회', '협력', '센터', '행사'];
const ranks = ['🥇', '🥈', '🥉'];

export function TeacherRank({teacher}: {teacher: Teacher}) {
  const rank = ranks[teacher.caseRank - 1];
  return rank ? <span className={styles.rank} data-rank={teacher.caseRank} title={`${teacher.dept} 사례 ${teacher.cases}건`}>
    {rank} 사례 {teacher.caseRank}위
  </span> : null;
}

type Props = {
  rows: Teacher[];
  selected: ReadonlyMap<string, Teacher>;
  allSelected: boolean;
  selecting: boolean;
  busy: boolean;
  expanded: boolean;
  onToggleActivity: () => void;
  onSelectAll: (checked: boolean) => void;
  onToggle: (row: Teacher) => void;
  onDetail: (row: Teacher) => void;
};

export default function TeacherDirectoryTable({rows, selected, allSelected, selecting, busy, expanded, onToggleActivity, onSelectAll, onToggle, onDetail}: Props) {
  return <>
    <div className={styles.tableWrap} role="region" aria-label="교사 명단 표" tabIndex={0}>
      <table className={styles.table + ' ' + styles.rosterTable}>
        <caption className="sr-only">교사 검색 결과</caption>
        <thead>
          <tr>
            <th scope="col"><input type="checkbox" aria-label="검색 결과 전체 선택" title="현재 검색 결과 전체 선택 (다른 페이지 포함)" checked={allSelected} disabled={busy || selecting || !rows.length} onChange={event => onSelectAll(event.target.checked)}/></th>
            <th scope="col">이름</th>
            <th scope="col">지역</th>
            <th scope="col">등급</th>
            <th scope="col" title="내 명함 등록 여부">명함</th>
            <th scope="col"><button type="button" className={styles.activityToggle} aria-expanded={expanded} onClick={onToggleActivity}>활동 기록 {expanded ? '◂' : '▸'}</button></th>
            {expanded ? DETAIL_GROUPS.map(([group, description], index) => <th scope="col" className={styles.group} key={group} title={description}>{groupNames[index]}</th>) : null}
            {expanded ? <th scope="col" className={styles.group}>사례</th> : null}
            <th scope="col">접속</th>
            <th scope="col" title="최근 한 달 QR 출석 횟수">출석</th>
            <th scope="col" className={styles.more}>등급 제안</th>
            <th scope="col" className={styles.more}>직책</th>
            <th scope="col" className={styles.more} title="명단의 센터 등록, 없으면 최근 1년 인도">센등</th>
            <th scope="col" className={styles.more}>활동 신청</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => <tr key={row.memberId} className={styles.clickable} onClick={event => {
            if (event.target instanceof Element && !event.target.closest('button, input, a')) onDetail(row);
          }}>
            <td><input type="checkbox" aria-label={`${row.name} 선택`} checked={selected.has(row.memberId)} disabled={busy} onChange={() => onToggle(row)}/></td>
            <th scope="row"><button type="button" className={styles.rowLink} onClick={() => onDetail(row)}>{row.name}</button><TeacherRank teacher={row}/></th>
            <td>{row.region || '-'}</td>
            <td><span className={styles.badge} data-tier={row.tier}>{row.tier || '-'}</span>
              {row.tier === '휴교사' && row.attend1m > 0 ? <span className={styles.potential} title={`최근 한 달 출석 ${row.attend1m}번`}>잠재</span> : null}
            </td>
            <td className={styles.centered}>{row._rep ? row.card ? <span className={styles.cardBadge}>등록</span> : '-' : '…'}</td>
            <td className={styles.activity}>{row._rep ? row.monthlyCount ? <><b>{row.monthlyCount}</b>건</> : 0 : '…'}</td>
            {expanded ? DETAIL_GROUPS.map(([group]) => <td className={styles.group} key={group}>{row._rep ? row.groupsMonth?.[group] ?? 0 : '…'}</td>) : null}
            {expanded ? <td className={styles.group}>{row._rep ? row.cases ? `${row.cases}건` : 0 : '…'}</td> : null}
            <td className={styles.visits} title={row.lastVisit ? '마지막 ' + row.lastVisit.slice(0, 16) : undefined}>{row._rep ? row.visits ? <><b>{row.visits}</b>번</> : 0 : '…'}</td>
            <td className={styles.centered}>{row._rep ? row.attend1m ? `${row.attend1m}번` : 0 : '…'}</td>
            <td className={styles.more}>{row._rep ? row.suggestion ? <span className={styles.badge} data-tier={row.suggestion.suggestedTier}>→ {row.suggestion.suggestedTier}</span> : '-' : '…'}</td>
            <td className={styles.more}>{row.position ? <span className={styles.badge}>{row.position}</span> : null}</td>
            <td className={`${styles.more} ${styles.activity}`}>{row.regLeads ?? (row._rep ? row.leads1y ?? 0 : '…')}</td>
            <td className={styles.more}>{row._rep ? scheduleText(row.apply) : '…'}</td>
          </tr>)}
          {!rows.length ? <tr><td colSpan={12 + (expanded ? DETAIL_GROUPS.length + 1 : 0)} className={styles.empty}>조건에 맞는 교사가 없습니다.</td></tr> : null}
        </tbody>
      </table>
    </div>
    <p className={styles.hint}>교사를 누르면 부서·지역·등급·활동·연결 현황·이수교육을 한 창에서 볼 수 있어요.</p>
  </>;
}

export function TeacherPositionTable({rows, onDetail, onRemove}: {rows: Teacher[]; onDetail: (row: Teacher) => void; onRemove?: (row: Teacher) => void}) {
  return <>
    <div className={styles.tableWrap} role="region" aria-label="관리자 직책 표" tabIndex={0}>
      <table className={styles.table}>
        <thead><tr>{['이름', '부서', '지역', '직책', '관리'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {rows.map(row => <tr key={row.memberId}>
            <th scope="row">{row.name}</th>
            <td>{row.dept || '-'}</td>
            <td>{row.region || '-'}</td>
            <td><span className={styles.badge}>{row.position}</span></td>
            <td className={styles.positionActions}>
              <button type="button" className="secondary" aria-label={`${row.name} 보기`} onClick={() => onDetail(row)}>보기</button>
              {onRemove ? <button type="button" className="secondary" aria-label={`${row.name} 직책 해제`} onClick={() => onRemove(row)}>직책 해제</button> : null}
            </td>
          </tr>)}
          {!rows.length ? <tr><td colSpan={5} className={styles.empty}>조건에 맞는 관리자가 없습니다.</td></tr> : null}
        </tbody>
      </table>
    </div>
    <p className={styles.hint}>직책을 해제하면 직책을 통해 받은 관리자 권한이 사라져요. 다른 보직으로 부여된 권한은 해당 보직의 범위를 따라요.</p>
  </>;
}
