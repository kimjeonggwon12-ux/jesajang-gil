export default function ClassicFeedbackText({text}:{text:string}){return <>{text.split('\n').map((line,index)=>{
 const cls=/^\s*###\s/.test(line)?'gl-h3':/^\s*##\s/.test(line)?'gl-h2':/^\s*[-*•]\s/.test(line)?'gl-li':'gl-p';
 const content=line.replace(/^\s*(?:###?\s|[-*•]\s)/,'');
 return line.trim()?<div key={index} className={cls}>{content.split(/(\*\*.+?\*\*)/g).map((part,i)=>part.startsWith('**')&&part.endsWith('**')?<b key={i}>{part.slice(2,-2)}</b>:part)}</div>:null;
 })}</>;}
