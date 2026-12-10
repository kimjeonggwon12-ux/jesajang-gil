'use client';

import {useEffect, useRef, useState} from 'react';
import type {Teacher} from '../../lib/directory';
import {useQuery} from '../../lib/use-query';
import {useMember} from '../MemberArea';
import {maskName} from '../../lib/status-extra';

export type PositionChange = {teacher: Teacher; position: string};
type Review = {review: string; before: {position: string}; after: {position: string}};

export default function TeacherPositionReview({change, onClose, onChanged}: {change: PositionChange; onClose: () => void; onChanged: () => void}) {
  const {request, refreshAccess} = useMember();
  const {teacher, position} = change;
  const expected = {name: teacher.name, dept: teacher.dept, region: teacher.region, position: teacher.position};
  const payload = {...expected, memberId: teacher.memberId, position, expected};
  const preview = useQuery<Review>('previewRosterLeader', payload);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const prompted=useRef(false),reported=useRef(false);

  async function save() {
    if (pending.current || !preview.data || error) return;
    pending.current = true;
    try {
      await request('upsertRosterLeader', {...payload, review: preview.data.review, confirmed: true});
      onChanged();
      await refreshAccess().catch(() => {});
      onClose();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      pending.current = false;
    }
  }

  useEffect(()=>{
    const message=preview.error||error;
    if(message&&!reported.current){reported.current=true;window.alert(`${position||teacher.position} ${position?'지정':'해제'} 중 오류가 발생했습니다: `+message);onChanged();onClose();return;}
    if(!preview.data||prompted.current||message)return;
    prompted.current=true;
    if(!window.confirm(`${maskName(teacher.name)} 교사의 직책: ${preview.data.before.position||'없음'} → ${preview.data.after.position||'없음'}\n변경하시겠습니까?`)){onClose();return;}
    void save();
  });
  return null;
}
