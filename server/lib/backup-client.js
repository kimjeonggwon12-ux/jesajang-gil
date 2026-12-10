// DB 먼저 이전해도 기존 백업 Storage와 식별/초대용 비밀값은 유지한다.
import { createClient } from '@supabase/supabase-js';
import { db } from './db.js';
import {createR2BackupStorage,readBackupR2Config} from './r2-backup-storage.js';

let client;
export function backupStorage() {
  if(process.env.TEACHERSQUARE_BACKUP_R2){
    client??=createR2BackupStorage(readBackupR2Config(process.env.TEACHERSQUARE_BACKUP_R2));
    return client;
  }
  // 이전 설정이 없는 현재 운영은 기존 클라이언트·동작을 그대로 쓴다.
  if (!process.env.DATABASE_API_URL && !process.env.DATABASE_API_KEY && !process.env.DATABASE_API_SOCKET) return db();
  if (!client) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('기존 백업 보관함 접속 설정을 확인하세요.');
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
