// 현재 기기의 클립보드만 쓴다. 서버·저장소·기록·외부 발송은 사용하지 않는다.
/** @param {string} text @param {{clipboard?:{writeText?:(text:string)=>Promise<void>},isCurrent?:()=>boolean}} [options] */
export async function copyLearningText(text,{clipboard=globalThis.navigator?.clipboard,isCurrent=()=>true}={}){
 if(!isCurrent())return false;
 try{if(clipboard?.writeText){await clipboard.writeText(text);return true;}}catch{}
 // 구형 복사 명령은 성공 반환만으로 실제 복사를 보장할 수 없어 직접 선택 경로를 쓴다.
 return false;
}
