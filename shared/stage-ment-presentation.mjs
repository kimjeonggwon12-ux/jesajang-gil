// 화면·복사 표시만 바꾼다. 원문·검색 분류 값·기존 주소의 번호는 보존한다.
export const stageMentAudienceLabel=value=>value==='성경적 교훈'?'성경':value;
export const stageMentRoomNumber=id=>Number(id)>=1&&Number(id)<=7?String(id).padStart(2,'0'):'#';
export const stageMentRoomTitle=(id,title)=>id==='8'?'난해질문 상담':title;

/** @typedef {{text:string,bold?:boolean,mark?:boolean}} Run */
/** @typedef {{speaker:string,runs:Run[],source:Run[],quoted:boolean}} DialoguePart */
/** @param {Run[]} runs */
function sliceRuns(runs,start,end){
 let offset=0;
 return runs.flatMap(run=>{const from=Math.max(0,start-offset),to=Math.min(run.text.length,end-offset);offset+=run.text.length;return to>from?[{...run,text:run.text.slice(from,to)}]:[];});
}
/**
 * PDF의 상황극/문답에서만 발화 표식을 분리한다. 일반 글 속 '교사/수강생'은 건드리지 않는다.
 * source는 원문 구간 전체이며 runs는 발화 내용이다. 강조 구간도 원래 오프셋으로 나눈다.
 * @param {Run[]} runs
 * @param {string} kind
 * @returns {DialoguePart[]}
 */
export function stageMentDialogue(runs,kind){
 const text=runs.map(r=>r.text).join(''),plain={speaker:'',runs,source:runs,quoted:false};
 if(!['문답','상황극'].includes(kind))return [plain];
 const markers=[...text.matchAll(/(교[ \t]+사|교사|수[ \t]*강[ \t]*생)(?:[ \t]*[:：][ \t]*|[ \t]+)/gu)].filter(m=>{
  const prefix=text.slice(0,m.index),before=prefix.trimEnd();
  // 발화 내용 안에 인용된 '수강생 여러분'을 새 발화자로 오인하지 않는다.
  if((prefix.match(/“/g)?.length||0)>(prefix.match(/”/g)?.length||0)||(prefix.match(/"/g)?.length||0)%2)return false;
  return !before||/[\r\n][ \t]*$/.test(prefix)||/[.!?。！？…)”’"']$/.test(before);
 });
 if(!markers.length)return [plain];
 const parts=[];
 if(markers[0].index>0){const prefix=sliceRuns(runs,0,markers[0].index);parts.push({...plain,runs:prefix,source:prefix});}
 for(let i=0;i<markers.length;i++){
  const match=markers[i],end=markers[i+1]?.index??text.length,start=match.index+match[0].length;
  const speech=text.slice(start,end),leading=speech.length-speech.trimStart().length,trailing=speech.length-speech.trimEnd().length;
  const body=sliceRuns(runs,start+leading,end-trailing),trimmed=speech.trim();
  const quoted=[['“','”'],['"','"'],['‘','’'],["'","'"]].some(([a,b])=>trimmed.startsWith(a)&&trimmed.endsWith(b)&&trimmed.length>=2);
  parts.push({speaker:match[1].replace(/[ \t]/g,''),runs:body,source:sliceRuns(runs,match.index,end),quoted});
 }
 return parts;
}

/** 권한 확인 후 읽은 한 글을 태그/문단/발화별 줄바꿈이 있는 일반 텍스트로 만든다. */
export function stageMentCopyText(entry){
 const sections=entry.stages.map(step=>{
  const text=step.paragraphs.flatMap(runs=>stageMentDialogue(runs,entry.kind).map(part=>{
   const body=part.runs.map(run=>run.text).join('').replace(/\r\n?/g,'\n').trim();
   return part.speaker?`${part.speaker}: ${part.quoted?body:'“'+body+'”'}`:body;
  })).filter(Boolean).join('\n\n');
  return `[${step.key}]\n${text}`;
 });
 if(entry.references.length)sections.push('[말씀 근거]\n'+entry.references.join('\n'));
 return [`${entry.id} ${entry.title}`,...sections].join('\n\n');
}
