import {dateObject,repeats,shiftDate,type CalendarEvent} from './calendar.ts';
export type NoticePage='board'|'story'|'etc'|'library'|'find'|'helps'|'coach';
export type NoticeIndex={at:string;marks:{course:number;card:number;help:number;video:string[];room:number};connect:{unread:number;pendingCoop:number;total:number};encouragements:number;posts:{category:string;createdAt:string;isMine:boolean}[];ads:{updatedAt:string}[];official:string[];replies:string[]};
export type Seen={board:string;story:string;etc:string;events:string[];course:number;video:string[];card:number;help:number;replies:string[]};
export const noticeKey=(id:string)=>'ts_notice_seen_v1:'+id;
// 구 HTML과 같은 기기·계정에서 읽은 교관 답변 번호를 공유한다.
export const coachSeenKey=(memberId:string)=>'kko_seen_coach_replies_'+memberId;
export function mergeSeenReplies(current:string[],stored:string|null):string[]{
 try {
  const saved:unknown=JSON.parse(stored||'[]');
  if(!Array.isArray(saved))return current;
  const combined=new Set(current);
  for(const id of saved)if(typeof id==='string'&&id)combined.add(id);
  return combined.size===current.length?current:[...combined];
 } catch {return current;}
}
export const pageOfPost=(category:string)=>['사례','성공사례','실패사례','만남자랑'].includes(category)?'story':category==='전도부'?'board':'etc';
export function initialSeen(index:NoticeIndex):Seen{return{board:index.at,story:index.at,etc:index.at,events:index.official.slice(-800),course:index.marks.course,video:index.marks.video.slice(-1000),card:index.marks.card,help:index.marks.help,replies:[]};}
export function parseSeen(value:string|null):Seen|null{try{const s=JSON.parse(value||'null');return s&&['board','story','etc'].every(k=>typeof s[k]==='string')&&['events','video','replies'].every(k=>Array.isArray(s[k])&&s[k].every((v:unknown)=>typeof v==='string'))&&['course','card','help'].every(k=>Number.isFinite(s[k]))?s:null;}catch{return null;}}
export function acceptNoticeIndex(i:NoticeIndex,s:Seen):Seen{return s.events.length?s:{...s,events:i.official.slice(-800)};}
export function noticeCounts(i:NoticeIndex,s:Seen){const post=(page:'board'|'story'|'etc')=>i.posts.filter(p=>!p.isMine&&pageOfPost(p.category)===page&&p.createdAt>s[page]&&(page!=='story'||p.createdAt.slice(0,10)===i.at.slice(0,10))).length;return{board:post('board')+(s.events.length?i.official.filter(id=>!s.events.includes(id)).length:0),story:post('story'),etc:post('etc'),library:i.marks.course>s.course||i.marks.video.some(k=>!s.video.includes(k)),find:i.marks.card>s.card,helps:i.marks.help>s.help,coach:i.replies.filter(id=>!s.replies.includes(id)).length};}
export function openNotice(i:NoticeIndex,s:Seen,page:NoticePage):Seen{if(page==='library')return{...s,course:i.marks.course,video:i.marks.video.slice(-1000)};if(page==='find')return{...s,card:i.marks.card};if(page==='helps')return{...s,help:i.marks.help};if(page==='coach')return{...s,replies:[...new Set([...s.replies,...i.replies])]};return{...s,[page]:i.at,...(page==='board'?{events:[...new Set([...s.events,...i.official])].slice(-800)}:{})};}
// 오늘 첫 일정/오늘이 없을 때 토요일까지 첫 일정. 반복 일정의 옛 주간 선택 규칙도 보존한다.
export function homeEvent(rows:CalendarEvent[],today:string,dept:string,memberId:string){const same=(a:string,b:string)=>a===b||(/^[0-9 -]+$/.test(a)&&/^[0-9 -]+$/.test(b)&&a.replace(/\D/g,'').replace(/^0+/,'')===b.replace(/\D/g,'').replace(/^0+/,''));const mine=rows.filter(e=>e.category!=='부서'||e.dept.trim().charAt(0)===dept.trim().charAt(0)||same(e.createdBy,memberId));const current=mine.find(e=>repeats(e)?e.startDate<=today&&today<=e.repeatUntil&&e.repeatDays.includes(dateObject(today).getDay()):e.startDate<=today&&e.endDate>=today);if(current)return{event:current,today:true};const sat=shiftDate(today,6-dateObject(today).getDay()),upcoming=mine.filter(e=>repeats(e)?Array.from({length:7},(_,n)=>shiftDate(today,n)).some(d=>d<=sat&&e.repeatDays.includes(dateObject(d).getDay())):e.startDate<=sat&&e.endDate>=today).sort((a,b)=>a.startDate>b.startDate?1:-1);return{event:upcoming[0]||null,today:false};}
