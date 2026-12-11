// 표시/색인만 담당한다. 실제 교재 원문은 인증된 서버에서 받는다.
export const STAGE_MENT_STEPS=['열기','핵심','근거','결단'];
export const STAGE_MENT_KINDS=['멘트','말씀','예화','상황극','문답'];
export const STAGE_MENT_AUDIENCES=['무신앙','신앙인','성경적 교훈'];
export const stageMentText=paragraphs=>paragraphs.map(runs=>runs.map(run=>run.text).join('')).join('\n\n');
export function stageMentHref(values={}){
 const query=new URLSearchParams({view:'stage'});
 for(const key of ['room','section','entry','manual','toc','q','kind','audience','scope','offset'])if(values[key]!==undefined&&values[key]!==null&&values[key]!=='')query.set(key,String(values[key]));
 return '/library?'+query;
}
export function stageMentIndex(book){
 return {version:book.source.sha256,source:book.source,stats:book.stats,art:book.art,manual:book.manual,
  chapters:book.chapters.map(chapter=>({...chapter,sections:chapter.sections.map(section=>({...section,entries:section.entries.map(({id,title,audience,kind,context,sourcePages})=>({id,title,audience,kind,context,sourcePages}))}))}))};
}
const normalized=value=>String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('ko');
const searchCache=new WeakMap();
export function searchStageMents(book,{query='',chapter='',kind='',audience='',offset=0,limit=30}={}){
 let indexed=searchCache.get(book);
 if(!indexed){indexed=book.chapters.flatMap(c=>c.sections.flatMap(s=>s.entries.map(entry=>({entry,chapter:c,section:s,
  text:normalized([entry.id,entry.title,entry.context,entry.kind,entry.audience,...entry.stages.map(step=>stageMentText(step.paragraphs)),...entry.references].join(' '))}))));searchCache.set(book,indexed);}
 let needle=normalized(query);const id=needle.match(/^([1-8])\s*-\s*(\d{1,3})$/);if(id)needle=id[1]+'-'+id[2].padStart(3,'0');
 const terms=needle.split(' ').filter(Boolean),matched=indexed.filter(row=>(!chapter||row.chapter.id===chapter)&&(!kind||row.entry.kind===kind)&&(!audience||row.entry.audience===audience)&&terms.every(term=>row.text.includes(term)));
 return {total:matched.length,offset,limit,rows:matched.slice(offset,offset+limit).map(({entry,chapter,section})=>({
  id:entry.id,title:entry.title,kind:entry.kind,audience:entry.audience,chapter:chapter.id,chapterTitle:chapter.title,
  section:section.id,sectionTitle:section.title,preview:stageMentText(entry.stages[0].paragraphs).slice(0,145)}))};
}
