import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {draftForm,emptyActivity,readDrafts,removeActivityDraft,saveActivityDraft} from '../next-app/lib/activities.ts';

const memberId='9900000000001';
const legacyId='00 990-0000000001';
const prefix='ts_rp_drafts_';
const context={memberId,name:'가상 교사',dept:'청년회',today:'2026-11-12',targets:[]};
const photo='data:image/jpeg;base64,AA==';

function testStorage(t,initial) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),values=new Map(initial);
  let quota=false;
  globalThis.localStorage={
    get length(){return values.size;},
    key:index=>[...values.keys()][index]??null,
    getItem:key=>values.get(key)??null,
    setItem(key,value){if(quota)throw Error('quota');values.set(key,value);},
  };
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;});
  return {values,setQuota:value=>{quota=value;}};
}

function oldDraft(id,targetName='가상 기존 초안') {
  return {id,at:'2026-11-12T01:00:00Z',name:targetName,item:'복음방',form:{
    date:context.today,roles:['교사'],items:['복음방'],activityItem:'복음방',
    targetName,todayWork:'가상 수업 기록',photos:[photo],rp:{lessons:[]},
  }};
}

test('앞자리 0과 하이픈이 남은 초안은 B에서 같은 계정으로 읽고 같은 ID도 원래 키로 구분한다',t=>{
  const rawKey=prefix+legacyId,key=prefix+memberId,otherKey=prefix+'9900000099999';
  const id='d123',raw=oldDraft(id),separate=oldDraft(id,'가상 별개 초안');
  const {values,setQuota}=testStorage(t,[
    [rawKey,JSON.stringify([raw])],[key,JSON.stringify([separate])],
    [otherKey,JSON.stringify([oldDraft(id,'다른 가상 계정')])],[prefix+'x'+memberId,JSON.stringify([oldDraft(id)])],
  ]);
  const original=new Map(values),drafts=readDrafts(memberId);
  assert.deepEqual(drafts.map(row=>row.storageKey).sort(),[key,rawKey].sort());
  assert.deepEqual(readDrafts(legacyId),drafts);
  assert.equal(readDrafts('00-0').length,0);
  assert.deepEqual(values,original);
  const selected=drafts.find(row=>row.storageKey===rawKey);
  const opened=draftForm(selected,context);
  assert.equal(opened.targetName,raw.name);
  assert.deepEqual(opened.photos,[photo]);
  opened.todayWork='가상 수업 기록 수정';

  const source=readFileSync(new URL('../next-app/components/activities/ActivityEditor.tsx',import.meta.url),'utf8');
  const handlers=source.slice(source.indexOf(' function saveDraft()'),source.indexOf(' async function photos('));
  let confirmed=false;
  const notices=[],errors=[];
  const ui=vm.createContext({context,f:opened,saveActivityDraft,removeActivityDraft,readDrafts,
    confirm:()=>confirmed,setDrafts(){},setNotice:value=>notices.push(value),
    setError:value=>errors.push(value),update:change=>change(opened),
  });
  vm.runInContext(stripTypeScriptTypes(handlers),ui);
  ui.removeDraft(selected);
  assert.deepEqual(values,original);
  setQuota(true);
  ui.saveDraft();
  assert.match(errors.at(-1),/공간/);
  assert.equal(opened.todayWork,'가상 수업 기록 수정');
  confirmed=true;
  ui.removeDraft(selected);
  assert.match(errors.at(-1),/공간/);
  assert.deepEqual(values,original);

  setQuota(false);
  ui.saveDraft();
  assert.match(notices.at(-1),/임시 저장했어요/);
  const edited=JSON.parse(values.get(rawKey))[0];
  assert.equal(edited.form.todayWork,'가상 수업 기록 수정');
  assert.deepEqual(edited.form.photos,[photo]);
  assert.throws(()=>removeActivityDraft(memberId,{draftId:id,draftStorageKey:otherKey}),/계정/);
  ui.removeDraft(selected);
  assert.equal(opened.draftId,null);
  assert.deepEqual(JSON.parse(values.get(rawKey)),[]);
  assert.equal(values.get(key),original.get(key));
  assert.equal(values.get(otherKey),original.get(otherKey));
});

test('새 초안은 정규화 키에 저장하고 30건 한도나 손상된 키 때문에 기존 초안을 삭제하지 않는다',t=>{
  const key=prefix+memberId,rawKey=prefix+legacyId,damagedKey=prefix+'000'+memberId;
  const existing=Array.from({length:30},(_,index)=>oldDraft('d'+index));
  const raw=JSON.stringify(existing);
  const {values}=testStorage(t,[[rawKey,raw],[damagedKey,'{broken']]);
  const form={...emptyActivity(context),targetName:'가상 신규 초안'};
  const saved=saveActivityDraft(legacyId,form);
  assert.equal(saved.draftStorageKey,key);
  assert.equal(readDrafts(memberId).length,31);
  assert.equal(values.get(rawKey),raw);
  values.set(key,raw);
  assert.throws(()=>saveActivityDraft(memberId,form),/30건/);
  assert.throws(()=>saveActivityDraft(memberId,{...form,draftId:'d0',draftStorageKey:damagedKey}));
  assert.equal(values.get(key),raw);
  assert.equal(values.get(rawKey),raw);
  assert.equal(values.get(damagedKey),'{broken');
  assert.equal(readDrafts(memberId).length,60);
});
