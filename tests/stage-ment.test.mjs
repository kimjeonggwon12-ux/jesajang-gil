import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {stageMentIndex,searchStageMents,stageMentHref,STAGE_MENT_STEPS} from '../shared/stage-ment.mjs';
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
