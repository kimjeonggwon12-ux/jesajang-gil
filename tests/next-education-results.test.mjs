import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {educationWorkbook,scoreResults} from '../next-app/lib/education-results.ts';
const row=(seq,name,scores)=>({seq,name,memberId:'가짜-'+seq,church:'가짜 교회',attended:2,held:3,submitted:1,expected:2,perAssign:[1],scores,attend:['출석','10분 지각',null],daily:['과제','', '']});
const data={cohort:{title:'가짜 교육'},dates:['2026-11-10','2026-11-11','2026-11-12'],classDates:['2026-11-10','2026-11-11'],assignments:[{title:'가짜 과제'}],exams:[{date:'2026-11-11',subject:'A'},{date:'2026-11-10',subject:'B'},{date:'2026-11-11',subject:'C'}],rows:[row(2,'가짜 둘',[100,80,null]),row(1,'가짜 하나',[90,null,90]),row(3,'가짜 영점',[0,null,null]),row(4,'가짜 미응시',[null,null,null])],absences:[{date:'2026-11-11',church:'가짜 교회',name:'가짜 둘',type:'지각',text:'10분 지각',missed:'가짜 수업'}],submissions:[{workDate:'2026-11-10',title:'가짜 과제',church:'가짜 교회',name:'가짜 둘',at:'2026-11-10 09:00',late:true,source:'telegram',content:'<script>가짜 내용</script>\n=SUM(1,2)'}]};
test('시험 순위는 동점 1·1·3, 미응시 제외·0점 포함, 전체 평균을 유지한다',()=>{const r=scoreResults(data);assert.deepEqual(r.rows.map(x=>[x.student.name,x.rank,x.average]),[['가짜 하나',1,90],['가짜 둘',1,90],['가짜 영점',3,0],['가짜 미응시',null,null]]);assert.equal(r.average,72);assert.equal(r.taken,5);assert.deepEqual(r.columns.map(c=>c.index),[1,0,2]);assert.deepEqual(data.rows.map(r=>r.seq),[2,1,3,4]);});
test('6개 엑셀 시트는 기존 HTML의 실제 생성 함수와 셀 단위로 동일하다',async()=>{
 const html=readFileSync(new URL('../app.html',import.meta.url),'utf8');
 const start=html.indexOf('async function excel(btn)',html.indexOf('const cohortAdm ='));
 const excel=html.slice(start,html.indexOf('const loadXlsx =',start));
 const mask=html.match(/^\s*const visibleStudentId = .*;$/m);
 assert.ok(mask&&start>=0);
 const sample=structuredClone(data);
 sample.rows[0].memberId='r_protectedReference';
 const ctx=vm.createContext({
  loadSheet:async()=>sample,loadXlsx:async()=>{},todayStr:()=> '2026-11-12',
  mmdd:d=>d.slice(5).replace('-','/'),wdOf:d=>'일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()],
  examLabel:e=>e.date.slice(5).replace('-','/')+' '+e.subject,toast:message=>{throw Error(message);},
  XLSX:{utils:{book_new:()=>[],aoa_to_sheet:x=>x,book_append_sheet:(b,rows,name)=>b.push({name,rows})},writeFile:b=>{ctx.result=b;}},
 });
 vm.runInContext(mask[0]+'\n'+excel,ctx);
 await ctx.excel();
 const htmlBook=JSON.parse(JSON.stringify(ctx.result));
 assert.equal(htmlBook[0].rows[4][3],'보호됨');
 assert.deepEqual(educationWorkbook(sample,'2026-11-12'),htmlBook);
});
test('교육 엑셀은 숨긴 식별자를 재구성하지 않고 전체 행과 원문 문자열을 보존한다',async()=>{const s=structuredClone(data);s.rows[0].memberId='r_protectedReference';const sheets=educationWorkbook(s,'2026-11-12');assert.equal(sheets[0].rows[4][3],'보호됨');assert.equal(sheets[0].rows.length,8);const XLSX=await import('../next-app/node_modules/xlsx/xlsx.mjs');const ws=XLSX.utils.aoa_to_sheet(sheets[5].rows);const cell=ws.H5;assert.equal(cell.t,'s');assert.equal(cell.v,data.submissions[0].content);assert.equal(cell.f,undefined);});
