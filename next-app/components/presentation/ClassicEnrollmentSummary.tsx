import {Fragment} from 'react';
import {createReportTools} from '../../lib/activity-report.mjs';
import type {Target} from '../../lib/activities';

const courseSteps = ['개강', '초등', '중등', '고등', '수료'];
const enrollment = createReportTools({});

export default function ClassicEnrollmentSummary({ target, busy, onEdit }: {
  target?: Target | null;
  busy: boolean;
  onEdit?: () => void;
}) {
  const profile = enrollment.rpFromTarget(target);
  const current = courseSteps.indexOf(profile.course || '개강');
  const description = enrollment.rpEnrollLine(profile, false) || '개강·센터·기수를 아직 안 적었어요';

  return <>
    <div className="er-o-h">센터 수강 <span>{description}</span></div>
    <div className="er-course">{courseSteps.map((step, index) => <Fragment key={step}>
      {index > 0 ? <i aria-hidden="true">›</i> : null}
      <span className={index < current ? 'done' : index === current ? 'now' : ''}>{step}</span>
    </Fragment>)}</div>
    <div className="er-o-note">센터수강 기록을 남길 때 개강 월·수강 센터·기수·수강 과정을 고르면 여기와 단계 게이지가 바뀌어요.</div>
    {onEdit ? <button type="button" className="er-o-main" disabled={busy} onClick={onEdit}>✏️ 최근 기록에서 수강 정보 고치기</button> : null}
  </>;
}
