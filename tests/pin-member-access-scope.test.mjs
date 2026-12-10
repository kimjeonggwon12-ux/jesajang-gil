import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import * as fake from './helpers/fake-db.mjs';

globalThis.fetch=async()=>{throw Error('외부 통신 차단');};
mock.module('../server/lib/db.js',{exports:{db:fake.db,run:fake.run,selectAll:fake.selectAll,isDuplicate:fake.isDuplicate}});
const {default:roster}=await import('../server/actions/roster.js');
const {withActor}=await import('../server/lib/request-context.js');
const E='9900000000123';

test('권한 판정이 같아도 교관 지역·겸직·교육 위임 변화는 인증된 화면 범위만 무효화한다',async t=>{
  const originalKey=process.env.AUTH_SIGNING_KEY;
  process.env.AUTH_SIGNING_KEY='isolated-fake-app-scope-key-v1-test';
  t.after(()=>{if(originalKey===undefined)delete process.env.AUTH_SIGNING_KEY;else process.env.AUTH_SIGNING_KEY=originalKey;});
  fake.reset({
    teachers:[{nid:E,member_id:E,name:'가상 교관',dept:'청년회',position:'',note:''}],
    education_delegations:[{nid:E,scope_type:'cohort',scope_id:'SYNTH-COHORT',permissions:['exams'],revoked:false}],
  });
  const primary={dept:'청년회',region:'1지역',position:'복음방 교관',name:'가상 교관'};
  const secondary={dept:'장년회',region:'3지역',district:'가상 구역',position:'지역장'};
  const tertiary={dept:'부녀회',region:'2지역',position:'복음방 교관'};
  const teacher={...fake.rows.teachers[0],region:'1지역'};
  const grant={...fake.rows.education_delegations[0],permissions:['exams','reports']};
  const series={...grant,scope_type:'series',scope_id:'SYNTH-SERIES',permissions:['attendance']};
  fake.rows.education_delegations=[grant,series];
  const read=async(admins)=>withActor({nid:E,memberId:E,teacher,admins},()=>roster.checkAdmin({memberId:E}));
  const initial=await read([primary,secondary,tertiary]);
  assert.match(initial.scopeRevision,/^[\w-]{43}$/);
  assert.equal(initial.permissions.canManageCourses,true);
  assert.equal((await read([primary,tertiary,secondary])).scopeRevision,initial.scopeRevision);
  fake.rows.education_delegations=[series,{...grant,permissions:['reports','exams']}];
  assert.equal((await read([primary,secondary,tertiary])).scopeRevision,initial.scopeRevision);
  const onlyRegion=await read([{...primary,region:'4지역'},secondary,tertiary]);
  const extraAssignment=await read([primary,{...secondary,district:'다른 가상 구역'},tertiary]);
  fake.rows.education_delegations=[grant,{...series,scope_id:'SYNTH-SERIES-2'}];
  const movedDelegation=await read([primary,secondary,tertiary]);
  fake.rows.education_delegations=[series,{...grant,permissions:['attendance','reports']}];
  const changedTask=await read([primary,secondary,tertiary]);
  for(const {scopeRevision,...access} of [onlyRegion,extraAssignment,movedDelegation,changedTask]){
    assert.notEqual(scopeRevision,initial.scopeRevision);
    assert.deepEqual(access,Object.fromEntries(Object.entries(initial).filter(([key])=>key!=='scopeRevision')));
  }
  assert.ok(fake.calls.every(call=>call.table==='education_delegations'&&call.operation==='read'));
  fake.faults.add('education_delegations');
  const unavailable=await read([primary,secondary,tertiary]);
  assert.equal(unavailable.isAdmin,true);
  assert.equal(unavailable.permissions.canManageCourses,false);
  assert.equal(unavailable.scopeRevision,undefined);
});
