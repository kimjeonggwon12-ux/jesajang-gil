'use client';
import {useEffect,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {useMember} from '../MemberArea';
import {mountBackupCard} from '../../../shared/backup-card.mjs';
import type {BackupSummary} from '../../lib/backup-summary';

export function OwnerBackupStatus({query}:{query:(action:'getBackupSummary',body:Record<string,unknown>)=>Promise<BackupSummary>}){
  const host=useRef<HTMLDivElement>(null);
  const router=useRouter();
  useEffect(()=>{
    if(!host.current)return;
    return mountBackupCard(host.current,()=>query('getBackupSummary',{}),
      ()=>router.push('/admin/roster?tab=data#backup-tools'));
  },[query,router]);
  return <div ref={host}/>;
}

export default function BackupStatus(){
  const {access,query}=useMember();
  return access.permissions.canViewBackupStatus===true?<OwnerBackupStatus query={query}/>:null;
}
