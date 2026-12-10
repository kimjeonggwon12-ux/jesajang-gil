'use client';
import {useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {useSearchParams} from 'next/navigation';
import BackupStatus from '../../../components/backup/BackupStatus';
import {useMember} from '../../../components/MemberArea';
import OpeningRooms from '../../../components/rooms/OpeningRooms';
import {Loading} from '../../../components/Ui';
import AdminActivityStatus from '../../../components/status/AdminActivityStatus';
import {useQuery} from '../../../lib/use-query';
import type {OpeningFilter,OpeningRoom} from '../../../lib/rooms';

const OpeningRoomDialog=dynamic(()=>import('../../../components/rooms/RoomArea').then(module=>module.OpeningRoomDialog),{loading:()=> <Loading/>});

function OpeningAdmin(){
 const result=useQuery<{rows:OpeningRoom[]}>('listOpeningRooms');
 const [previousList,setPreviousList]=useState<Pick<typeof result,'data'|'error'>|null>(null);
 const [filter,setFilter]=useState<OpeningFilter>({dept:'전체',regions:[],stages:[],query:'',only:false});
 const [targetId,setTargetId]=useState('');

 function reloadList(){
  if(result.loading)return;
  setPreviousList({data:result.data,error:result.error});
  result.reload();
 }

 function closeRoom(){
  setTargetId('');
  reloadList();
 }

 // 같은 목록을 다시 읽는 동안 목록 높이와 스크롤을 유지한다.
 // 새 응답에서 오류가 확인되면 이전 카드를 숨기고 오류 화면을 표시한다.
 const listResult=result.loading&&previousList
  ? {...previousList,loading:false,reload:reloadList}
  : {...result,reload:reloadList};
 return <>
  <div inert={!!targetId}>
  <BackupStatus/>
  <OpeningRooms result={listResult} filter={filter} onFilter={changes=>setFilter(previous=>({...previous,...changes}))}
    navigate={setTargetId} adminHome/>
  </div>
  {targetId?<OpeningRoomDialog key={targetId} targetId={targetId} onClose={closeRoom}/>:null}
 </>;
}
export default function AdminHome(){
 const {access}=useMember();
 const params=useSearchParams();
 if(!access.isAdmin)return <section className="panel"><h1>업무 관리</h1><p>관리자 권한이 필요한 화면이에요.</p><Link href="/activities">내 활동으로 이동</Link></section>;
 if(params.get('view')==='activity')return <AdminActivityStatus/>;
 return <OpeningAdmin/>;
}
