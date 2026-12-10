export type ReportRoom={key:string;chatId:string;title:string;active:boolean;at:string};
export type RoomDirectory={revision:string;specials?:{key:string;title:string}[];rooms:ReportRoom[];edus:{key:string;title:string}[];depts:{dept:string;n:number;regions:{region:string;n:number}[]}[]};
export type RoomChange={op:'set'|'off';key:string;dept:string;region:string;chatId:string;label:string;line?:string};
export function matchReportRegion(token:string,regions:string[]){
 const t=token.trim();
 if(regions.includes(t))return t;
 const n=t.match(/^0*(\d+)(지역)?$/)?.[1];
 const found=regions.filter(r=>n?r.match(/^0*(\d+)지역$/)?.[1]===n:r.includes(t)||t.includes(r));
 return found.length===1?found[0]:'';
}
export function parseReportRooms(text:string,dept:string,regions:string[]){
 const rows:RoomChange[]=[],problems:string[]=[],seen=new Set<string>();
 for(const [i,raw]of text.split('\n').entries()){
  const line=raw.trim();
  if(!line||line===dept)continue;
  const m=line.match(/^(.+?)\s+(-\d+)$/);
  const prefix=`${i+1}행: ${line} — `;
  if(!m){problems.push(prefix+'"지역 방번호" 모양이 아니에요.');continue;}
  const region=matchReportRegion(m[1],regions);
  if(!region){problems.push(prefix+'지역이 없거나 여러 곳과 겹쳐요.');continue;}
  if(seen.has(region)){problems.push(prefix+'같은 지역이 중복돼요.');continue;}
  seen.add(region);
  rows.push({op:'set',key:dept+'/'+region,dept,region,chatId:m[2],label:dept+' '+region,line:raw});
 }
 if(!rows.length&&!problems.length)problems.push('연결할 방을 입력해 주세요.');
 return{rows,problems};
}
