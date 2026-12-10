// 이미 배포된 QR·초대 주소의 호환 스크립트. 인증·화면 배정·저장소 변경 없음.
(()=>{
 const APP_BASE_PATH='';
 if(window.__teacherPilotBridge)return;window.__teacherPilotBridge=true;
 function enterPrintedLink(){
  const meeting=/^#attend=((?:MT|RS|CH)[A-Za-z0-9_-]{1,38})$/.exec(location.hash||'');
  if(meeting){location.replace(APP_BASE_PATH+'/attend?meeting='+encodeURIComponent(meeting[1]));return;}
  const room=/^#room=([A-Za-z0-9]{4}-?[A-Za-z0-9]{4})$/.exec(location.hash||'');
  if(room)location.replace(APP_BASE_PATH+'/rooms?code='+room[1].replace('-','').toUpperCase());
 }
 enterPrintedLink();window.addEventListener('hashchange',enterPrintedLink);
})();
