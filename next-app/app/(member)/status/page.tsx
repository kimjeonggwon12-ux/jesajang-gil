'use client';

import dynamic from 'next/dynamic';
import {useMember} from '../../../components/MemberArea';
import AdminActivityStatus from '../../../components/status/AdminActivityStatus';

const Activities=dynamic(()=>import('../../../components/activities/Activities'),{loading:()=> <p role="status">활동을 여는 중이에요.</p>});

export default function StatusPage(){
 const {access}=useMember();
 return access.isAdmin?<AdminActivityStatus/>:<Activities readEntryQuery={false}/>;
}
