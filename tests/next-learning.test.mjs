import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as p from '../next-app/lib/learning-content.mjs';
import {groupCourses,searchLearning,receivePlayback,resumeAt,lecturePct,createProgressSaver,snippetText,highlightParts} from '../next-app/lib/learning.ts';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
const part=(a,b)=>{const start=html.indexOf(a);assert.ok(start>=0,a);const end=html.indexOf(b,start);assert.ok(end>start,b);return html.slice(start,end);};
const old=vm.createContext({window:{},esc:p.esc,VT_TABS:p.VT_TABS,vtState:{cache:{}}});
vm.runInContext(part('const TBX_BOOKS =','function tbxInline(')+part('function tsTerms(', 'function tbSearchRender('),old);
vm.runInContext(part('function vdIdFrom(', 'async function vdLoad(')+part('const vdNorm =','function vdDupCheck(')+part('function vtText(', 'function vtRender(')+part('function vtMsgs(', 'async function vtRun(')+part('const VT_ROMAN =','async function vtCopy('),old);
test('교재 줄 연결·검색·미리보기와 중복 영상 규칙이 기존 HTML 함수와 같다',()=>{
 const samples=['제목: 첫걸음\n| 학습 목표 |\n1. 질문\n2. 경청\n\n● 성경\n• 요 3:16 말씀\n1. 시작\n(대답 듣기) 긴 문장입니다.','여기에 충분히 긴 원래 문장의 앞부분이 있고 계속 연결해 설명하는\n다음 줄입니다.\n\n마무리입니다.','<script>alert(1)</script> & "상담"\n상 담 내용을 찾습니다.'];
 for(const text of samples){assert.deepEqual(p.tbxJoin(text),Array.from(old.tbxJoin(text)));for(const q of ['상담','성경 질문','요 3:16','.*','']){const terms=p.tsTerms(q);assert.equal(p.tsMatch(text,terms),old.tsMatch(text,terms));assert.equal(p.tsSnippet(text,terms),old.tsSnippet(text,terms));const s=snippetText(text,terms),render=highlightParts(s,terms).map((x,i)=>i%2?`<mark class="ts-hit">${p.esc(x)}</mark>`:p.esc(x)).join('');assert.equal(render,p.tsSnippet(text,terms));}}
 for(const [a,b]of [['상담 1강','상담 2강'],['교사 교육 입문과 자세','교사교육 입문과 자세'],['가짜 영상','완전히 다른 제목']])assert.equal(p.vdSimilarTitle(a,b),old.vdSimilarTitle(a,b));for(const url of ['FAKEVID0001','https://youtu.be/FAKEVID0001?t=5','https://youtube.com/watch?v=FAKEVID0002','bad'])assert.equal(p.vdIdFrom(url),old.vdIdFrom(url));
});
test('A 검색 결과의 영상 삭제는 확인을 거치고 중복 클릭에도 한 번만 저장한다', async () => {
 const video = {id:'sample', title:'예시', part:'상담'};
 const button = {dataset:{vdDel:video.id}};
 const body = {querySelectorAll: selector => selector === '[data-vd-del]' ? [button] : []};
 const state = {videos:[video], del:''};
 const responses = Promise.withResolvers();
 const calls = [];
 const context = vm.createContext({
   tbState:{q:'예시', courses:[]}, vdState:state, vdDeleting:new Set(),
   document:{getElementById:() => body}, App:{memberId:'fixture'}, tsTerms:p.tsTerms, tsMatch:p.tsMatch,
   vdCardHtml:() => '<button data-vd-del="sample">삭제</button>', vdRender(){}, vdLoad(){}, toast(){},
   callApi:args => { calls.push(args.action); return responses.promise; }
 });
 vm.runInContext(part('function tbSearchRender()', '\n    // ═') + part('function vdWire(body)', '    // 앱 안 재생'), context);
 context.tbSearchRender();
 await button.onclick();
 assert.equal(state.del, video.id);
 assert.deepEqual(calls, []);
 const saving = button.onclick();
 await button.onclick();
 assert.deepEqual(calls, ['deleteVideo']);
 responses.resolve({ok:true});
 await saving;
 assert.equal(state.videos.length, 0);
 assert.equal(button.disabled, false);
});
test('교재 조회 실패와 실제 빈 목록을 구분하고 이전 요청이 새 결과를 덮지 않는다', async () => {
 const previous = [{category:'상담', courseId:'old'}];
 const state = {courses:previous, reqEdu:{completed:true}, tab:'상담'};
 const pending = [];
 const ctx = vm.createContext({
   tbState:state, tbRender(){}, COURSE_TABS:[{key:'상담',category:'상담'}],
   callApi({action}) {
     assert.equal(action,'getCourseList');
     const operation=Promise.withResolvers();
     pending.push(operation);
     return operation.promise;
   }
 });
 vm.runInContext(part('let tbCourseRequest =','// 11/10(사용자)'),ctx);
 const first=ctx.tbLoadAll();
 pending[0].reject(new Error('일시 중단'));
 await first;
 assert.equal(state.courseError,true);
 assert.equal(state.courses,previous);
 const retry=ctx.tbLoadAll(), latest=ctx.tbLoadAll();
 pending[2].resolve({rows:[]});
 await latest;
 pending[1].resolve({rows:previous});
 await retry;
 assert.equal(state.courseError,false);
 assert.equal(state.loading,false);
 assert.equal(state.courses.length,0);
 assert.equal(state.reqEdu.completed,true);
});
test('강좌 묶음·제목 우선 검색·빈 목록과 이어 보기 계산을 보존한다',()=>{
 const base={courseId:'1',courseName:'A',unitName:'첫 단원',order:2,content:'경청 상담',category:'상담',minutes:1};const rows=[base,{...base,courseId:'2',order:1,unitName:'경청 제목'},{...base,courseId:'3',courseName:'__proto__'}];assert.deepEqual(groupCourses(rows).map(g=>g.units.map(u=>u.courseId)),[['2','1'],['3']]);assert.deepEqual(searchLearning(rows,[],'경청').units.slice(0,1).map(u=>u.courseId),['2']);assert.equal(searchLearning(rows,[],'없는 내용').units.length,0);
 assert.equal(resumeAt({completed:false,lastPos:30,duration:100}),30);for(const x of [{completed:true,lastPos:30,duration:100},{completed:false,lastPos:5,duration:100},{completed:false,lastPos:90,duration:100}])assert.equal(resumeAt(x),0);assert.equal(lecturePct({lessons:[{completed:true,pct:90},{completed:false,pct:30}]}),65);assert.equal(lecturePct({lessons:[]}),0);
});
test('녹취·전도 문구·워드 출력은 기존 본문·서식을 보존하고 HTML을 이스케이프한다',()=>{
 const v={id:'X',title:'가짜 <script>제목</script>',videoId:'FAKEVID0001',part:'소양,상담',uploadDate:'2026-11-12'},r={summary:'## 큰 제목\n### 작은 제목\n**굵게** <img src=x onerror=alert(1)>\n- 목록\n> 인용',transcript:'## [00:10] 녹취\n내용',pkg:{lesson:'[교안 — 안내]\n## 교안\n가짜 내용',share:'질문',quiz:'### 1. 가짜 퀴즈',outreach:'## 제목\n**문구** [영상 링크]'}};old.vtState.cache.X=r;
 for(const k of [...p.VT_TABS.map(x=>x[0]),'all']){if(k!=='all')assert.equal(p.vtText(v,r,k),old.vtText(v,r,k));const doc=p.vtLesson(v,r,k);assert.deepEqual(doc,JSON.parse(JSON.stringify(old.vtLesson(v,k))));assert.doesNotMatch(doc.html,/<script>|<img/);}
 assert.deepEqual(p.vtMsgs(r.pkg.outreach),JSON.parse(JSON.stringify(old.vtMsgs(r.pkg.outreach))));
});
test('실제 연속 재생 10초 칸은 합치고 건너뛰기·일시정지·잘못된 시간은 제외한다',()=>{
 const x={buckets:new Set(),lastT:null,state:-1,duration:0,pos:0};receivePlayback(x,{duration:100,playerState:1,currentTime:0});for(let i=1;i<=21;i++)receivePlayback(x,{currentTime:i});assert.deepEqual([...x.buckets],[0,1,2]);receivePlayback(x,{currentTime:80});assert.deepEqual([...x.buckets],[0,1,2]);receivePlayback(x,{playerState:2,currentTime:90});receivePlayback(x,{playerState:1,currentTime:90});receivePlayback(x,{currentTime:91});assert.deepEqual([...x.buckets],[0,1,2,9]);receivePlayback(x,{duration:NaN,currentTime:Infinity});assert.equal(x.duration,100);assert.equal(x.pos,91);
});
test('진도 저장은 직렬·중복 방지이며 실패 후 자동 재시도하지 않고 계정 변경 때 멈춘다',async()=>{
 let body={lectureId:'L',videoKey:'V',buckets:[0],duration:100,lastPos:10},active=true,calls=0,fail=false,errors=0,saved=0;
 const save=createProgressSaver({body:()=>body,active:()=>active,send:async()=>{calls++;await new Promise(r=>setTimeout(r,5));if(fail)throw Error('가짜 실패');return {pct:10,completed:false};},saved:()=>saved++,failed:()=>errors++});
 await Promise.all([save(),save(),save()]);assert.equal(calls,1);body={...body,lastPos:11};fail=true;assert.equal(await save(),false);assert.equal(await save(),false);assert.equal(calls,2);fail=false;assert.equal(await save(true),true);assert.equal(calls,3);assert.equal(errors,1);assert.equal(saved,2);active=false;body={...body,lastPos:12};await save(true);assert.equal(calls,3);
});

test('영상 승인 카드가 원래 비교하던 순서대로 게시 영상과 대기 신청을 세 개까지 보여 준다',()=>{
 const original = vm.createContext({});
 const start = html.indexOf('const vdNorm =');
 const end = html.indexOf('const vdDupHtml', start);
 assert.ok(start >= 0 && end > start);
 vm.runInContext(html.slice(start,end), original);
 const server = readFileSync(new URL('../server/actions/videos.js',import.meta.url),'utf8');
 const rules = server.indexOf('const normTitle =');
 const compareEnd = server.indexOf('/** 화면에서 받은 영상 정보를', rules);
 assert.ok(rules >= 0 && compareEnd > rules);
 const candidate = vm.createContext({});
 vm.runInContext(server.slice(rules,compareEnd), candidate);
 const title = '교사 교육 첫걸음 함께 배우는 과정';
 const make = (id, suffix, status='') => ({video_key:id,youtube_id:'ID'+id,title:title+suffix,status,phone:'시험 연락처'});
 const request = make('W','','신청');
 const catalog = [make('1',' 안내'), make('2',' 안내서'), make('3',' 사전자료'), make('4',' 생각하기'), request, make('5',' 특강','신청'), make('6',' 자료','반려')];
 original.vdState = {
  videos:catalog.filter(v=>!v.status).map(v=>({id:v.video_key,title:v.title,videoId:v.youtube_id})),
  reqs:catalog.filter(v=>v.status==='신청').map(v=>({id:v.video_key,title:v.title,videoId:v.youtube_id,status:v.status})),
 };
 const expected=Array.from(original.vdDupCheck(request.youtube_id,title,request.video_key).similar, v=>v.videoId);
 assert.equal(expected.length,3);
 const compared=candidate.reviewMatches(catalog,request);
 assert.deepEqual(Array.from(compared.similar,v=>v.videoId),expected);
 assert.equal(compared.same,null);
 const duplicate = {...make('D',''),youtube_id:request.youtube_id};
 assert.deepEqual(JSON.parse(JSON.stringify(candidate.reviewMatches([request,duplicate],request))),{same:{title,pending:false},similar:[]});
});
