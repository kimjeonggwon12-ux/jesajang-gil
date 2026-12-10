import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../server/actions/activities.js',import.meta.url),'utf8');
const body=source.slice(source.indexOf('async function getMyActivityPage('),source.indexOf('async function getMyActivity('));
function harness(rows=[{id:11,submitted_at:'2026-11-15',sequence:2},{id:12,submitted_at:'2026-11-14',sequence:1}]){
 const calls=[];
 const database={
  rpc:(name,args)=>{calls.push({name,args});return {rows,total:rows.length};},
  from:table=>{
   const call={table};calls.push(call);
   const chain={
    select:columns=>{call.columns=columns;return chain;},
    eq:(column,value)=>{call.owner={column,value};return chain;},
    in:(column,ids)=>{
      call.ids={column,ids};
      return [
        {id:11,tg_posts:[{kind:'post',chatId:'private',messageId:1}],photos:['private-photo-one','private-photo-two']},
        {id:12,tg_posts:[{kind:'feedback'}],photos:null},
      ];
    }
   };
   return chain;
  }
 };
 const fn=vm.runInNewContext(body+';getMyActivityPage',{requireActor:()=>({nid:'owner-1'}),db:()=>database,run:async v=>v,fmtTs:v=>v,toActivityRow:v=>v,AccessError:Error});
 return {fn,calls};
}
test('현재 계정·현재 페이지만 조회해 보고 여부와 사진 개수를 표시하고 식별자와 원본 주소는 숨긴다',async()=>{
 const {fn,calls}=harness();const result=await fn({cards:true,reportStatus:true,limit:20});
 assert.deepEqual(Array.from(result.rows,r=>r.reported),[true,false]);
 assert.deepEqual(Array.from(result.rows,r=>r.photoCount),[2,0]);
 assert.equal(calls.length,2);assert.equal(calls[0].args.p_nid,'owner-1');
 assert.deepEqual(calls[1].owner,{column:'nid',value:'owner-1'});
 assert.deepEqual(Array.from(calls[1].ids.ids),[11,12]);
 assert.deepEqual(calls[1].columns.split(',').map(field=>field.trim()),['id','tg_posts','photos:report->photos']);
 assert.ok(result.rows.every(row=>!('tg_posts' in row)&&!('tgPosts' in row)&&!('reportText' in row)&&!('photos' in row)));
 assert.ok(!JSON.stringify(result).includes('private'));
});
test('기존 카드·원문 조회와 빈 페이지는 표시용 추가 조회를 만들지 않는다',async()=>{
 for(const [input,rows] of [[{cards:true},undefined],[{reportStatus:true},undefined],[{cards:true,reportStatus:true},[]]]){
  const {fn,calls}=harness(rows);const result=await fn(input);assert.equal(calls.length,1);
  if(input.cards&&!input.reportStatus)assert.ok(result.rows.every(row=>!('reported' in row)));
 }
});

test('같은 날 재보고의 빈 사진 목록은 기존 첨부를 유지하고 기록 수정에서는 전체 삭제를 허용한다',async()=>{
 const owner='fake-owner',previousPhoto='old synthetic photo',newPhoto='new synthetic photo';
 const old={id:17,nid:owner,submitted_at:'2026-12-10 10:00:00',report:{lesson:'가상 과목',photos:[previousPhoto]}};
 let saved;
 const pieces=[['async function withPhotos(', 'function logActivitySaveFailure('], ['async function submitActivity(', 'async function autoReport('], ['async function updateActivity(', 'async function postActivityReport(']];
 const functions=pieces.map(([start,end])=>source.slice(source.indexOf(start),source.indexOf(end))).join('\n');
 const {submitActivity,updateActivity}=vm.runInNewContext(`${functions}\n;({submitActivity,updateActivity})`,{
  activityFields:({report})=>({report}),sameDayActivity:async()=>old,myActivity:async()=>old,
  str:v=>v,fmtTs:v=>v,kstDateTime:()=>old.submitted_at,run:async value=>value,
  db:()=>({from:()=>({update:fields=>{saved=fields;return {eq:()=>true};}})}),
  storeImage:async value=>value,autoReport:async()=>({reported:false}),
 });
 const body={memberId:owner,id:old.id,report:{lesson:'가상 과목'}};
 for(const [photos,expected] of [[[],[previousPhoto]],[undefined,[previousPhoto]],[[newPhoto],[newPhoto]]]){
  const result=await submitActivity({...body,photos});
  assert.equal(result.id,old.id);
  assert.equal(result.merged,true);
  assert.deepEqual(Array.from(saved.report.photos),expected);
 }
 assert.equal((await updateActivity({...body,photos:[]})).ok,true);
 assert.deepEqual(Array.from(saved.report.photos),[]);
});
