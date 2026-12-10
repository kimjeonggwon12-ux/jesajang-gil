import BackupStatus from '../backup/BackupStatus';
import StatusDashboard from './StatusDashboard';

export default function AdminActivityStatus(){
 return <StatusDashboard embedded afterParticipation={<BackupStatus/>}/>;
}
