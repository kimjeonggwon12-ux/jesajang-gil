import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privatePolicy,privatePolicyIds,privateBreadChatId} from '../server/lib/private-policy.js';
test('비공개 정책은 기존 대상을 그대로 읽고 잘못되거나 빠진 운영 설정은 거절한다',()=>{
 const before=process.env.TEACHERSQUARE_PRIVATE_POLICY,env=process.env.VERCEL_ENV;
 try{
  const policy={educationCreatorNids:['99000000001','99000000002'],hiddenAuthorNids:['99000000003'],dailyBreadChatId:'-9900000000001'};
  process.env.TEACHERSQUARE_PRIVATE_POLICY=JSON.stringify(policy);assert.deepEqual(privatePolicy(),policy);assert.deepEqual(privatePolicyIds('educationCreatorNids'),policy.educationCreatorNids);assert.equal(privateBreadChatId(),policy.dailyBreadChatId);
  process.env.TEACHERSQUARE_PRIVATE_POLICY=JSON.stringify({...policy,coOwnerNids:['99000000004']});assert.deepEqual(privatePolicyIds('coOwnerNids'),['99000000004']);
  process.env.TEACHERSQUARE_PRIVATE_POLICY=JSON.stringify({...policy,coOwnerNids:'99000000004'});assert.throws(privatePolicy,/정책/);
  process.env.TEACHERSQUARE_PRIVATE_POLICY='broken';assert.throws(privatePolicy,/정책/);
  delete process.env.TEACHERSQUARE_PRIVATE_POLICY;process.env.VERCEL_ENV='production';assert.throws(privatePolicy,/정책/);
  delete process.env.VERCEL_ENV;assert.deepEqual(privatePolicy(),{});
 }finally{if(before===undefined)delete process.env.TEACHERSQUARE_PRIVATE_POLICY;else process.env.TEACHERSQUARE_PRIVATE_POLICY=before;if(env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=env;}
});
