import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {stripTypeScriptTypes} from 'node:module';import vm from 'node:vm';
import {createReportTools,ROLE_OPTIONS,activityOptionsForRoles,COOP_ACTIVITY_OPTIONS,ROLE_ACTIVITY_ALL} from '../next-app/lib/activity-report.mjs';
import {activityPeople,activityDeliveryNotice,activitySaveNotice,emptyActivity,activityPayload,applyTarget,editActivity,normalizeActivity,selectActivityItem,selectActivityRole,addLesson,removeLesson,readDrafts,saveActivityDraft,removeActivityDraft,draftForm} from '../next-app/lib/activities.ts';
import {imageSource} from '../next-app/lib/activity-photo.ts';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8'),part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a))),clone=x=>JSON.parse(JSON.stringify(x));
const context={name:'가짜교사',memberId:'9900000000001',dept:'청년회',today:'2026-11-12',targets:[{targetId:'FAKE',targetName:'가짜대상',stage:'복음방',gender:'여',ageGroup:'30대',goalCohort:'2027-01',goalPlan:'가짜 계획',reportProfile:{center:'가짜센터',course:'초등',lessons:[{date:'2026-11-01',title:'첫 수업'},{date:'2026-11-02',title:'둘째 수업'},{date:'2026-11-03',title:'셋째 수업'}]}}],overview:{people:[{name:'가짜대상',feedbackCount:3}]}};
test('저장 성공과 보고방 전달 결과를 분리하고 일부 방 실패를 숨기지 않는다',()=>{
 for(const [success,error]of [['reported','reportError'],['reposted','repostError']]){
  const partial=activityDeliveryNotice({[success]:true,[error]:'가짜 둘째 방: 연결 거절'});
  assert.match(partial,/일부 보고방/);assert.match(partial,/가짜 둘째 방: 연결 거절/);assert.doesNotMatch(partial,/보고방에도 올렸어요/);
  assert.match(activityDeliveryNotice({[success]:false,[error]:'연결 없음'}),/전달은 완료하지 못/);
  assert.equal(activityDeliveryNotice({[success]:true}),' 보고방에도 올렸어요.');
 }
 assert.equal(activityDeliveryNotice({reported:false}),'');
});
test('새 보고, 병합, 개강 목표의 완료 안내가 A와 일치하고 방 일부 실패도 알린다',()=>{
 assert.equal(activitySaveNotice({reportError:'보고방 없음'},false),'기록을 남겼어요 ✍️ (보고방에는 못 올렸어요: 보고방 없음)');
 assert.equal(activitySaveNotice({merged:true,repostError:'보고방 없음'},false),'같은 날·같은 과목 보고가 이미 있어 그 보고를 고쳤어요(횟수는 그대로). 수정했어요. 다만 보고방에는 못 올렸어요: 보고방 없음');
 assert.equal(activitySaveNotice({},false,'2027-01'),'기록을 남기고 1월 개강 인도 목표로 체크했어요.');
 assert.match(activitySaveNotice({merged:true,reposted:true,repostError:'둘째 방 제한'},false),/일부 보고방.*둘째 방 제한/);
});
test('활동 저장 후 대상 반영이 실패하면 원래 피드에 기록을 남기고 목표 저장이나 축하를 건너뛴다',async()=>{
 const stageOrder=['상담2','복음방'],target={targetName:'가짜 대상',stage:'상담2'};
 const failureMessage='기록은 남겼지만 섭외자 정보에는 반영하지 못했어요. 활동 기록은 다시 등록할 필요 없어요. 보고방에도 올렸어요 📤';
 const submit=async(result)=>{
  const calls=[], form={roles:['인도자'],items:['복음방'],activityItem:'복음방',targetName:target.targetName,targetStage:'복음방',goalCohort:'2027-01',todayWork:'',nextWork:'',extraTitle:'',reactionNote:'',rp:{request:''}};
  const ctx={home:{form,targets:[target]},memberId:'9900000000001',name:'가짜 교사',
   stageIndex:stage=>stageOrder.indexOf(stage),callApi:async({action})=>{calls.push(action);return {id:17,...result};},
   rpPayload:()=>({}),rpReportText:()=>'',rpIsEnrolled:()=>false,rpResetForm:()=>calls.push('reset'),
   renderActivityFormSheet:()=>{},closeSheet:()=>calls.push('close'),refreshAfterSubmit:async()=>calls.push('refresh'),
   markNewestActivity:(_item,_name,id)=>calls.push('record '+id),renderHome:()=>calls.push('feed'),
   toast:(message,warning)=>calls.push({message,warning}),alert:message=>calls.push({alert:message}),
   glSaveGoal:async()=>calls.push('save goal'),erGo:()=>calls.push('open goal'),glLabel:()=>'1월 개강',
   openStageUpModal:()=>calls.push('celebrate')};
  await vm.runInNewContext(part('    async function submitActivityForm()', '    // Phase 4: 방금 등록한 기록')+'\nsubmitActivityForm()',ctx);
  return calls;
 };
 assert.deepEqual(await submit({targetSyncPending:true,reported:true}),['submitActivity','reset','close','refresh','record 17','feed',{message:failureMessage,warning:true}]);
 assert.equal(activitySaveNotice({targetSyncPending:true,reported:true},false,'2027-01'),failureMessage);
 const normal=await submit({reported:true});
 assert.deepEqual(normal.filter(x=>typeof x==='string'),['submitActivity','reset','close','refresh','record 17','save goal','open goal','celebrate']);
 const merged=await submit({merged:true,targetSyncPending:true});
 assert.deepEqual(merged.filter(x=>typeof x==='string'),['submitActivity','reset','close','refresh','feed']);
 assert.match(merged.at(-1).message,/횟수는 그대로.*다시 등록할 필요 없어요/);
});
function legacy(){const home={targets:clone(context.targets),tierStatus:{dept:context.dept},monthlyActRes:{overview:context.overview},form:{}},ctx={App:{name:context.name,memberId:context.memberId},name:context.name,memberId:context.memberId,home,todayStr:()=>context.today};vm.createContext(ctx);vm.runInContext(part("const ROLE_OPTIONS = ['인도자'",'    const HEARTS_STAGE_MAP =')+part('    const RP_TIER =','    function rpRefreshPreview()'),ctx);return ctx;}
test('활동 옵션·대표 항목·협력 단독/다중 역할 전환을 기존 규칙과 대조한다',()=>{
 const old=legacy(),tools=createReportTools(context);
 for(const roles of [[],...ROLE_OPTIONS.map(role=>[role]),['인도자','교사','섬김이']]){old.roles=roles;assert.deepEqual(activityOptionsForRoles(roles),clone(vm.runInContext('activityOptionsForRoles(roles)',old)));}
 for(const items of [ROLE_ACTIVITY_ALL,COOP_ACTIVITY_OPTIONS,['상담1','복음방','만남1'],['만남 동행','잎사귀']]){old.items=items;assert.equal(tools.rpPrimary(items),vm.runInContext('rpPrimary(items)',old));}
 const f=emptyActivity(context);selectActivityRole(f,'교사');selectActivityRole(f,'인도자');assert.deepEqual(f.roles,['교사','인도자']);selectActivityItem(f,'복음방');assert.equal(f.targetStage,'복음방');selectActivityRole(f,'협력교사');assert.deepEqual(f.roles,['협력교사']);assert.ok(!f.items.includes('복음방'));selectActivityRole(f,'교사');assert.deepEqual(f.roles,['교사']);
});
test('모든 보고 유형의 본문·전송 칸·자동 체크와 누적 교육 순서가 기존 HTML과 같다',()=>{
 const old=legacy(),tools=createReportTools(context);
 for(const item of [...new Set([...ROLE_ACTIVITY_ALL,...COOP_ACTIVITY_OPTIONS])])for(const edited of [false,true]){
  const f=emptyActivity(context);applyTarget(f,context.targets[0],context);Object.assign(f,{roles:['교사','인도자'],activityItem:item,items:[item,'동아리'],extraTitle:' 오늘 수업 ',todayWork:'첫 줄\n둘째 줄',nextWork:'다음 주제',reaction:'긍정적',reactionNote:'이해함',rpTodayAt:1,rpLessonsEdited:edited});Object.assign(f.rp,{age:'35',phone4:'1234',faith:'무교',recruitType:'지인',request:' 요청 ',time:'오후 3시',nextDate:'2026-11-13',enroll:'11',center:'가짜',cohortNo:'431기',course:'중등',plan:{interview:'2026-12-01'},checks:{affil:'O',record:'X'}});normalizeActivity(f,context);old.f=clone(f);
  assert.equal(tools.rpReportText(f),vm.runInContext('rpReportText(f)',old),item);assert.deepEqual(clone(tools.rpPayload(f)),clone(vm.runInContext('rpPayload(f)',old)),item);
  const payload=activityPayload(f,context);assert.equal(payload.reportText,tools.rpReportText(f));assert.deepEqual(payload.activities,[item,'동아리'].filter((v,i,a)=>a.indexOf(v)===i));assert.equal(payload.target.name,'가짜대상');
 }
});
test('수정 폼은 원래 교육 제목 자리·센터 칸·사진·미입력 필드를 유지한다',async()=>{
 const old=legacy(),a={id:20,submittedAt:'2026-11-02 12:00:00',roles:['교사'],activities:['복음방','만남1'],targetName:'가짜대상',targetStage:'복음방',targetGender:'여',targetAgeGroup:'30대',todayWork:'기존 내용',nextWork:'다음',note:'기존 요청',reaction:'중립',reactionNote:'기존 반응',report:{lesson:'둘째 수업',center:'새센터',eduTotal:'9',time:'오후',photos:['https://example.test/old.jpg'],team:{teacher:'다른 이름'},plan:{mapal:'2026-10-01'}}};
 old.fullActivity=async()=>clone(a);old.window={};old.renderActivityFormSheet=()=>{vm.runInContext('rpSyncSelf(home.form)',old);};
 vm.runInContext(part('    function rpResetForm(f)','    const rpRow =')+part('    window.rpOpenEdit =','    window.rpPostRow ='),old);await old.window.rpOpenEdit(a.id);
 const f=editActivity(a,context);assert.equal(f.rpTodayAt,1);assert.deepEqual(f.photos,a.report.photos);assert.deepEqual(clone(activityPayload(f,context).report),clone(vm.runInContext('rpPayload(home.form)',old)));assert.equal(activityPayload(f,context).reportText,vm.runInContext('rpReportText(home.form)',old));
});
test('누적 제목 추가·제거 후 이번 기록 위치와 전체 교체 계약을 보존한다',()=>{
 const f=emptyActivity(context);applyTarget(f,context.targets[0],context);f.extraTitle='오늘';addLesson(f);assert.equal(f.rpTodayAt,3);f.rp.lessons[3].title='추가';assert.deepEqual(createReportTools(context).rpLessons(f),['첫 수업','둘째 수업','셋째 수업','오늘','추가']);removeLesson(f,1);assert.equal(f.rpTodayAt,2);assert.deepEqual(activityPayload(f,context).report.lessons.map(x=>x.title),['첫 수업','셋째 수업','오늘','추가']);
});
test('빈 누적 제목은 객체 문자열로 보고하지 않고 옛 문자열 제목은 유지한다',()=>{
 const f=emptyActivity(context);f.rp.lessons=['옛 제목',{date:'2026-11-01',title:''},{date:'2026-11-02',title:'  '}];f.extraTitle='오늘';
 assert.deepEqual(createReportTools(context).rpLessons(f),['옛 제목','오늘']);
 addLesson(f);assert.equal(f.rp.lessons.length,2);assert.equal(f.rp.lessons[0],'옛 제목');
 const report=activityPayload(f,context).report;assert.deepEqual(report.lessons.map(x=>x.title),['옛 제목','오늘']);assert.doesNotMatch(JSON.stringify(report),/\[object Object\]/);
});
test('기존 HTML 임시저장을 같은 계정에서 원본 키로 읽고 수정·삭제와 저장 실패를 분리한다',t=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),values=new Map();
 t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;});
 let quota=false;
 globalThis.localStorage={
  get length(){return values.size;},
  key(index){return [...values.keys()][index]??null;},
  getItem:key=>values.get(key)??null,
  setItem(key,value){if(quota)throw Error('quota');values.set(key,value);},
 };
 const id=context.memberId,legacyId='00 '+id.slice(0,5)+'-'+id.slice(5);
 const key='ts_rp_drafts_'+id,legacyKey='ts_rp_drafts_'+legacyId,anotherKey='ts_rp_drafts_9900000099999';
 const form={...emptyActivity(context),targetName:'가상 원본',roles:['교사'],items:['복음방'],activityItem:'복음방',photos:['data:image/jpeg;base64,AA==']};
 const old=legacy();
 old.App={memberId:legacyId};
 old.localStorage=localStorage;
 old.toast=()=>{};
 vm.runInContext(part('    const RP_DRAFT_KEY =','    function rpDraftListHtml'),old);
 old.rpDraftSaveNow(form);
 assert.equal(form.draftId.length>1,true);
 const fromA=values.get(legacyKey),legacyRow=JSON.parse(fromA)[0];
 const sameId={...legacyRow,name:'가상 별개 기록',form:{...legacyRow.form,targetName:'가상 별개 기록'}};
 const others=JSON.stringify([sameId]);
 values.set(key,JSON.stringify([sameId]));
 values.set(anotherKey,others);
 values.set('ts_rp_drafts_owner'+id,others);
 const beforeRead=new Map(values);
 const rows=readDrafts(id);
 assert.deepEqual(rows.map(d=>d.storageKey).sort(),[key,legacyKey].sort());
 assert.deepEqual(values,beforeRead);
 assert.deepEqual(readDrafts(legacyId),rows);
 assert.equal(readDrafts('0000').length,0);
 const opened=draftForm(rows.find(d=>d.storageKey===legacyKey),context);
 assert.equal(opened.targetName,'가상 원본');
 assert.deepEqual(opened.photos,legacyRow.form.photos);
 opened.todayWork='가상 수정 초안';
 const source=readFileSync(new URL('../next-app/components/activities/ActivityEditor.tsx',import.meta.url),'utf8');
 const handlers=source.slice(source.indexOf(' function saveDraft()'),source.indexOf(' async function photos('));
 let confirmed=false;
 const notices=[],errors=[];
 const ui=vm.createContext({f:opened,context,saveActivityDraft,removeActivityDraft,readDrafts,confirm:()=>confirmed,
  setDrafts(){},setNotice:notice=>notices.push(notice),setError:error=>errors.push(error),update:change=>change(opened)});
 vm.runInContext(stripTypeScriptTypes(handlers),ui);
 ui.removeDraft(rows.find(d=>d.storageKey===legacyKey));
 assert.deepEqual(values,beforeRead);
 quota=true;
 ui.saveDraft();
 assert.match(errors.at(-1),/공간/);
 assert.deepEqual(values,beforeRead);
 assert.equal(opened.todayWork,'가상 수정 초안');
 confirmed=true;
 ui.removeDraft(rows.find(d=>d.storageKey===legacyKey));
 assert.match(errors.at(-1),/공간/);
 assert.deepEqual(values,beforeRead);
 quota=false;
 ui.saveDraft();
 assert.match(notices.at(-1),/임시 저장했어요/);
 assert.equal(JSON.parse(values.get(legacyKey))[0].form.todayWork,'가상 수정 초안');
 assert.equal(values.get(key),beforeRead.get(key));
 assert.equal(values.get(anotherKey),others);
 assert.throws(()=>removeActivityDraft(id,{draftId:legacyRow.id,draftStorageKey:anotherKey}),/계정/);
 ui.removeDraft(rows.find(d=>d.storageKey===legacyKey));
 assert.equal(opened.draftId,null);
 assert.deepEqual(JSON.parse(values.get(legacyKey)),[]);
 assert.equal(values.get(key),beforeRead.get(key));
 assert.equal(values.get(anotherKey),others);
});

test('정규화 키에 새 임시저장을 쓰며 다른 원본 키와 한도를 넘는 데이터는 그대로 둔다',t=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;});
 const id=context.memberId,key='ts_rp_drafts_'+id,legacyKey='ts_rp_drafts_00'+id,corruptKey='ts_rp_drafts_000'+id;
 const form={...emptyActivity(context),targetName:'가상 신규'};
 const legacyRows=Array.from({length:30},(_,i)=>({id:'d'+i,at:'2026-11-12T01:00:00Z',name:'가짜',item:'복음방',form}));
 const values=new Map([[legacyKey,JSON.stringify(legacyRows)],[corruptKey,'{broken']]);
 globalThis.localStorage={get length(){return values.size;},key:index=>[...values.keys()][index]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const snapshot=values.get(legacyKey);
 const saved=saveActivityDraft('00-'+id,form);
 assert.equal(saved.draftStorageKey,key);
 assert.equal(readDrafts(id).length,31);
 assert.equal(values.get(legacyKey),snapshot);
 assert.equal(values.get(corruptKey),'{broken');
 const old=JSON.stringify(legacyRows);
 values.set(key,old);
 assert.throws(()=>saveActivityDraft(id,form),/30건/);
 assert.throws(()=>saveActivityDraft(id,{...form,draftId:'x',draftStorageKey:corruptKey}));
 assert.equal(values.get(key),old);
 assert.equal(values.get(legacyKey),snapshot);
 assert.equal(values.get(corruptKey),'{broken');
 assert.equal(readDrafts(id).length,60);
});
test('표시 사진은 명시된 사본만 사용하고 원본 링크·옛 주소는 바꾸지 않는다',()=>{
 const old=legacy();old.URL=URL;vm.runInContext(part('    function imageSource(','    function imageAttrs('),old);
 for(const url of ['https://example.test/original.jpg','https://example.test/00000000-0000-0000-0000-000000000001.iv1-320-960.jpg','https://example.test/00000000-0000-0000-0000-000000000001.iv1-320.jpg?token=1'])for(const side of [320,960,1600]){old.url=url;old.side=side;assert.equal(imageSource(url,side),vm.runInContext('imageSource(url,side)',old));}
});
test('대상자별 건수·최고 단계·동명 연결·순서가 기존 누적 요약 화면과 같다',()=>{
 const old=legacy(),stages=['섭외','친분','만남1','만남2','상담1','상담2','복음방','센터소개','센터수강'];old.home.stages=stages;old.stageIndex=s=>stages.indexOf(s);
 const targets=[{targetName:' 가짜대상 ',stage:'복음방',targetId:'first'},{targetName:'가짜대상',stage:'센터수강',targetId:'second'},{targetName:'다른대상',stage:'알수없음'}];
 const overview={people:[{name:'가짜대상',total:1205,edu:340,feedbackCount:99,stageCandidates:['친분','센터소개','동아리'],last:'2026-11-12'},{name:'다른대상',total:5,edu:2,stageCandidates:['알수없음','동아리']},{name:'대상없음',total:3,edu:0,stageCandidates:['만남1','센터수강']}]};
 old.home.targets=clone(targets);old.home.monthlyActRes={overview:clone(overview)};vm.runInContext(part('    const erKey =','    const erSent ='),old);
 const expected=clone(vm.runInContext('erPeople()',old)).map(({t,...person})=>({...person,target:t}));assert.deepEqual(clone(activityPeople(overview,targets)),expected);assert.deepEqual(activityPeople(undefined,targets),[]);
});
