'use client';

import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import ExcusedAdmin from '../../../../components/report-admin/ExcusedAdmin';
import EduRosterAdmin from '../../../../components/report-admin/EduRosterAdmin';
import ReportRoomsAdmin from '../../../../components/report-admin/ReportRoomsAdmin';
import DeliveryReview from '../../../../components/report-admin/DeliveryReview';
import {useMember} from '../../../../components/MemberArea';

const tabs=[['roster','교육 재적·집계'],['rooms','Telegram 보고방'],['excused','공무 사전보고'],['delivery','전달 확인 필요']];

export default function Page(){
 const {access}=useMember(),params=useSearchParams();
 const requested=params.get('tab');
 const available=tabs.filter(([key])=>key!=='delivery'||access.permissions.canManageBackup);
 const tab=available.find(([key])=>key===requested)?.[0]||'roster';

 if(tab==='rooms'){
  const departmentsOnly=params.get('view')==='helper';
  return <ReportRoomsAdmin key={departmentsOnly?'helper':'settings'} departmentsOnly={departmentsOnly}/>;
 }
 return <>
  <nav className="att-actions" aria-label="교육 보고·공무 관리">
   {available.map(([key,label])=><Link prefetch={false} className={tab===key?'primary':'secondary'} key={key}
    href={key==='roster'?'/admin/reports':'/admin/reports?tab='+key} aria-current={tab===key?'page':undefined}>{label}</Link>)}
  </nav>
  {tab==='excused'?<ExcusedAdmin/>:tab==='delivery'?<DeliveryReview/>:<EduRosterAdmin/>}
 </>;
}
