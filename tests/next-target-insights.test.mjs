import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {TARGET_FLOW,TARGET_FLOW_SHORT,targetFlowIndex,toggleInfoCategory,infoCategories,activityFeedbackPayload,checkedFeedbackText} from '../next-app/lib/target-insights.ts';
import {goalMonths,localDate} from '../next-app/lib/activities.ts';
import {maskName} from '../next-app/lib/status-extra.ts';
import {localAiFixture} from '../tools/local-ai-fixture.mjs';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
test('센터 과정·단계 게이지의 13칸과 미입력 처리는 기존 HTML 계산과 같다',()=>{
  const start=html.indexOf('    const ER_COURSE_FLOW ='),end=html.indexOf('    function erFlowHtml',start);
  const old={RP_COURSES:['초등','중등','고등','수료']};vm.createContext(old);vm.runInContext(html.slice(start,end),old);
  assert.deepEqual(TARGET_FLOW,JSON.parse(vm.runInContext('JSON.stringify(ER_FULL_FLOW)',old)));
  assert.deepEqual(TARGET_FLOW_SHORT,JSON.parse(vm.runInContext('JSON.stringify(ER_FLOW_SHORT)',old)));
  for(const stage of [...TARGET_FLOW,'센터소개','센터수강','알수없음',''])for(const course of ['','개강','초등','중등','고등','수료','이전과정']){old.stage=stage;old.prof={course};assert.equal(targetFlowIndex(stage,course),vm.runInContext('erFlowIndex(stage,prof)',old));}
});
test('복수 분류는 마지막 선택을 유지하고 옛 단일 분류와 같은 필터·개수를 만든다',()=>{
  const old={window:{},erInfo:{T:{sel:['기타']}},renderHome:()=>{},document:{getElementById:()=>null}};vm.createContext(old);
  const start=html.indexOf('    window.erInfoCat ='),end=html.indexOf('    window.erInfoFilter',start);vm.runInContext(html.slice(start,end),old);
  let selected=['기타'];for(const cat of ['기타','가족','관심사·취미','기타','가족','관심사·취미']){old.window.erInfoCat('T',cat);selected=toggleInfoCategory(selected,cat);assert.deepEqual(selected,JSON.parse(JSON.stringify(old.erInfo.T.sel)));}
  const items=[{cat:'가족',cats:[]},{cat:'가족, 기타',cats:['가족','기타']},{cat:'',cats:[]}];assert.equal(items.filter(row=>infoCategories(row).includes('가족')).length,2);assert.deepEqual(infoCategories(items[2]),['기타']);
});
test('활동 피드백은 기존 첫 동명 대상자·가림 이름·본문 요청 계약을 보존한다',async()=>{
  const row={id:40,targetName:' 가짜대상 ',targetStage:'복음방',todayWork:'가짜 활동',nextWork:'가짜 계획'},targets=[{targetId:'FIRST',targetName:'가짜대상'},{targetId:'SECOND',targetName:' 가짜대상 '}];
  const old={home:{monthlyActRes:{rows:[row]},targets,aiFeedback:{}},activityFullRows:new Map(),activityRowKey:a=>'activity-'+a.id,fullActivity:async()=>row,renderHome:()=>{},refreshActivityOverview:async()=>{},memberId:'9900000000001',maskName,todayStr:()=>'',callApi:async body=>{old.sent=body;return {text:'가짜 피드백'};}};vm.createContext(old);
  const start=html.indexOf('    async function runActivityAiFeedback('),end=html.indexOf('    //',html.indexOf('      home.aiFeedback[key] = { loading: false, text: \'오류가 발생했습니다:',start));vm.runInContext(html.slice(start,end),old);await old.runActivityAiFeedback('activity-40');
  const {action,memberId,...expected}=old.sent;assert.equal(action,'getActivityFeedback');assert.deepEqual(activityFeedbackPayload(row,targets,maskName(row.targetName)),JSON.parse(JSON.stringify(expected)));
  assert.equal(activityFeedbackPayload({...row,targetName:'없는 사람'},targets,'없*람').targetId,'');
  assert.equal(checkedFeedbackText('기존 결과'),'기존 결과');assert.throws(()=>checkedFeedbackText('⚠️ 실패'),/실패/);assert.throws(()=>checkedFeedbackText(''),/내용/);
});
test('가짜 AI는 명시한 로컬 옵션·정확한 주소에서만 응답하고 실패를 재현한다',async()=>{
  const saved=process.env.LOCAL_AI_FIXTURES,url='https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent';
  try{delete process.env.LOCAL_AI_FIXTURES;assert.equal(await localAiFixture(url,{}),null);process.env.LOCAL_AI_FIXTURES='1';assert.equal(await localAiFixture('https://example.test/',{}),null);
    const body=text=>({body:JSON.stringify({contents:[{parts:[{text}]}]})});
    assert.equal((await localAiFixture(url,body('__LOCAL_AI_ERROR__'))).status,400);
    assert.match((await(await localAiFixture(url,body('가짜 요청'))).json()).candidates[0].content.parts[0].text,/로컬 검증용 가짜/);
  }finally{if(saved===undefined)delete process.env.LOCAL_AI_FIXTURES;else process.env.LOCAL_AI_FIXTURES=saved;}
});
function loadForm(t,path,imports,exportName='default'){
  const nextRequire=createRequire(new URL('../next-app/package.json',import.meta.url));
  let compiler;
  try{compiler=nextRequire('next/dist/compiled/babel/core');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;t.skip('Next.js 의존성 설치 후 실행');return;}
  const source=readFileSync(new URL('../next-app/components/'+path,import.meta.url),'utf8');
  const {code}=compiler.transformSync(source,{
    filename:path,babelrc:false,configFile:false,
    presets:[nextRequire('next/dist/compiled/babel/preset-typescript').default,[nextRequire('next/dist/compiled/babel/preset-react').default,{runtime:'automatic'}]],
    plugins:[nextRequire('next/dist/compiled/babel/plugin-transform-modules-commonjs').default],
  });
  const state=[],refs=[];
  let stateIndex=0,refIndex=0;
  const react={
    Fragment:nextRequire('react').Fragment,
    useState(initial){const index=stateIndex++;if(!(index in state))state[index]=initial;return [state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}];},
    useRef(initial){const index=refIndex++;return refs[index]??={current:initial};},
    useEffect(){},useCallback:callback=>callback,useId:()=>':qa:',
  };
  const modules={...imports,react,'react/jsx-runtime':nextRequire('react/jsx-runtime')};
  const exports={};
  vm.runInNewContext(code,{exports,Error,require:name=>{assert.ok(name in modules,name);return modules[name];}});
  return props=>{stateIndex=0;refIndex=0;return nodes(exports[exportName](props));};
}
function nodes(value){
  if(Array.isArray(value))return value.flatMap(nodes);
  return value?.props?[value,...nodes(value.props.children)]:[];
}
const noop=()=>{};

test('A 방의 개강 탭은 담당자의 변경·삭제한 목표를 바로 표시하고 초대받은 분은 원래 방 표시를 유지한다',()=>{
  const start=html.indexOf('    function trRender(scrollEnd) {');
  const end=html.indexOf('      let body;',start);
  assert.ok(start>=0&&end>start);
  const layer={querySelector:()=>null};
  const trSt={room:{goalMonth:7},rec:{goalMonth:8},tab:'plan',members:[]};
  let owner=null;
  const context={document:{getElementById:id=>id==='trLayer'?layer:null},trSt,trWide:()=>false,trOwnerP:()=>owner,trMemberP:()=>null,trPlanWord:()=> '수업 계획'};
  vm.createContext(context);
  vm.runInContext(html.slice(start,end)+'return tabs;}',context);
  const label=()=>context.trRender().find(([key])=>key==='plan')[1].split('<')[0];
  owner={t:{goalCohort:'2027-01'}};
  assert.equal(label(),'1월 개강');
  owner.t.goalCohort='';
  assert.equal(label(),'개강');
  owner=null;
  assert.equal(label(),'7월 개강');
  assert.equal(context.trRender().some(([key])=>key==='case'),false);
  trSt.room.goalMonth=0;
  assert.equal(label(),'8월 개강');
});

test('개강 계획 카드에는 재설계 실패와 기존 계획이 함께 나오고 재시도 후 새 계획으로 바뀐다',async t=>{
  const feedback=()=>null,calls=[];
  const exits=[],errors=['격리 검증 계획 실패'];
  const form=loadForm(t,'activities/TargetInsights.tsx',{
    'next/link':noop,
    '../../lib/coach-conversation':{planCoachDraft:noop},
    '../MemberArea':{useMember:()=>({request:async(action,payload)=>{
      calls.push([action,payload.targetId]);
      assert.equal(action,'planCohortLead');
      if(errors.length)throw Error(errors.shift());
      return {text:'새로 저장한 계획',goalPlanAt:'2026-12-10 10:20',basis:'시험 재시도'};
    }})},
    '../Ui':{AppToast:noop,ErrorNote:noop,Loading:noop},
    '../../lib/use-query':{useQuery:()=>({data:{plans:Array.from({length:25},(_,i)=>({at:'2026-12-10 10:20',input:'가상 목표',text:'가상 예전 계획 '+i})),hearts:[]}})},
    '../../lib/activities':{goalMonths,localDate},'../../lib/status-extra':{maskName},
    '../presentation/ClassicFeedbackText':feedback,
    '../../lib/target-insights':{checkedFeedbackText,infoCategories,toggleInfoCategory},
  });
  if(!form)return;
  const props={fromRoom:true,view:'plan',target:{targetId:'FAKE-PLAN',stage:'상담2',goalCohort:'2027-01',goalPlan:'기존에 저장한 계획'},busy:false,onBusy:value=>exits.push(value),onCoach:noop};
  let tree=form(props);
  const old={};vm.createContext(old);
  const flow=html.match(/const GL_FLOW = (\[\[.*?\]\]);/)[1];
  const expected=JSON.parse(vm.runInContext(`JSON.stringify(${flow}.map(([label])=>label))`,old));
  const stage=tree.find(node=>node.props.className==='gl-flow');
  assert.deepEqual(nodes(stage).filter(node=>node.type==='span').map(node=>node.props.children),expected);
  assert.deepEqual(nodes(stage).filter(node=>node.props.className==='now').map(node=>node.props.children),['상담']);
  assert.equal(nodes(stage).filter(node=>node.type==='i').length,5);
  assert.equal(tree.filter(node=>node.type==='details').length,25);
  assert.equal(tree.some(node=>node.props['aria-label']==='기록 페이지'),false);
  const generate=()=>tree.find(node=>node.props.className==='er-o-main').props.onClick();
  generate();
  await new Promise(resolve=>setImmediate(resolve));
  tree=form(props);
  assert.match(tree.find(node=>node.props.role==='alert').props.children.join(''),/격리 검증 계획 실패/);
  assert.deepEqual(tree.filter(node=>node.type===feedback).map(node=>node.props.text).slice(0,1),['기존에 저장한 계획']);
  generate();
  await new Promise(resolve=>setImmediate(resolve));
  tree=form(props);
  assert.equal(tree.some(node=>node.props.role==='alert'),false);
  assert.deepEqual(tree.filter(node=>node.type===feedback).map(node=>node.props.text).slice(0,1),['새로 저장한 계획']);
  assert.deepEqual(calls,[['planCohortLead','FAKE-PLAN'],['planCohortLead','FAKE-PLAN']]);
  assert.deepEqual(exits,[true,false,true,false]);
});

test('피드백방 컨셉 역할 재선택은 작성한 내용을 유지하며 역할만 해제한다',async t=>{
  const toast=()=>null,fail='격리 검증 컨셉 실패',requests=[],validation=[];
  const form=loadForm(t,'rooms/RoomFeedbackEditor.tsx',{
    './RoomArea':{
      useRoomSession:()=>({request:async(action,body)=>{requests.push({action,body:{...body}});throw Error(fail);}}),
      useRoomQuery:()=>({data:{cats:[],items:[],concept:[]}}),
    },
    '../Ui':{AppToast:toast,ErrorNote:noop,Loading:noop},
    './RoomFeedbackEditor.module.css':{},
    '../presentation/ClassicFeedbackText':noop,
  });
  if(!form)return;
  const props={targetId:'FAKE-CONCEPT',kind:'concept',onValidation:message=>validation.push(message)};
  const role=tree=>tree.find(node=>node.type==='button'&&node.props.children==='협력자');
  let tree=form(props);
  tree.find(node=>node.type==='form').props.onSubmit({preventDefault:noop});
  assert.match(validation[0],/역할.*먼저 골라/);
  assert.equal(form(props).find(node=>node.type===toast).props.message,'');
  role(tree).props.onClick();
  tree=form(props);
  const inputs=['가상 역할','가상 기능','가상 전도역할','가상 요청'];
  tree.filter(node=>node.type==='textarea').forEach((node,index)=>node.props.onChange({target:{value:inputs[index]}}));
  role(tree).props.onClick();
  tree=form(props);
  assert.equal(role(tree).props['aria-pressed'],false);
  assert.deepEqual(tree.filter(node=>node.type==='textarea').map(node=>node.props.value),inputs.slice(1));
  role(tree).props.onClick();
  tree=form(props);
  assert.equal(role(tree).props['aria-pressed'],true);
  assert.deepEqual(tree.filter(node=>node.type==='textarea').map(node=>node.props.value),inputs);
  tree.find(node=>node.type==='form').props.onSubmit({preventDefault:noop});
  await new Promise(resolve=>setImmediate(resolve));
  tree=form(props);
  assert.deepEqual(requests,[{action:'targetConceptFeedback',body:{targetId:'FAKE-CONCEPT',role:'협력자',roleDetail:inputs[0],skill:inputs[1],part:inputs[2],ask:inputs[3]}}]);
  assert.match(tree.find(node=>node.type===toast).props.message,/격리 검증 컨셉 실패/);
  assert.deepEqual(tree.filter(node=>node.type==='textarea').map(node=>node.props.value),inputs);
});

test('종합 피드백 요약은 A의 날짜·근거 표시로 열고 다시 생성하면 펼친다',async t=>{
  const form=loadForm(t,'presentation/ClassicMasterFeedback.tsx',{
    './ClassicFeedbackText':noop,
    '../MemberArea':{useMember:()=>({request:noop})},
    '../../lib/use-query':{useQuery:noop},
    '../Ui':{AppToast:noop,ErrorNote:noop},
    '../../lib/target-insights':{checkedFeedbackText},
  },'MasterFeedbackCard');
  if(!form)return;
  const note={at:'2026-09-03 16:08',basis:'활동 3건',text:'가상 결과'};
  const props={targetId:'FAKE-PLAN',feedbackCount:0,total:3,onBusy:noop,
    request:async()=>({...note,text:'새 결과'}),
    info:{data:{items:[],master:note}},file:{data:{plans:[],hearts:[]}},
  };
  let tree=form(props);
  const summary=tree.find(node=>node.type==='summary');
  assert.match(summary.props.children.slice(0,3).join(''),/📋 09\/03 16:08 종합 피드백/);
  assert.equal(nodes(summary).find(node=>node.type==='i').props.children,'활동 3건');
  const details=()=>tree.find(node=>node.type==='details');
  assert.equal(details().props.open,false);
  details().props.onToggle({currentTarget:{open:true}});
  tree=form(props);
  assert.equal(details().props.open,true);
  details().props.onToggle({currentTarget:{open:false}});
  tree=form(props);
  assert.equal(details().props.open,false);
  tree.find(node=>node.props.className==='ms-btn').props.onClick();
  await new Promise(resolve=>setImmediate(resolve));
  tree=form(props);
  assert.equal(details().props.open,true);
});
