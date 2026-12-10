import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {DETAIL_GROUPS,DEFAULT_EDUCATION,teacherExtraFields,educationSummary} from '../next-app/lib/directory-detail.ts';
import {activityChart,tierChart,classicPercentChartConfig,classicPercentChartHeight,sampleRoleBreakdown,strongItems,displayedRoleTotal} from '../next-app/lib/status-charts.ts';
import {activityAnalysis,roleBreakdown,ROLES,ROLE_ITEMS} from '../next-app/lib/status.ts';
const html=readFileSync(new URL('../app.html',import.meta.url),'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
const nextRequire=createRequire(new URL('../next-app/package.json',import.meta.url));
function loadComponent(t,relative,imports,globals={}){
 let compilerPath;
 try{compilerPath=nextRequire.resolve('next/dist/compiled/babel/core');}
 catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;t.skip('Next.js 의존성 설치 후 실행');return null;}
 const {transformSync}=nextRequire(compilerPath);
 const filename=relative.split('/').at(-1);
 const tsx=readFileSync(new URL('../next-app/'+relative,import.meta.url),'utf8');
 const {code}=transformSync(tsx,{
  filename,babelrc:false,configFile:false,
  presets:[nextRequire('next/dist/compiled/babel/preset-typescript').default,[nextRequire('next/dist/compiled/babel/preset-react').default,{runtime:'automatic'}]],
  plugins:[nextRequire('next/dist/compiled/babel/plugin-transform-modules-commonjs').default],
 });
 const exports={};
 vm.runInNewContext(code,{...globals,exports,require:name=>{
  if(name==='react/jsx-runtime')return nextRequire(name);
  assert.ok(name in imports,name);return imports[name];
 }});
 return exports.default;
}
function part(start,end){const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a,start);return html.slice(a,b);}
const constants=part('const ROLE_PARTS_DASH =','// report: 현재 부서의 getDistrictReport 캐시(allActivities');
function legacy(extra={},code=''){const ctx={esc:x=>String(x),state:{dept:'청년회',roleTab:'교사'},...extra};vm.createContext(ctx);vm.runInContext(code,ctx);return ctx;}
// 필요한 원본 상수/화면 함수를 직접 실행해 표시 계약을 비교한다.
function detail(t,edu){const fields={},ctx=legacy({t,extra:{edu},App:{permissions:{}},state:{},ASSIGNABLE_POSITIONS:[],TIER_BADGE:{},caseRankBadge:()=>'',actSummaryText:()=>'',applyText:()=>'',idShow:()=>false,tlKV:(key,value)=>{fields[key]=String(value);return '';}});
 vm.runInContext(part('const TL_GROUPS =','// 휴교사인데')+html.match(/const REQ_EDU_CATEGORIES_DEFAULT = .*?;/)[0]+part('function teacherSheetHtml(t, extra)','function wireTeacherSheet(t)'),ctx);
 const rendered=vm.runInContext('teacherSheetHtml(t,extra)',ctx);return {fields,rendered};}
const teacher={memberId:'r_fake',name:'가짜 교사',_rep:true,dept:'청년회',visits:3,lastVisit:'2026-11-13T05:00:00Z',regLeads:null,unregLeads:2,leads1y:9,apply:{},affilSel:'가짜 소속',genderSel:'여',counsel:7,gospelRoom:5,companion:2};
test('명단 부가 기록은 원본의 월별/구형 분기·마지막 접속·신청 정보를 보존한다',()=>{
 for(const values of [{},{monthStats:{}},{monthStats:{month:'2026-11',edu:2,counsel:0,gospel:3,family:4,companion:5,task:6,lead:7,teach:8,serve:9,tierRaw:'기타'}},{visits:0,lastVisit:'2026-11-13',apply:null},{counsel:0,gospelRoom:0,companion:0}]){
  const t={...teacher,...values},expected=detail(t,{}).fields,actual=teacherExtraFields(t);for(const [label,value] of Object.entries(actual))assert.equal(value,expected[label]);assert.equal('부서 기록란' in actual,'부서 기록란' in expected);
 }
 const rendered=detail(teacher,{}).rendered;assert.match(rendered,/<b>-<\/b><span>센터 등록<\/span>/);assert.match(rendered,/<b>2<\/b><span>센터 미등록<\/span>/);
});
test('활동 묶음 9개와 기본 교육 5개는 원본 순서·설명을 유지한다',()=>{
 const ctx=legacy({},part('const TL_GROUPS =','// 휴교사인데')+html.match(/const REQ_EDU_CATEGORIES_DEFAULT = .*?;/)[0]);assert.deepEqual(DETAIL_GROUPS,plain(vm.runInContext('TL_GROUPS.map(([group,,full])=>[group,full])',ctx)));assert.deepEqual(DEFAULT_EDUCATION,plain(vm.runInContext('REQ_EDU_CATEGORIES_DEFAULT',ctx)));
});
test('교육 이수 합계는 빈 categories의 기본값과 기존 truthy 기록 판정을 유지한다',()=>{
 for(const edu of [{},{categories:[],상담교육:'2026-11-13'},{categories:['가','나','다','라'],가:'',나:0,다:{date:'2026-11-13'},라:true}]){const summary=educationSummary(edu),{rendered}=detail(teacher,edu);assert.ok(rendered.includes(`${summary.completed} / ${summary.total} 과목 이수`));}
});
const chartPrelude=html.match(/const TIER_ORDER = .*?;/)[0]+html.match(/const TIER_CHART_COLOR = .*?;/s)[0]+html.match(/const ACTIVITY_PALETTE = .*?;/)[0]+part('function regionOnlyLabel(dept, region)','const TIER_BADGE')+html.match(/function pct\(a, b\) \{[^}]+\}/)[0];
function oldChart(fn,arg,code){const charts=[],ctx=legacy({arg,regionCharts:[],document:{getElementById:()=>({})},Chart:class {constructor(_canvas,config){charts.push(config);}}},chartPrelude+code);vm.runInContext(`${fn}(arg)`,ctx);return charts[0];}
function compareClassicChart(data,stacked,original){
 const canvas=classicPercentChartConfig(data,stacked);
 assert.deepEqual(plain(canvas),plain(original));
 for(const tick of [0,10,100])assert.equal(canvas.options.scales.x.ticks.callback(tick),original.options.scales.x.ticks.callback(tick));
}
test('지역 등급 그래프는 원본 5개 구분·색·정수 비율과 100% 축을 유지한다',()=>{
 const rows=[{region:'',totalTeachers:3,tierCounts:{휴교사:1,기타:1,활동교사:1}},{region:'2지역',totalTeachers:0,tierCounts:{우수교사:1}}];const original=plain(rows),old=oldChart('renderRegionCharts',rows,part('function renderRegionCharts(byRegion)','// ============ 2026-09-14'));
 compareClassicChart(tierChart('청년회',rows),false,old);assert.equal(old.options.scales.x.max,100);assert.deepEqual(rows,original);
});
test('활동 비중 그래프는 원본 유형 순서·빈 지역·99/101% 반올림과 일치한다',()=>{
 for(const counts of [{A:1,B:1,C:1},{A:1,B:1,C:4},{A:0}]){const total=Object.values(counts).reduce((a,b)=>a+b,0),analysis={types:Object.keys(counts),regionStats:[{region:'',total,counts}]},old=oldChart('renderActivityAnalysisChart',analysis,part('function renderActivityAnalysisChart(analysis)','function activityAnalysisSectionHtml'));
  compareClassicChart(activityChart('청년회',analysis),true,old);assert.equal(old.options.scales.x.stacked,true);assert.equal(old.options.scales.x.max,100);
 }
});
test('관리자 두 그래프의 영역 높이는 원본 소지역·다지역 크기와 같다',()=>{
 const originalHeight=vm.runInNewContext(`(${part('function chartHeight(n)', 'function destroyRegionCharts').split('\n')[0]})`);
 for(const regions of [0,1,5,6,12])assert.equal(classicPercentChartHeight(regions),originalHeight(regions));
});
test('관리자 그래프를 열면 연결된 두 캔버스에서 그래프를 생성하고 닫을 때 해제한다',async t=>{
 const effects=[],rendered=[],destroyed=[];
 class Chart {
  static version='4.4.0';
  constructor(canvas,config){this.canvas=canvas;rendered.push({canvas,labels:config.data.labels,stacked:config.options.scales.x.stacked??false});}
  destroy(){destroyed.push(this.canvas);}
 }
 const react={useEffect:callback=>effects.push(callback),useId:()=>':chart:',useRef:current=>({current}),useState:value=>[value,()=>{}]};
 const component=loadComponent(t,'components/status/ClassicPercentChart.tsx',{
  react,'../../lib/status-charts':{classicPercentChartConfig,classicPercentChartHeight},'../presentation/ClassicIcon':()=>null,'./DepartmentStatus.module.css':{},
 },{window:{Chart}});
 if(!component)return;

 // JSX의 호스트 노드 ref를 설정한 뒤 마운트 효과를 실행한다.
 const mounted=[];
 function mount(element){
  if(Array.isArray(element)){element.forEach(mount);return;}
  if(!element?.props)return;
  const {children,ref,...attributes}=element.props;
  if(element.type==='canvas'){
   const canvas={tagName:'CANVAS',kind:attributes['data-chart']};
   if(ref)ref.current=canvas;
   mounted.push(canvas);
  }
  mount(children);
 }
 const data={labels:['1지역'],datasets:[{label:'합성 항목',backgroundColor:'#4f46e5',data:[68]}]};
 for(const stacked of [false,true])mount(component({data,stacked,title:'활동 비율',heading:'활동 비율'}));
 const cleanup=effects.map(effect=>effect());
 await Promise.resolve();
 assert.deepEqual(mounted.map(canvas=>canvas.kind),['tier-percent','activity-percent']);
 assert.deepEqual(rendered,[{canvas:mounted[0],labels:data.labels,stacked:false},{canvas:mounted[1],labels:data.labels,stacked:true}]);
 cleanup.forEach(dispose=>dispose());
 assert.deepEqual(destroyed,mounted);
});
test('기본 현황은 관리자 활동 또는 나의 교실을 열고 보조 조회는 독립 현황을 유지한다',t=>{
 const admin=()=>null,classroom=()=>null,dashboard=()=>null,backup=()=>null;
 let isAdmin=false;
 const entry=loadComponent(t,'app/(member)/status/page.tsx',{
  'next/dynamic':()=>classroom,'../../../components/MemberArea':{useMember:()=>({access:{isAdmin}})},'../../../components/status/AdminActivityStatus':admin,
 });
 if(!entry)return;
 const ordinary=entry();
 assert.equal(ordinary.type,classroom);
 assert.equal(ordinary.props.readEntryQuery,false);
 isAdmin=true;
 assert.equal(entry().type,admin);
 const embedded=loadComponent(t,'components/status/AdminActivityStatus.tsx',{'../backup/BackupStatus':backup,'./StatusDashboard':dashboard})();
 assert.equal(embedded.type,dashboard);
 assert.equal(embedded.props.embedded,true);
 assert.equal(embedded.props.afterParticipation.type,backup);
 const tools=loadComponent(t,'app/(member)/status/tools/page.tsx',{'../../../../components/status/StatusDashboard':dashboard})();
 assert.equal(tools.type,dashboard);
 assert.equal(tools.props.embedded,undefined);
});
test('관리자 미참여 명단은 원래 화면과 같은 스크롤·내보내기 동선을 제공한다',t=>{
 let states=[],index=0,canExportTeachers=true,detailError='',retried=0;
 const react={useId:()=>':xlsx:',useRef:current=>({current}),useState:initial=>{
  const slot=index++;
  if(!(slot in states))states[slot]=initial;
  return [states[slot],value=>{states[slot]=value;}];
 }};
 const member={useMember:()=>({access:{permissions:{canExportTeachers}}})};
 const modal=()=>null,errorNote=()=>null;
 const exportForm=loadComponent(t,'components/status/StatusExport.tsx',{
  react,'../MemberArea':member,'../../lib/download':{},'../Ui':{ErrorNote:errorNote,Modal:modal},
 });
 if(!exportForm)return;
 const rows=Array.from({length:205},(_,i)=>({memberId:`fake-${i}`,name:`시험 ${i}`,dept:'청년회',region:'1지역',inactive:true,noEdu:true}));
 const report={from:'2026-12-01',asOf:'2026-12-10',meetings:[],depts:[{dept:'청년회',total:rows.length,inactive:rows.length,noEdu:rows.length,both:rows.length}]};
 const list=loadComponent(t,'components/status/NonParticipation.tsx',{
  react,'../MemberArea':member,'../../lib/use-query':{useQuery:(_action,params)=>({data:params.summary?report:detailError?null:{...report,rows},error:params.summary?'':detailError,reload:()=>{detailError='';retried++;}})},
  '../../lib/status-extra':{percent:(count,total)=>100*count/total},'../Ui':{ErrorNote:errorNote},'./StatusExport':exportForm,
 });
 function elements(element){if(Array.isArray(element))return element.flatMap(elements);return element?.props?[element,...elements(element.props.children)]:[];}
 function render(component,props){index=0;return elements(component(props));}
 const byText=(nodes,label)=>nodes.find(node=>node.props.children===label);
 for(const embedded of [true,false]){
  states=[];
  render(list,{embedded}).find(node=>node.props['aria-expanded']===false).props.onClick();
  const detail=render(list,{embedded});
  assert.equal(Boolean(byText(detail,'이름·지역 검색')),!embedded);
  const table=detail.find(node=>node.props.rows?.length===205);
  byText(detail,'⬇ 엑셀').props.onClick();
  const sheet=render(list,{embedded}).find(node=>node.type===exportForm);
  const original=render(exportForm,{...sheet.props,dept:'청년회'});
  assert.equal(original[0].props.variant,embedded?'sheet':undefined);
  assert.equal(Boolean(byText(original,'청년회의 명단을 세 시트로 받습니다.')),embedded);
  sheet.props.onClose();
  canExportTeachers=false;
  assert.equal(byText(render(list,{embedded}),'⬇ 엑셀'),undefined);
  canExportTeachers=true;

  states=[];
  let tableElements=render(table.type,table.props);
  assert.equal(Boolean(byText(tableElements,'명단 더 보기')),!embedded);
  for(const count of [100,200,205]){
   assert.equal(tableElements.filter(node=>node.type==='tbody')[0].props.children.length,count);
   tableElements[0].props.onScroll({currentTarget:{scrollHeight:1000,clientHeight:300,scrollTop:700}});
   tableElements=render(table.type,table.props);
  }
 }
 states=[];
 render(list,{embedded:true}).find(node=>node.props['aria-expanded']===false).props.onClick();
 detailError='isolated read failure';
 const errorState=render(list,{embedded:true});
 assert.match(errorState.find(node=>node.props.role==='alert').props.children.join(' '),/명단을 불러오지 못했어요/);
 byText(errorState,'다시 불러오기').props.onClick();
 assert.equal(retried,1);
 assert.ok(byText(render(list,{embedded:true}),'⬇ 엑셀'));
});
test('고정 샘플은 원본 12지역·모든 역할/항목/전체 합계와 정확히 일치한다',()=>{
 const ctx=legacy({},constants+part('const SAMPLE_REGIONS =','// ============ 2026-09-16: AI 분석'));assert.deepEqual(plain(sampleRoleBreakdown()),plain(vm.runInContext('buildSampleRoleActivityBreakdown()',ctx)));
});
const report={rows:[{memberId:'r_a',region:'10지역'},{memberId:'r_b',region:'2지역'},{memberId:'r_c',region:''}],byRegion:[{region:'10지역'},{region:'2지역'},{region:''}],analysisRows:[{memberId:'r_a',count:4,activities:['피드백','알수없는항목','만남1','만남1'],roles:['교사','교사']},{memberId:'r_b',count:4,activities:['섭외','친분','복음방','상담1'],roles:['협력교사','인도자']}]};
test('역할 표 합계는 원본 표시 항목만 합산하고 전체/AI 합계는 보존한다',()=>{
 const b=roleBreakdown(report),ctx=legacy({b,sectionTitleBand:()=>''},constants+part('function regionOnlyLabel(dept, region)','const TIER_BADGE')+part('function roleRegionSectionHtml(b)','// 2026-09-20: 지역별 강세'));
 for(const role of ROLES){ctx.state.roleTab=role;const rendered=vm.runInContext('roleRegionSectionHtml(b)',ctx),totals=[...rendered.matchAll(/<td class="font-bold text-primary">(\d+)<\/td>/g)].map(m=>Number(m[1]));assert.deepEqual(['','2지역','10지역'].map(region=>displayedRoleTotal(b,region,role)),totals);}
 assert.equal(displayedRoleTotal(b,'10지역','교사'),24);assert.equal(b.regionRoleTotal['10지역'].교사,32);
});
test('강세 항목은 원본 지역 숫자 순서와 동률 항목 순서·상위 3개를 유지한다',()=>{
 const b=roleBreakdown(report),ctx=legacy({b,sectionTitleBand:()=>''},constants+part('function regionOnlyLabel(dept, region)','const TIER_BADGE')+part('function strongItemSectionHtml(b)','function byRegionTableHtml'));
 const rendered=vm.runInContext('strongItemSectionHtml(b)',ctx),rows=[...rendered.matchAll(/<tr>\s*<td class="font-medium">([\s\S]*?)<\/tr>/g)].map(m=>m[0]);const actual=strongItems(b);assert.equal(rows.length,actual.length);actual.forEach((row,i)=>{row.items.forEach(item=>assert.ok(rows[i].includes(item.item)));assert.equal(row.items.length,Math.min(3,ROLE_ITEMS.filter(item=>b.regionItemTotal[row.region][item]>0).length));});assert.deepEqual(actual[1].items.map(x=>x.item),['섭외','친분','상담1']);
});
test('표/그래프·샘플 준비는 실제 집계나 다음 샘플을 변경하지 않는다',()=>{
 const before=plain(report),b=roleBreakdown(report),saved=plain(b);activityChart('청년회',activityAnalysis(report));strongItems(b);const sample=sampleRoleBreakdown();sample.counts['1지역'].교사.섭외=-1;assert.notEqual(sampleRoleBreakdown().counts['1지역'].교사.섭외,-1);assert.deepEqual(plain(b),saved);assert.deepEqual(report,before);
});
