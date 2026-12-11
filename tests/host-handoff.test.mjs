import test from 'node:test';
import assert from 'node:assert/strict';
import {collectHostHandoff,sanitizeHandoff,applyHostHandoff,handoffPath,handoffHtml} from '../shared/host-handoff.mjs';
function store(initial={}){const m=new Map(Object.entries(initial));return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),values:()=>Object.fromEntries(m)};}
test('출처 변경은 로그인/PIN 기억·사진 임시저장·학습 진행·QR 해시를 잇고 다른 프로그램 자료는 옮기지 않는다',()=>{
 const rows=[{id:'a',at:'2026-12-11',form:{roles:['교사'],rp:{},photos:['data:image/png;base64,fictional']}}],old=store({pd_tk_v1:'fictional-token',podo_member:'{"memberId":"9991"}',podo_pin:'{"id":"9991","ver":"fake","pin":"do-not-copy"}',gs_prog:'{"1":{"done":true}}',ts_rp_drafts_9991:JSON.stringify(rows),unrelated:'keep'}),tab=store({['ts-coach-summary:'+'a'.repeat(64)]:'unknown'}),next=store(),nextTab=store();
 const p=collectHostHandoff(old,tab,'/app.html?meeting=fictional#attend=MT123');assert.equal(p.path,'/app.html?meeting=fictional#attend=MT123');assert.ok(!JSON.stringify(p).includes('do-not-copy'));applyHostHandoff(p,next,nextTab);
 assert.equal(next.getItem('/teachers:pd_tk_v1'),'fictional-token');assert.deepEqual(JSON.parse(next.getItem('/teachers:ts_rp_drafts_9991')),rows);assert.equal(next.getItem('/teachers:unrelated'),null);assert.equal(old.getItem('unrelated'),'keep');assert.equal(old.getItem('pd_tk_v1'),'fictional-token');assert.equal(nextTab.getItem('/teachers:ts-coach-summary:'+'a'.repeat(64)),'unknown');
});
test('이미 새 출처에 있는 로그인과 다른 초안은 유지하고 충돌한 같은 초안도 함께 보존하며 재전달은 중복되지 않는다',()=>{
 const existing={id:'a',form:{roles:[],rp:{},note:'new'}},incoming={id:'a',form:{roles:[],rp:{},note:'old'}},dest=store({'/teachers:pd_tk_v1':'new-session','/teachers:ts_rp_drafts_9991':JSON.stringify([existing]),'/other:draft':'keep'}),p=sanitizeHandoff({version:1,path:'/rooms?target=fake',local:[['pd_tk_v1','old-session'],['ts_rp_drafts_9991',JSON.stringify([incoming])]],session:[]});
 applyHostHandoff(p,dest,store());applyHostHandoff(p,dest,store());assert.equal(dest.getItem('/teachers:pd_tk_v1'),'new-session');const rows=JSON.parse(dest.getItem('/teachers:ts_rp_drafts_9991'));assert.equal(rows.length,2);assert.equal(rows[0].form.note,'new');assert.equal(rows[1].form.note,'old');assert.equal(dest.getItem('/other:draft'),'keep');
});
test('저장 공간 실패는 새 출처 변경도 되돌리고 외부 경로·알 수 없는 저장 키·HTML 주입을 거절한다',()=>{
 const dest=store(),set=dest.setItem;dest.setItem=(k,v)=>{if(k.endsWith('gs_prog'))throw Error('quota');return set(k,v)};const p={version:1,path:'/activities',local:[['pd_tk_v1','fake'],['gs_prog','{}']],session:[]};assert.throws(()=>applyHostHandoff(p,dest,store()));assert.deepEqual(dest.values(),{});
 for(const path of ['https://evil.invalid','//evil.invalid','/\\evil','/a\nb'])assert.throws(()=>handoffPath(path));assert.throws(()=>sanitizeHandoff({...p,local:[['other-app:secret','x']]}));assert.throws(()=>sanitizeHandoff({...p,local:[['podo_pin','"123456"']]}));
 const html=handoffHtml({...p,local:[['pd_tk_v1','</script><script>bad()</script>']]},'fake');assert.ok(!html.includes('</script><script>bad'));assert.ok(html.includes('location.replace("/teachers/activities")'));
});
