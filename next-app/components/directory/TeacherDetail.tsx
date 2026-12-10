'use client';
import {appPath} from '../../../shared/app-path.mjs';

import {Fragment, useId, type ReactNode} from 'react';
import {useQuery} from '../../lib/use-query';
import {scheduleText, type Teacher} from '../../lib/directory';
import {DETAIL_GROUPS, teacherExtraFields, educationSummary, type RequiredEducation} from '../../lib/directory-detail';
import {ErrorNote, Loading, Modal} from '../Ui';
import {MobileMenuSlot} from '../presentation/ClassicNavigation';
import {TeacherRank} from './TeacherDirectoryTable';
import styles from './TeacherDirectory.module.css';

type Card = {dept: string; region: string; roles: string[]; targets: string[]; fields: string[]; schedType: string; from: string; to: string; days: string[]; times: string[]; intro: string; phone: string; expired: boolean};
const positions = ['회장', '총무', '지역장', '총교관', '섭외 교관', '복음방 교관', '교육부장', '전도부장', '전도과장', '전도팀장', '서기', '교육 과장'];

function DetailFields({entries}: {entries: [string, ReactNode][]}) {
  return <dl className={styles.detailFields}>
    {entries.map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value ?? '-'}</dd></Fragment>)}
  </dl>;
}

function cardSchedule(card: Card) {
  if (card.schedType === '언제나') return '언제나 가능';
  if (card.schedType === '상의') return '상의 후 결정';
  return [card.from && card.to ? `${card.from} ~ ${card.to}` : '', card.days?.join(''), card.times?.join('·')].filter(Boolean).join(' · ');
}

function CardFields({card}: {card: Card}) {
  const chips = (labels: string[]) => <span className={styles.chips}>{labels.map(label => <span className={styles.cardBadge} key={label}>{label}</span>)}</span>;
  const entries: [string, ReactNode][] = [
    ['명함 소속', [card.dept, card.region].filter(Boolean).join(' · ') || '-'],
    ['가능 역할·항목', card.roles?.length ? chips(card.roles) : '-'],
  ];
  if (card.targets?.length) entries.push(['가능 대상', chips(card.targets)]);
  if (card.fields?.length) entries.push(['전문 분야 · 전도 기능', chips(card.fields)]);
  entries.push(['활동 가능 일정', <>{cardSchedule(card) || '-'}{card.expired ? ' (기간 지남)' : ''}</>]);
  if (card.intro) entries.push(['소개', card.intro]);
  if (card.phone) {
    const telephone = card.phone.replace(/\D/g, '');
    const international = '82' + telephone.replace(/^0/, '');
    entries.push(['연락처', <>{card.phone}{telephone.length >= 9 ? <> <span className={styles.contactLinks}>
      <a href={appPath(`tel:${telephone}`)}>📞 전화</a><a href={appPath(`sms:${telephone}`)}>💬 문자</a>
      <a className={styles.telegramLink} href={appPath(`https://t.me/+${international}`)} target="_blank" rel="noopener noreferrer">✈️ 텔레그램</a>
    </span></> : null}</>]);
  }
  return <DetailFields entries={entries}/>;
}

export default function TeacherDetail({teacher, onClose, onPosition, onEncourage}: {teacher: Teacher; onClose: () => void; onPosition?: (teacher: Teacher, next: string) => void;onEncourage:()=>void}) {
  const headingId = useId();
  const card = useQuery<{card: Card | null}>('getConnectCard', {memberId: teacher.memberId});
  const edu = useQuery<RequiredEducation>('getRequiredEducation', {memberId: teacher.memberId});
  const education = edu.data ? educationSummary(edu.data) : null;
  const fields = teacherExtraFields(teacher);
  const {['앱 접속']: visits, ['신청 소속·성별']: application, ...monthFields} = fields;
  const activities = Object.entries(teacher.actTypes || {}).sort((a, b) => b[1] - a[1]);
  const activitySummary = activities.slice(0, 20).map(([key, count]) => `${key} ${count}`).join(' · ') +
    (activities.length > 20 ? ` 외 ${activities.length - 20}종` : '');

  return <Modal title={`${teacher.name} 교사`} sheetTitleId={headingId} variant="sheet" onClose={onClose}>
    <article className={styles.detail}>
      <header className={styles.detailHeader}>
        <div><h2 id={headingId}>{teacher.name}<small> 교사</small></h2><p>{[teacher.dept || '-', teacher.region || '-', teacher.affiliation].filter(Boolean).join(' · ')}</p></div>
        <button type="button" aria-label="닫기" onClick={onClose}>✕</button>
      </header>
      <div className={styles.chips}>
        <span className={styles.badge} data-tier={teacher.tier}>{teacher.tier || '-'}</span>
        {teacher._rep ? <span className={styles.cardBadge} data-leaf={!!teacher.card}>{teacher.card ? '명함 등록' : '명함 미등록'}</span> : null}
        {teacher.position ? <span className={styles.badge}>{teacher.position}</span> : null}
        {teacher.actTotal > 0 ? <span className={styles.cardBadge} data-leaf="true">활동 기록 {teacher.actTotal}건</span> : null}
        {teacher.cases > 0 ? <span className={styles.cardBadge}>사례 {teacher.cases}건</span> : null}
        <TeacherRank teacher={teacher}/>
        {teacher.attend1m > 0 ? <span className={styles.badge}>{teacher.tier === '휴교사' ? '잠재 활동 · ' : ''}최근 한 달 출석 {teacher.attend1m}번</span> : null}
        {teacher.suggestion ? <span className={styles.badge} data-tier={teacher.suggestion.suggestedTier}>등급 제안 → {teacher.suggestion.suggestedTier}</span> : null}
      </div>

      <h3>센터 인도 실적</h3>
      <dl className={styles.detailStats}>
        <div><dt>센터 등록</dt><dd>{teacher.regLeads ?? '-'}</dd></div>
        <div><dt>센터 미등록</dt><dd>{teacher.unregLeads ?? '-'}</dd></div>
        <div><dt>이번 달 활동</dt><dd>{teacher._rep ? teacher.monthlyCount || 0 : '…'}</dd></div>
      </dl>
      {Object.keys(monthFields).length ? <DetailFields entries={Object.entries(monthFields)}/> : null}

      <h3>앱 활동 기록</h3>
      <DetailFields entries={[
        ['누적 기록', teacher._rep ? `${teacher.actTotal || 0}건` : '불러오는 중…'],
        ['마지막 활동일', teacher.lastActivityDate || '-'],
        ['앱 접속', visits],
        ...(activitySummary ? [['기록한 활동', activitySummary] as [string, ReactNode]] : []),
        ['승급·강등 조건', teacher.conditionText || '-'],
        ...(teacher.suggestion ? [['제안 사유', teacher.suggestion.reason || '-'] as [string, ReactNode]] : []),
      ]}/>
      <h3>활동 항목별 <span>· 이번 달 / 누적</span></h3>
      <DetailFields entries={DETAIL_GROUPS.map(([group, description]) => [group, <span title={description}><b>{teacher.groupsMonth?.[group] || 0}</b> / {teacher.groups?.[group] || 0}건</span>])}/>
      {teacher._rep?<p className={styles.tierRule}>11/5부터 한 달(1일~말일) 활동 기록 4건 이상이면 활동교사, 4건 미만이면 다음 달 휴교사예요(휴교사는 그 달 4건이면 바로 활동교사, 엑셀 구분 '기타'였던 분은 출석 2번이면 활동교사). 정교사·우수교사는 1년 심사.</p>:null}

      <h3>연결 현황</h3>
      <ErrorNote message={card.error} retry={card.reload}/>
      {card.loading ? <Loading/> : card.data?.card ? <CardFields card={card.data.card}/> : !card.error ? <p className={styles.empty}>아직 명함을 등록하지 않았어요. (연결 탭에서 등록하면 여기에 보입니다)</p> : null}
      <DetailFields entries={application ? [['활동 신청', scheduleText(teacher.apply)], ['신청 소속·성별', application]] : [['활동 신청', scheduleText(teacher.apply)]]}/>

      <h3>이수교육</h3>
      <ErrorNote message={edu.error} retry={edu.reload}/>
      {edu.loading ? <Loading/> : education ? <>
        <p className={styles.educationTotal}>{education.completed} / {education.total} 과목 이수</p>
        <dl className={styles.educationList}>{education.categories.map(category => {
          const value = edu.data?.[category];
          const date = typeof value === 'string' ? value : value && typeof value === 'object' && 'date' in value ? String(value.date || '이수') : value ? '이수' : '';
          return <div key={category} data-completed={!!date}><dt>{category}</dt><dd>{date || '미이수'}</dd></div>;
        })}</dl>
      </> : null}

      {teacher.note ? <><h3>비고</h3><DetailFields entries={[[ '메모', teacher.note ]]}/></> : null}
      <h3>직책 지정</h3>
      <p className={styles.positionNow}>현재 · <b>{teacher.position || '일반 교사'}</b></p>
      {onPosition ? <>
        <div className={styles.positions} role="group" aria-label="직책 지정">
          {positions.map(position => <button type="button" key={position} aria-pressed={teacher.position === position} onClick={() => onPosition(teacher, teacher.position === position ? '' : position)}>{position}</button>)}
        </div>
      </> : null}
      <p className={styles.positionHint}>{teacher.dept || '-'} · {teacher.region || '-'} 담당으로 등록됩니다. 지정된 직책을 다시 누르면 해제돼요.<br/><b>직책이 지정된 사람만 관리자 화면에 들어갈 수 있어요.</b> (교역자와 센터 사명자는 직책과 상관없이 들어갈 수 있어요)</p>
      {teacher.memberId && !teacher.memberId.startsWith('r_') ? <p className={styles.memberId}>고유번호 {teacher.memberId}</p> : null}
      <button type="button" className="kko-btn-outline" style={{marginTop:12}} onClick={onEncourage}>💌 격려 메시지 보내기</button>
    </article>
    <MobileMenuSlot className="teacher-detail-menu"/>
  </Modal>;
}
