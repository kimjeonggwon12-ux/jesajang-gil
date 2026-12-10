'use client';

import { redirect, useSearchParams } from 'next/navigation';
import TeacherDirectory from '../../../components/directory/TeacherDirectory';
import { useMember } from '../../../components/MemberArea';

export default function MembersPage() {
  const params = useSearchParams();
  const { access } = useMember();
  const directoryRequested = params.get('view') === 'directory' ||
    ['dept', 'region', 'query'].some(key => params.get(key)?.trim());

  if (!directoryRequested) redirect(access.isAdmin ? '/admin/required-education' : '/activities');
  return <TeacherDirectory />;
}
