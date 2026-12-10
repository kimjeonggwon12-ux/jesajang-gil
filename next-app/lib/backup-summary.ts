export type BackupSummary = {
  state:string; checkedAt:string; lastSuccessAt:string|null;
  verification:'completion-record-and-size'; latestAttemptAt:string|null;
};
export {backupTime,backupSummaryView} from '../../shared/backup-card.mjs';
