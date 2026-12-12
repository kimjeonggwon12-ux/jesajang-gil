export type MemberAccess = {
  isAdmin:boolean; name:string; position:string; dept:string; roster?:{memberId?:string;dept:string;region?:string;tier?:string}|null;
  scopeRevision?:string;
  permissions:{canViewBackupStatus?:boolean;canManagePilot?:boolean;canManageCourses?:boolean;canManageBackup?:boolean;canManageRoster:boolean;canAssignPin?:boolean;canExportTeachers:boolean;canChangeTier:boolean};
};
export type TierStatus = {
  memberId:string;name:string;dept:string;region:string;tier:string;tierChangedAt:string;
  monthlyCount:number;monthlyGoal:number;recentRecords:number;activeGoal:number;ruleStart:string;
  otherPending:boolean;otherAttend:number|null;otherGoal:number;monthStart:string;monthEnd:string;monthDaysLeft:number;
  leadCount:number;leadGoal:number|null;nextTier:string|null;lastActivityDate:string;daysSinceLastActivity:number|null;
  suggestion:{suggestedTier:string;reason:string}|null;
};
