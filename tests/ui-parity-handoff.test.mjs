import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberEntry,takeEntry,clearEntry} from '../next-app/lib/entry-handoff.ts';
import {classicMenuTab,classicNav,classicSection} from '../next-app/lib/classic-navigation.mjs';
import {resolveLegacyEntry} from '../next-app/lib/legacy-entry.mjs';
import {isStatusToolsDirectory} from '../shared/entry-paths.mjs';
import {emptyActivity,activityPayload} from '../next-app/lib/activities.ts';
test('보고 작성 중 AI로 이동해도 원래 보고 입력과 전달 내용은 따로 한 번씩 복원한다',()=>{
 const context={memberId:'fake-991',name:'가짜 사용자',dept:'장년회',targets:[],today:'2026-11-15'};
 const activity=emptyActivity(context);Object.assign(activity,{targetName:'가짜 대상',todayWork:'오늘 내용',nextWork:'다음 내용'});
 const before=activityPayload(activity,context);
 rememberEntry({hints:context,chat:null,activity:structuredClone(activity),coaching:{stage:'만남1',targetGroup:'장년',situationText:'마스킹된 상담'}},'session-a');
 assert.equal(takeEntry('coaching','session-a').situationText,'마스킹된 상담');
 assert.deepEqual(activityPayload(takeEntry('activity','session-a'),context),before);
 assert.equal(takeEntry('activity','session-a'),null);assert.equal(takeEntry('coaching','session-a'),null);
});
test('다른 로그인 또는 로그아웃 뒤에는 미저장 입력을 복원하지 않는다',()=>{
 const value={hints:{memberId:'fake-991',name:'가짜',dept:'장'},chat:null,coaching:null,activity:{todayWork:'비공개 입력'}};
 rememberEntry(value,'session-a');assert.equal(takeEntry('activity','session-b'),null);assert.equal(takeEntry('activity','session-a'),null);
 rememberEntry(value,'session-a');clearEntry();assert.equal(takeEntry('activity','session-a'),null);
});
test('공개 메뉴 순서와 기존 공유 링크를 Next.js 화면에서 보존한다',()=>{
 assert.deepEqual(classicNav(false).map(item=>item.label),['일정·광고','나의교실','성경','연결','자랑','교재·영상']);
 assert.equal(resolveLegacyEntry('/app.html','','#join').href,'/community?section=yard');
 assert.equal(resolveLegacyEntry('/app.html','','#admin').href,'/admin');
 assert.equal(resolveLegacyEntry('/app.html','','#room=ROOM-TEST').href,'/rooms?code=ROOMTEST');
 assert.equal(isStatusToolsDirectory('/members',new URLSearchParams('from=status-tools&view=directory&dept=청년회')),true);
 assert.equal(isStatusToolsDirectory('/members',new URLSearchParams('from=status-tools&view=directory')),false);
 for(const section of ['yard','questions','bugs','contest','all']){
  const routeSection=classicSection('/community','section='+section);
  assert.equal(routeSection,'join');
  assert.equal(classicMenuTab(routeSection),'story');
 }
 assert.equal(classicSection('/community','section=evangelism'),'calendar');assert.equal(classicSection('/community','section=story'),'story');
});
