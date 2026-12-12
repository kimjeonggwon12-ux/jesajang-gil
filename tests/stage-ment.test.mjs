import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {stageMentIndex,searchStageMents,stageMentHref,STAGE_MENT_STEPS} from '../shared/stage-ment.mjs';
import {stageMentDialogue,stageMentAudienceLabel,stageMentRoomNumber,stageMentRoomTitle,stageMentCopyText} from '../shared/stage-ment-presentation.mjs';
import {copyLearningText} from '../next-app/lib/learning-clipboard.mjs';
import {decodeStageMentBook} from '../server/lib/stage-ment-content.js';
import {withActor} from '../server/lib/request-context.js';

const rawText='가상 자료 본문 <script>안전한 텍스트</script>';
const book={schema:1,source:{sha256:'fixture-source',title:'가상 자료',pages:1},manual:[{id:'preface',title:'매뉴얼',paragraphs:[]}],art:{},stats:{entries:8},
 chapters:Array.from({length:8},(_,i)=>({id:String(i+1),title:'주제 '+(i+1),sections:[{id:`${i+1}-1`,title:'소분류',entries:[{
  id:`${i+1}-001`,title:'연습 '+(i+1),chapter:String(i+1),section:`${i+1}-1`,context:'가상 예시',kind:i%2?'예화':'말씀',audience:i%2?'무신앙':'신앙인',sourcePages:[1],references:[],
  stages:STAGE_MENT_STEPS.map(key=>({key,paragraphs:[[{text:rawText,bold:true,mark:key==='결단'}]]})),
 }]}]}))};
function pack(value){const raw=Buffer.from(JSON.stringify(value)),data=gzipSync(raw);return {data,manifest:{sha256:createHash('sha256').update(data).digest('hex'),bytes:data.length,unpackedBytes:raw.length,sourceSha256:'fixture-source',entries:8}};}
let unavailable=false,loads=0;
mock.module('../server/lib/stage-ment-content.js',{namedExports:{loadStageMentBook:async()=>{loads++;if(unavailable)throw Error('fixture-private-value');return book;},decodeStageMentBook}});
const {default:actions}=await import('../server/actions/stage-ment.js');
const teacher={nid:'9999999900001',memberId:'9999999900001',teacher:{},admins:[]},admin={...teacher,teacher:null,admins:[{position:'교육'}]};

test('색인은 여덟 주제·소분류·고유번호를 보존하고 본문을 미리 싣지 않는다',()=>{
 const index=stageMentIndex(book);assert.equal(index.chapters.length,8);assert.equal(index.chapters[0].sections[0].entries[0].id,'1-001');
 assert.ok(!JSON.stringify(index.chapters).includes(rawText));assert.equal(index.chapters[0].sections[0].entries[0].stages,undefined);
});
test('번호 보정·본문 검색·유형/눈높이/주제 필터와 페이지 조회를 함께 적용한다',()=>{
 assert.equal(searchStageMents(book,{query:'1-1'}).rows[0].id,'1-001');
 assert.equal(searchStageMents(book,{query:'가상 자료',kind:'말씀',audience:'신앙인'}).total,4);
 assert.equal(searchStageMents(book,{query:'본문',chapter:'2'}).rows[0].id,'2-001');
 const first=searchStageMents(book,{offset:0,limit:3}),next=searchStageMents(book,{offset:3,limit:3});assert.equal(first.total,8);assert.equal(next.rows.length,3);assert.ok(!first.rows.some(a=>next.rows.some(b=>a.id===b.id)));
 const url=new URL(stageMentHref({room:'1',section:'1-1',entry:'1-001',q:'가상 자료',scope:'all'}),'https://fixture.invalid');assert.equal(url.searchParams.get('scope'),'all');assert.equal(url.searchParams.get('q'),'가상 자료');
});
test('비공개 압축 자료의 크기·해시·원문 식별·번호 중복·네 단계 무결성을 확인한다',()=>{
 const good=pack(book);assert.equal(decodeStageMentBook(good.data,good.manifest).stats.entries,8);
 assert.throws(()=>decodeStageMentBook(Buffer.concat([good.data,Buffer.from('x')]),good.manifest),/integrity/);
 const invalid=structuredClone(book);invalid.chapters[0].sections[0].entries[0].stages.pop();const bad=pack(invalid);assert.throws(()=>decodeStageMentBook(bad.data,bad.manifest),/entry/);
});
test('교사·관리자는 조회하고 익명·손님·교육 전용·명단 없는 계정은 원문 로드 전에 거절한다',async()=>{
 assert.equal((await withActor(teacher,()=>actions.getStageMentIndex({}))).stats.entries,8);
 assert.equal((await withActor(admin,()=>actions.getStageMentEntries({sectionId:'1-1'}))).entries[0].id,'1-001');
 const before=loads;
 for(const actor of [null,{...teacher,guest:true},{...teacher,eduOnly:true},{...teacher,teacher:null,admins:[]}])await assert.rejects(withActor(actor,()=>actions.getStageMentIndex({teacher:true})),error=>[401,403].includes(error.status));
 assert.equal(loads,before);
});
test('잘못된 조회·검색과 저장소 장애를 구분하고 비밀 오류 원문을 응답하지 않는다',async()=>{
 for(const [action,body,status]of [['getStageMentEntries',{sectionId:'../private'},400],['getStageMentEntries',{sectionId:'1-99'},404],['getStageMentSearch',{query:'x'.repeat(101)},400],['getStageMentSearch',{limit:0},400],['getStageMentSearch',{audience:'없는 분류'},400]])await assert.rejects(withActor(teacher,()=>actions[action](body)),error=>error.status===status);
 unavailable=true;try{await assert.rejects(withActor(teacher,()=>actions.getStageMentIndex({})),error=>error.status===503&&!error.message.includes('fixture-private-value'));}finally{unavailable=false;}
});

test('대화 발화자를 문장 경계에서 분리하고 강조·원문 구간을 손실 없이 보존한다',()=>{
 const runs=[{text:'수강',bold:true},{text:'생 오늘은 어디부터 볼까요?교 ',mark:true},{text:'사 “첫 장부터 보겠습니다.”',bold:true},{text:'\n수강생 (책을 편다)교 사 함께 볼까요?',mark:true}];
 const before=structuredClone(runs),parts=stageMentDialogue(runs,'상황극');
 assert.deepEqual(parts.map(p=>p.speaker),['수강생','교사','수강생','교사']);
 assert.deepEqual(parts.map(p=>p.quoted),[false,true,false,false]);
 assert.equal(parts.flatMap(p=>p.source).map(r=>r.text).join(''),runs.map(r=>r.text).join(''));
 assert.equal(parts[1].runs.map(r=>r.text).join(''),'“첫 장부터 보겠습니다.”');
 assert(parts[1].runs.every(r=>r.bold));assert(parts[3].runs.every(r=>r.mark));assert.deepEqual(runs,before);
});
test('일반 본문 속 발화자 단어를 바꾸지 않고 대화의 기존 따옴표·콜론·줄바꿈을 처리한다',()=>{
 const prose=[{text:'교 사 서로의 이야기를 들어 보세요.',bold:true}];assert.equal(stageMentDialogue(prose,'멘트')[0].speaker,'');
 const parts=stageMentDialogue([{text:'교사: "수강생 여러분의 생각은 어떤가요?"\n수강생: 새롭게 느껴집니다.'}],'문답');
 assert.equal(parts.length,2);assert.equal(parts[0].quoted,true);assert.equal(parts[1].speaker,'수강생');
 const ordinary=stageMentDialogue([{text:'교 사 여러 수강생 여러분과 함께 배웁니다.'}],'상황극');assert.equal(ordinary.length,1);
});
test('일곱 주제와 두 보조 항목의 표시만 바꾸고 주소·검색 분류는 보존한다',()=>{
 assert.deepEqual(['1','2','3','4','5','6','7','8','0'].map(stageMentRoomNumber),['01','02','03','04','05','06','07','#','#']);
 assert.equal(stageMentRoomTitle('8','난해질문상담'),'난해질문 상담');assert.equal(stageMentAudienceLabel('성경적 교훈'),'성경');
 assert.equal(stageMentAudienceLabel('무신앙'),'무신앙');assert.equal(new URL(stageMentHref({room:'8',audience:'성경적 교훈'}),'https://fixture.invalid').searchParams.get('audience'),'성경적 교훈');
});

test('한 글 전체를 단계 태그 아래 문단·대화별 줄바꿈으로 복사하고 원문을 보존한다',()=>{
 const entry=structuredClone(book.chapters[0].sections[0].entries[0]);entry.kind='상황극';
 entry.stages[0].paragraphs=[[{text:'교 ',bold:true},{text:'사 먼저 살펴볼까요?\r\n수강생: “좋아요.”',mark:true}]];
 entry.stages[1].paragraphs=[[{text:'강조한 원문 <script>도 그대로입니다.',bold:true}],[{text:'둘째 문단',mark:true}]];
 entry.references=['가상 성구 1:1','가상 성구 2:2'];const before=structuredClone(entry),text=stageMentCopyText(entry);
 assert(text.startsWith(entry.id+' '+entry.title+'\n\n[열기]\n교사: “먼저 살펴볼까요?”\n\n수강생: “좋아요.”'));
 assert(text.includes('\n\n[핵심]\n강조한 원문 <script>도 그대로입니다.\n\n둘째 문단'));
 assert.deepEqual([...text.matchAll(/^\[(열기|핵심|근거|결단)\]$/gm)].map(m=>m[1]),STAGE_MENT_STEPS);
 assert(text.endsWith('[말씀 근거]\n가상 성구 1:1\n가상 성구 2:2'));assert.deepEqual(entry,before);assert(!text.includes('““'));assert(!text.includes('\r'));
});
test('클립보드가 실제 성공한 경우만 완료하고 제한·미지원·화면 종료는 직접 선택으로 돌린다',async()=>{
 const calls=[];
 assert.equal(await copyLearningText('가상 글',{clipboard:{writeText:async text=>{calls.push(text);}}}),true);assert.deepEqual(calls,['가상 글']);
 assert.equal(await copyLearningText('가상 글',{clipboard:{writeText:async()=>{throw Error('denied');}}}),false);
 assert.equal(await copyLearningText('가상 글',{clipboard:{}}),false);
 calls.length=0;assert.equal(await copyLearningText('다른 글',{clipboard:{writeText:async text=>{calls.push(text);}},isCurrent:()=>false}),false);assert.deepEqual(calls,[]);
});
