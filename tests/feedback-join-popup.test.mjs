import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FB_JOIN_KEY,localDay,takeFeedbackJoinTurn} from '../next-app/lib/feedback-join.ts';

const store=(initial={})=>{const m=new Map(Object.entries(initial));return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),m};};

test('피드백방 팝업은 기기마다 하루 한 번, A와 같은 키를 쓴다', ()=>{
  assert.equal(FB_JOIN_KEY,'fb_join_pop');
  const s=store();
  assert.equal(takeFeedbackJoinTurn(s,'2026-12-10'),true);
  assert.equal(s.m.get('fb_join_pop'),'2026-12-10');
  assert.equal(takeFeedbackJoinTurn(s,'2026-12-10'),false);
  assert.equal(takeFeedbackJoinTurn(s,'2026-12-11'),true);
  // A에서 오늘 이미 본 기기는 다시 안 뜬다.
  assert.equal(takeFeedbackJoinTurn(store({fb_join_pop:'2026-12-10'}),'2026-12-10'),false);
});

test('저장소가 없거나 막혀도 팝업만 보이고 오류가 나지 않는다', ()=>{
  assert.equal(takeFeedbackJoinTurn(null,'2026-12-10'),true);
  assert.equal(takeFeedbackJoinTurn({getItem(){throw Error('blocked');},setItem(){}},'2026-12-10'),true);
});

test('기기 현지 날짜 형식', ()=>{
  assert.equal(localDay(new Date(2026,0,5,23,59)),'2026-01-05');
});

test('로그인 화면 공통 영역에만 붙고 단독(출석 등) 화면에선 빠진다', ()=>{
  const area=readFileSync(new URL('../next-app/components/MemberArea.tsx',import.meta.url),'utf8');
  assert.match(area,/\{!standalone&&!verifying\?<FeedbackJoinPopup\/>:null\}/);
  const popup=readFileSync(new URL('../next-app/components/home/FeedbackJoinPopup.tsx',import.meta.url),'utf8');
  assert.match(popup,/router\.push\('\/activities'\)/);
  assert.match(popup,/dialog\[open\]/);
});
