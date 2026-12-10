// 고정 합성 DB만 사용한다. 현재 다른 가짜 업무 자료를 초기화하지 않는다.
import {before,test} from 'node:test';
import assert from 'node:assert/strict';
import {ids,PIN,sql,quote} from './helpers/local-db.mjs';
const A='http://127.0.0.1:58733',B='http://127.0.0.1:58734';
async function api(action,body={},token,base=B){const r=await fetch(base+'/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...body,...(token?{_tk:token}:{})})});return {status:r.status,body:await r.json()};}
async function ok(action,body,token,base=B){const r=await api(action,body,token,base);assert.equal(r.status,200,action);assert.ok(!r.body.error,r.body.error);return r.body;}
let member,admin,coach;
before(async()=>{
 sql('select 1'); // 별도 DB·포트·표식 검증. seed나 전체 삭제를 하지 않는다.
 [member,admin,coach]=await Promise.all([[ids.member,'테스트교사'],[ids.admin,'테스트교육'],[ids.coach,'테스트교관']].map(async([memberId,name])=>(await ok('verifyLogin',{memberId,name,dept:'청년회',pin:PIN})).token));
});
test('자료 조회는 A/B가 같고 일반 교사·교관은 관리 권한이 없다',async()=>{
 const a=await ok('getGospelItems',{},member,A),b=await ok('getGospelItems',{},member);
 assert.deepEqual(a,b);assert.equal(b.approver,false);assert.equal((await ok('getGospelItems',{},admin)).approver,true);
 assert.equal((await api('getGospelItems')).status,401);
 for(const token of [member,coach])for(const action of ['saveGospelItem','deleteGospelItem','gospelUploadUrl'])assert.ok((await api(action,{item:{lesson:1,kind:'ment',title:'[TEST] denied',body:'fake'}},token)).body.error);
});
test('멘트와 영상 자료를 저장·수정·소프트 삭제하고 다른 자료는 보존한다',async()=>{
 const unchanged=(await ok('getGospelItems',{},member)).items;
 const saved=[];
 try{
  for(const kind of ['ment','guide','video','rel']){
   const item={lesson:1,kind,title:'[TEST] isolated '+kind,body:'Synthetic material',...(['video','rel'].includes(kind)?{link:'https://youtu.be/FAKEVID0080'}:{})};
   const r=await ok('saveGospelItem',{item},admin);saved.push(r.itemId);
   assert.ok((await ok('getGospelItems',{},member,A)).items.some(v=>v.itemId===r.itemId&&v.title===item.title));
   await ok('saveGospelItem',{item:{...item,itemId:r.itemId,body:'Updated synthetic material'}},admin);
   assert.equal((await ok('getGospelItems',{},member)).items.find(v=>v.itemId===r.itemId).body,'Updated synthetic material');
  }
  assert.ok((await api('saveGospelItem',{item:{lesson:1,kind:'video',title:'[TEST] invalid',link:'javascript:alert(1)'}},admin)).body.error);
  assert.ok((await api('saveGospelItem',{item:{lesson:7,kind:'ment',title:'[TEST] invalid',body:'fake'}},admin)).body.error);
 }finally{for(const itemId of saved)await ok('deleteGospelItem',{itemId},admin);}
 const visible=await ok('getGospelItems',{},member);
 assert.deepEqual(visible.items,unchanged);
 for(const itemId of saved){assert.ok(!visible.items.some(v=>v.itemId===itemId));assert.equal(sql(`select status from gospel_items where item_id=${quote(itemId)}`),'삭제');}
});
test('비공개 파일의 업로드·실제 바이트·파일명·조회 권한과 삭제 뒤 차단을 확인한다',async()=>{
 const bytes=Buffer.from('Synthetic gospel material\nNo personal information.\n');
 const upload=await ok('gospelUploadUrl',{lesson:1,fileName:'synthetic-gospel.txt',size:bytes.length},admin);
 assert.ok(upload.put.startsWith(A+'/__local_image_fixture/private/gospel/L1/'));
 assert.equal((await fetch(upload.put,{method:'PUT',headers:upload.headers,body:bytes})).status,200);
 const created=await ok('saveGospelItem',{item:{lesson:1,kind:'ment',title:'[TEST] synthetic attachment',fileKey:upload.fileKey,fileName:upload.fileName}},admin);
 try{
  const item=(await ok('getGospelItems',{},member)).items.find(v=>v.itemId===created.itemId);
  assert.equal(item.fileSize,bytes.length);assert.equal(item.fileName,'synthetic-gospel.txt');assert.equal('fileKey' in item,false);
  const download=await ok('gospelFileUrl',{itemId:created.itemId},member,A);
  const response=await fetch(download.url);assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);assert.match(response.headers.get('content-disposition'),/synthetic-gospel\.txt/);
  assert.equal((await api('gospelFileUrl',{itemId:created.itemId})).status,401);
 }finally{await ok('deleteGospelItem',{itemId:created.itemId},admin);await fetch(upload.put,{method:'DELETE'});}
 assert.ok((await api('gospelFileUrl',{itemId:created.itemId},member)).body.error);
 assert.equal((await fetch(upload.put,{method:'HEAD'})).status,404);
});
