import { redirect } from 'next/navigation';
import FeedbackHistory from '../../../../components/coaching/FeedbackHistory';

export default async function FeedbackHistoryPage({searchParams}:{searchParams:Promise<{view?:string|string[]}>}) {
  if ((await searchParams).view === 'records') return <FeedbackHistory/>;
  redirect('/coaching');
}
