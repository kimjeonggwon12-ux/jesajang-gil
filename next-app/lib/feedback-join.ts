// 11/19(사용자) 피드백방 함께하기 팝업: 기기마다 하루 한 번. A와 같은 저장 키·날짜(기기 현지 날짜)를 써서 같은 날 두 번 뜨지 않는다.
export const FB_JOIN_KEY='fb_join_pop';
export function localDay(d=new Date()){const p=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
/** 오늘 처음이면 기록하고 true. 저장소를 못 쓰면 보여 주기만 한다. */
export function takeFeedbackJoinTurn(storage:Pick<Storage,'getItem'|'setItem'>|null,today=localDay()){
  try{if(!storage)return true;if(storage.getItem(FB_JOIN_KEY)===today)return false;storage.setItem(FB_JOIN_KEY,today);}catch{}
  return true;
}
