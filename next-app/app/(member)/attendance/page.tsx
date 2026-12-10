import { redirect } from 'next/navigation';
import MyAttendance from '../../../components/attendance/MyAttendance';

export default async function AttendancePage({searchParams}:{searchParams:Promise<{view?:string|string[]}>}) {
  if ((await searchParams).view === 'records') return <MyAttendance/>;
  redirect('/activities');
}
