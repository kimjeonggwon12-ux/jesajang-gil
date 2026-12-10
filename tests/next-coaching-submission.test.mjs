import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';

const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
const start=html.indexOf('async function runScGenerate(');
const source=html.slice(start,html.indexOf('function aiRenderStudentCoachTab(',start));

test('수강 상담은 공급자 실패·통신 유실 때 저장 요청을 반복하지 않고 입력과 오류 결과를 보존한다',async()=>{
 for(const mode of ['provider-error','lost-response','success']){
  let calls=0;
  const sc={situationText:'가상 수강 고민',targetGroup:'청년',stage:'수강생',subMode:'script',courseType:'입교',studentStatus:'관심',linkedTypes:[],person:null};
  const context=vm.createContext({aiState:{sc,memberId:'9900000000001',name:'가상교사'},aiRender(){},
   buildCoachingPrompt(){return {systemInstruction:'가상 시스템',prompt:'가상 요청'};},
   async callApi(body){calls++;assert.equal(body.action,'aiCoach');
    if(mode==='lost-response')throw Error('가상 응답 유실');
    return mode==='provider-error'?{error:'가상 공급자 실패'}:{coachText:'가상 정상 답변',receiptNo:'F-TEST'};
   },setTimeout(fn){fn();},alert(){throw Error('unexpected validation alert');}});
  vm.runInContext(source,context);
  await context.runScGenerate(false);
  assert.equal(calls,1,mode);
  assert.equal(sc.loading,false,mode);
  assert.equal(sc.situationText,'가상 수강 고민',mode);
  if(mode==='success')assert.equal(sc.receiptNo,'F-TEST');
  else {assert.equal(sc.receiptNo,'');assert.match(sc.resultText,/^오류가 발생했습니다:/);}
 }
});

test('상담 대상 해제 두 경로는 대상의 상황과 연동 유형만 비우고 다른 대상 선택은 유지한다',()=>{
 const component=readFileSync(new URL('../next-app/components/coaching/StudentCoaching.tsx',import.meta.url),'utf8');
 const start=component.indexOf(' function changeTarget(');
 const handler=stripTypeScriptTypes(component.slice(start,component.indexOf('\n useEffect(',start)));
 const form={targetGroup:'청년',stage:'수강생',courseType:'입교',selMbti:'ISFJ',linkedTypes:['이전 유형'],situationText:'가상 대상의 이전 상황'};
 const ctx=vm.createContext({targetId:'PREVIOUS',form,setTargetId:value=>{ctx.targetId=value;},setForm:update=>{ctx.form=update(ctx.form);}});
 vm.runInContext(handler,ctx);
 assert.match(component,/onClick=\{\(\)=>changeTarget\(''\)\}>✕ 해제/);
 assert.match(component,/onChange=\{event=>changeTarget\(event\.target\.value\)\}/);
 ctx.changeTarget('ANOTHER');
 assert.equal(ctx.targetId,'ANOTHER');
 assert.strictEqual(ctx.form,form);
 ctx.changeTarget('');
 assert.equal(ctx.targetId,'');
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.form)),{...form,linkedTypes:[],situationText:''});
});

test('A 추가 질문은 일반 답변과 빈 성공·공급자 경고를 보존하고 앱 503은 세 번 시도한다',async()=>{
 const part=(start,end)=>{
  const first=html.indexOf(start),last=html.indexOf(end,first);
  assert.ok(first>=0&&last>first,start);
  return html.slice(first,last);
 };
 const transport=part('async function callApiOnce(', '    // 2026-10-05 속도 개선');
 const extract=part('function extractGenText(', 'function buildFollowUpPrompt(');
 const followUp=part("document.getElementById('btn-sc-followup').onclick = async", "document.getElementById('sc-followup-input').onkeydown");
 const candidates=text=>({candidates:[{content:{parts:[{text}]}}]});
 const warning='⚠️ 합성 공급자 응답 실패 안내';
 const cases=[
  {status:200,body:candidates('가상 추가 답변'),expected:'가상 추가 답변',attempts:1},
  {status:200,body:candidates(''),expected:'(응답 없음)',attempts:1},
  {status:200,body:candidates(warning),expected:warning,attempts:1},
  {status:503,body:{error:'가상 앱 일시 장애',retry:true},expected:'오류가 발생했습니다: 가상 앱 일시 장애',attempts:3},
 ];
 for(const {status,body,expected,attempts} of cases){
  const sc={situationText:'가상 상황',resultText:'처음 가상 결과',followUpHistory:[]};
  const input={value:'가상 추가 질문'},button={};
  let calls=0;
  const context=vm.createContext({
   App:{PROXY_URL:'/api'},pdTokenNow:()=>'',
   document:{getElementById:id=>id==='btn-sc-followup'?button:input},
   sc,aiRender(){},buildFollowUpPrompt:()=>'',setTimeout:resolve=>resolve(),
   async fetch(url,{body:requestBody}){
    assert.equal(url,'/api');
    assert.equal(JSON.parse(requestBody).action,'generateContent');
    calls++;
    return Response.json(body,{status});
   },
  });
  vm.runInContext(transport+'\nconst callApi=callApiOnce;\n'+extract+followUp,context);
  await button.onclick();
  assert.equal(calls,attempts,expected);
  assert.deepEqual(JSON.parse(JSON.stringify(sc.followUpHistory)),[{role:'user',text:'가상 추가 질문'},{role:'model',text:expected}]);
  assert.equal(sc.resultText,'처음 가상 결과');
  assert.equal(sc.followUpLoading,false);
 }
});
