import {requireActor,AccessError} from '../lib/request-context.js';
import {loadStageMentBook} from '../lib/stage-ment-content.js';
import {stageMentIndex,searchStageMents,STAGE_MENT_KINDS,STAGE_MENT_AUDIENCES} from '../../shared/stage-ment.mjs';

async function bookForTeacher(){
 const actor=requireActor();if(actor.eduOnly||(!actor.teacher&&!actor.admins?.length))throw new AccessError('교사명단에 있는 교사와 관리자만 볼 수 있어요.');
 try{return await loadStageMentBook();}catch{throw new AccessError('단계향상멘트 자료를 불러오지 못했어요. 다시 확인해 주세요.',503);}
}
async function getStageMentIndex(){return stageMentIndex(await bookForTeacher());}
async function getStageMentEntries(body){
 const book=await bookForTeacher(),id=String(body.sectionId||'');
 if(!/^[1-8]-[1-9]\d?$/.test(id))throw new AccessError('소분류를 확인해 주세요.',400);
 const chapter=book.chapters.find(c=>c.id===id.split('-')[0]),section=chapter?.sections.find(s=>s.id===id);
 if(!section)throw new AccessError('소분류를 찾을 수 없어요.',404);
 return {version:book.source.sha256,sectionId:section.id,entries:section.entries};
}
async function getStageMentSearch(body){
 const book=await bookForTeacher(),query=typeof body.query==='string'?body.query.trim():'',chapter=String(body.chapter||''),kind=String(body.kind||''),audience=String(body.audience||'');
 const offset=Number(body.offset??0),limit=Number(body.limit??30);
 if(body.query!==undefined&&typeof body.query!=='string')throw new AccessError('검색어를 확인해 주세요.',400);
 if(query.length>100||(chapter&&!/^[1-8]$/.test(chapter))||(kind&&!STAGE_MENT_KINDS.includes(kind))||(audience&&!STAGE_MENT_AUDIENCES.includes(audience))||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>50)throw new AccessError('검색 조건을 확인해 주세요.',400);
 return searchStageMents(book,{query,chapter,kind,audience,offset,limit});
}
export default {getStageMentIndex,getStageMentEntries,getStageMentSearch};
