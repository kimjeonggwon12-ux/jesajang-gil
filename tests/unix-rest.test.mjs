import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import {unixRestFetch} from '../server/lib/unix-fetch.js';
import {reviewFetch,validateReviewEnvironment,checkReviewProbe} from '../server/lib/isolated-review.js';
async function fixture(work){
 const dir=await mkdtemp('/tmp/scj-rest-'),socket=dir+'/db.sock',received=[];
 const server=http.createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=Buffer.concat(chunks).toString();received.push({method:req.method,url:req.url,body});
  res.setHeader('Content-Type','application/json');
  if(req.url.startsWith('/count')){res.setHeader('Content-Range','0-6/7');res.end();}
  else if(req.url.startsWith('/duplicate')){res.writeHead(409);res.end(JSON.stringify({code:'23505',message:'duplicate'}));}
  else if(req.url.startsWith('/large'))res.end(JSON.stringify({value:'x'.repeat(100)}));
  else if(req.method==='PATCH'){res.writeHead(204);res.end();}
  else if(req.url==='/rpc/add')res.end(JSON.stringify({total:JSON.parse(body).p_value+1}));
  else res.end(JSON.stringify([{id:7,name:'검증 교사'}]));
 });
 await new Promise(resolve=>server.listen(socket,resolve));
 try{await work({socket,received,client:createClient('http://postgrest.internal','fake-key',{global:{fetch:unixRestFetch(socket,'http://postgrest.internal')},auth:{persistSession:false,autoRefreshToken:false}})});}
 finally{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
}
test('실제 Unix HTTP로 SDK 조회·필터·HEAD 개수·저장 204·RPC를 전달한다',async()=>fixture(async({client,received})=>{
 const rows=await client.from('teachers').select('id,name').eq('name','검증 교사');assert.equal(rows.data[0].name,'검증 교사');assert.ok(received[0].url.startsWith('/teachers?'));assert.ok(!received[0].url.includes('/rest/v1'));
 const count=await client.from('count').select('id',{head:true,count:'exact'});assert.equal(count.count,7);assert.equal(count.data,null);
 const saved=await client.from('teachers').update({name:'수정 교사'}).eq('id',7);assert.equal(saved.status,204);assert.equal(saved.error,null);assert.equal(JSON.parse(received[2].body).name,'수정 교사');
 const rpc=await client.rpc('add',{p_value:9});assert.deepEqual(rpc.data,{total:10});
 const conflict=await client.from('duplicate').insert({id:7});assert.equal(conflict.status,409);assert.equal(conflict.error.code,'23505');
}));
test('다른 출처·Storage 경로·취소·응답 한도는 전달하지 않거나 실패로 돌려준다',async()=>fixture(async({socket,received})=>{
 const fetch=unixRestFetch(socket,'http://postgrest.internal');
 await assert.rejects(()=>fetch('https://outside.invalid/rest/v1/teachers'));
 await assert.rejects(()=>fetch('http://postgrest.internal/storage/v1/object'));
 const controller=new AbortController();controller.abort();await assert.rejects(()=>fetch('http://postgrest.internal/rest/v1/teachers',{signal:controller.signal}),{name:'AbortError'});
 assert.equal(received.length,0);
 await assert.rejects(()=>unixRestFetch(socket,'http://postgrest.internal',{maxBytes:8})('http://postgrest.internal/rest/v1/large'),/크기 한도/);
}));
test('외부 발송은 모의 수신만 만들고 본문·토큰을 기록하지 않으며 다른 통신은 거절한다',async()=>{
 const events=[],fetch=reviewFetch(event=>events.push(event));
 const result=await (await fetch('https://api.telegram.org/botscj-review-secret/sendMessage',{method:'POST',body:JSON.stringify({text:'검증 본문'})})).json();
 assert.equal(result.ok,true);assert.equal(result.delivered,false);assert.ok(result.result.message_id>0);
 await assert.rejects(()=>fetch('https://external.invalid/path'));
 assert.equal(events.length,2);assert.equal(events[1].kind,'blocked');assert.ok(events.every(x=>x.delivered===false));assert.doesNotMatch(JSON.stringify(events),/scj-review-secret|검증 본문/);
});
test('검증 실행은 외부 인터페이스·운영 키·DB 표식 불일치를 거절한다',()=>{
 const env={SUPABASE_URL:'http://postgrest.internal',DATABASE_API_SOCKET:'/run/data-api/postgrest.sock',SCJ_REVIEW_RUN_ID:'a'.repeat(32),ATT_BOT_TOKEN:'scj-review-att'};
 validateReviewEnvironment(env,{lo:[{internal:true}]},'linux');
 assert.throws(()=>validateReviewEnvironment(env,{eth:[{internal:false}]},'linux'));
 assert.throws(()=>validateReviewEnvironment({...env,R2_ACCESS_KEY_ID:'bad'},{},'linux'));
 assert.throws(()=>validateReviewEnvironment({...env,ATT_BOT_TOKEN:'real-token'},{},'linux'));
 assert.throws(()=>validateReviewEnvironment({...env,DATABASE_API_URL:'https://data.invalid'},{},'linux'));
 assert.throws(()=>validateReviewEnvironment({...env,DATABASE_API_KEY:'dedicated-key'},{},'linux'));
 validateReviewEnvironment({...env,DATABASE_API_URL:'http://postgrest.internal',DATABASE_API_KEY:'scj-review-dedicated-key'},{lo:[{internal:true}]},'linux');
 assert.throws(()=>validateReviewEnvironment({...env,DATABASE_API_URL:'https://remote.invalid',DATABASE_API_KEY:'key'},{},'linux'));
 assert.throws(()=>checkReviewProbe({isolated:true,runId:'different',database:'teachers_app_verify_demo'},env.SCJ_REVIEW_RUN_ID));
 assert.throws(()=>checkReviewProbe({isolated:true,runId:env.SCJ_REVIEW_RUN_ID,database:'postgres'},env.SCJ_REVIEW_RUN_ID));
});
