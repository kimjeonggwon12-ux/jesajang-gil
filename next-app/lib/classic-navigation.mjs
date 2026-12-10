// 같은 업무를 같은 메뉴 순서에서 연다. 권한 판정은 서버 응답을 그대로 사용한다.
export const FULL_MENU_PATH='/menu?view=all';
export const ORG_ANALYSIS_PATH='/admin/analysis?view=analysis';
export const STATUS_TOOLS_PATH='/status/tools';
export const CLASSIC_NAV=[
 {id:'calendar',label:'일정·광고',href:'/calendar'},
 {id:'activity',label:'나의교실',href:'/activities'},
 {id:'bible',label:'성경',href:'/bible'},
 {id:'connect',label:'연결',href:'/connect'},
 {id:'story',label:'자랑',href:'/community?section=story'},
 {id:'textbook',label:'교재·영상',href:'/library'},
 {id:'admin',label:'관리자',href:'/admin',admin:true},
];
export function classicSection(path,search=''){
 if(path.startsWith('/community')){const section=new URLSearchParams(search).get('section');return ['yard','questions','bugs','contest','all'].includes(section)?'join':section==='evangelism'?'calendar':'story';}
 const params=new URLSearchParams(search);
 if(path.startsWith('/admin')||path==='/members'||path==='/status'||path===STATUS_TOOLS_PATH||path==='/rooms'&&params.get('view')==='opening'||path==='/calendar'&&['manage','ads','report'].includes(params.get('tab')))return 'admin';
 if(path.startsWith('/calendar'))return 'calendar';
 if(path.startsWith('/bible'))return 'bible';
 if(path.startsWith('/connect'))return 'connect';
 if(path.startsWith('/coaching'))return 'ai';
 if(path.startsWith('/library'))return 'textbook';
 return 'activity';
}
export const classicMenuTab=section=>section==='join'?'story':section;
export function classicNav(isAdmin){return CLASSIC_NAV.filter(item=>!item.admin||isAdmin);}
