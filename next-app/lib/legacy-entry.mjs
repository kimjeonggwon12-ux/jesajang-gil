// 이전 주소는 이동/입력 보조일 뿐이다. 계정/관리자 자격이나 자동 전송 권한을 전달하지 않는다.
export const LEGACY_ENTRIES={
 'podo-admin.html':'/admin','podo-connect.html':'/connect','podo-home.html':'/activities','podo-splash.html':'/activities',
 'app.html':'/activities','home.html':'/home.html','activity-room.html':'/home.html',
 'admin.html':'/admin-home.html','admin-home.html':'/admin-home.html','calendar-admin.html':'/admin',
 'calendar-room.html':'/calendar-room.html','plaza-room.html':'/plaza-room.html','connect-room.html':'/connect-room.html',
 'connect-admin.html':'/admin','district-dashboard.html':'/admin','district-leader-view.html':'/admin',
 'edu-dashboard.html':'/admin','teacher-profile.html':'/admin','study-room.html':'/library','feedback-room.html':'/feedback-room.html',
};
// 브라우저에서 기존 주소를 유지하는 화면도 일반 B 로그인과 공통 API로만 동작한다.
export const LEGACY_STANDALONE = {
 '/home.html':'activities','/admin-home.html':'admin','/calendar-room.html':'calendar',
 '/plaza-room.html':'plaza','/connect-room.html':'connect','/feedback-room.html':'coaching',
};
// 이 여섯 옛 북마크는 원래 app.html#admin으로 이동한다. 전환 후 추가된 매개변수 링크는 기존 목적지를 유지한다.
const contextualAdminEntries={
 'calendar-admin.html':'/calendar?tab=manage','connect-admin.html':'/connect?tab=admin',
 'district-dashboard.html':'/status','district-leader-view.html':'/status',
 'edu-dashboard.html':'/admin/education','teacher-profile.html':'/members',
};
const tabs={calendar:'/calendar',story:'/community?section=story',activity:'/activities',bible:'/bible',connect:'/connect',ai:'/coaching',textbook:'/library',join:'/community?section=yard',admin:'/admin'};
const text=(value,max)=>typeof value==='string'?value.slice(0,max):'';
const identity=v=>({memberId:/^[0-9 -]{8,40}$/.test(v.memberId||'')?v.memberId:'',name:text(v.name,30),dept:text(v.dept,20)});
export function decodeCarry(hash){const encoded=new URLSearchParams(hash.replace(/^#/, '')).get('carry');if(!encoded||encoded.length>4096||!/^[\w-]+$/.test(encoded))return null;try{const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(encoded.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));return v&&typeof v==='object'?identity(v):null;}catch{return null;}}
export function resolveLegacyEntry(pathname,search='',hash=''){
 const filename=pathname.replace(/^\//,''),root=pathname==='/',p=new URLSearchParams(search),h=new URLSearchParams(hash.replace(/^#/,'')),anchor=hash.replace(/^#/,'').split('&')[0];
 if(!root&&!Object.hasOwn(LEGACY_ENTRIES,filename))return null;
 if(root&&!search&&!hash)return null;
 if(root&&!search&&['main-content','notices'].includes(anchor))return null;
 if(root&&p.get('view')==='notices'&&[...p.keys()].length===1&&['','notices'].includes(anchor))return null;
 let href=root?'/':LEGACY_ENTRIES[filename],error='';
 if ((search||hash)&&Object.hasOwn(contextualAdminEntries,filename)) href=contextualAdminEntries[filename];
 if(Object.hasOwn(tabs,anchor))href=tabs[anchor];
 if(p.get('embed')==='plaza')href='/plaza-room.html';
 const attend=h.get('attend')||p.get('attend')||p.get('meeting'),room=h.get('room')||p.get('room');
 if(h.has('attend')||p.has('attend')||p.has('meeting')){if(/^(MT|RS|CH)[A-Za-z0-9_-]{1,38}$/.test(attend))href='/attend?meeting='+encodeURIComponent(attend);else error='출석 링크의 모임 번호를 확인해 주세요.';}
 else if(h.has('room')||p.has('room')){if(/^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(room))href='/rooms?code='+room.replace('-','').toUpperCase();else error='초대 링크의 코드를 확인해 주세요.';}
 if(filename==='district-dashboard.html'&&p.get('view')==='teachers')href='/members';
 const hints=decodeCarry(hash)||identity({memberId:p.get('memberId'),name:p.get('name'),dept:p.get('dept')});
 let chat=null,coaching=null;
 if(!attend&&!room&&['connect-room.html','feedback-room.html'].includes(filename)&&p.get('chatWith')){
  const id=p.get('chatWith')||'';if(/^(?:[0-9 -]{8,40}|r_[A-Za-z0-9_-]{10,200})$/.test(id)){href='/connect';chat={id,name:text(p.get('chatWithName'),30),text:text(p.get('autoMsg'),10000)};}else error='대화 상대 정보를 확인해 주세요.';
 }
 if(!attend&&!room&&!chat&&filename==='feedback-room.html'){
  const mode=p.get('tab');href=mode==='history'?'/coaching/history?view=records':mode==='askCoach'?'/coaching?tab=requests':mode==='coachMode'?'/coaching?tab=inbox':mode==='coach'?'/coaching?tab=teacher':mode==='studentCoach'?'/coaching':'/feedback-room.html';
  if(p.get('heartsStage')||p.get('targetGroup')||p.get('situation')){
   coaching={stage:text(p.get('heartsStage'),30),targetGroup:text(p.get('targetGroup'),30),situationText:text(p.get('situation'),20000)};
   if(href==='/feedback-room.html')href='/coaching';
  }
 }
 return {href,error,hints,chat,coaching};
}
