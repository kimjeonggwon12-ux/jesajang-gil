// 화면 선택에만 사용한다. 업무 권한은 공통 API가 계속 확인한다.
export const PILOT_PAGES=['/','/activities','/members','/status','/calendar','/community','/bible','/connect','/coaching','/coaching/history','/library','/rooms','/attendance','/menu','/admin','/admin/roster','/admin/education','/admin/attendance','/admin/edu-report','/admin/analysis','/admin/required-education'];
export const PILOT_LEGACY=['app.html','home.html','activity-room.html','admin.html','admin-home.html','calendar-admin.html','calendar-room.html','plaza-room.html','connect-room.html','connect-admin.html','district-dashboard.html','district-leader-view.html','edu-dashboard.html','teacher-profile.html','study-room.html','feedback-room.html'];
export const isStatusToolsDirectory=(path,query=new URLSearchParams())=>path==='/members'&&query.get('from')==='status-tools'&&query.get('view')==='directory'&&!!query.get('dept')?.trim();
export const isPilotPage=(path,query=new URLSearchParams())=>!isStatusToolsDirectory(path,query)&&(PILOT_PAGES.includes(path)||PILOT_LEGACY.includes(path.slice(1)));
export function legacyHash(path,query=new URLSearchParams()){
 if(path==='/community'){
  const section=query.get('section');
  if(['yard','questions','bugs','contest'].includes(section))return 'join';
  if(section==='evangelism')return 'calendar';
 }
 if(path==='/calendar'&&['manage','ads','report'].includes(query.get('tab')))return 'admin';
 if(path==='/rooms'){
  if(query.get('view')==='opening')return 'admin';
  const code=(query.get('code')||'').trim().replaceAll('-','');
  if(/^[A-Za-z0-9]{8}$/.test(code))return 'room='+code;
 }
return ({'/activities':'activity','/members':'admin','/status':'admin','/calendar':'calendar','/community':'story','/bible':'bible','/connect':'connect','/coaching':'ai','/coaching/history':'ai','/library':'textbook','/rooms':'activity','/attendance':'activity','/menu':'activity'})[path]||(path.startsWith('/admin')?'admin':'');}
