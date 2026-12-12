// 실제 식별값은 서버 비공개 설정에만 둔다. 계정·업무 DB·권한 목록을 다시 만들지 않는다.
export function privatePolicy(){
 const raw=process.env.TEACHERSQUARE_PRIVATE_POLICY;
 if(!raw){if(process.env.VERCEL_ENV)throw Error('운영 비공개 정책을 확인해 주세요.');return {};}
 let value;try{value=JSON.parse(raw);}catch{throw Error('비공개 정책 형식을 확인해 주세요.');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('비공개 정책 형식을 확인해 주세요.');
 for(const key of ['educationCreatorNids','hiddenAuthorNids'])if(!Array.isArray(value[key])||value[key].some(id=>typeof id!=='string'||!/^\d{8,40}$/.test(id)))throw Error('비공개 정책 대상을 확인해 주세요.');
 if(value.coOwnerNids!==undefined&&(!Array.isArray(value.coOwnerNids)||value.coOwnerNids.some(id=>typeof id!=='string'||!/^\d{8,40}$/.test(id))))throw Error('비공개 정책 대상을 확인해 주세요.');
 if(typeof value.dailyBreadChatId!=='string'||!/^-[1-9]\d{5,30}$/.test(value.dailyBreadChatId))throw Error('보고방 비공개 설정을 확인해 주세요.');
 return value;
}
export const privatePolicyIds=key=>privatePolicy()[key]||[];
export const privateBreadChatId=()=>privatePolicy().dailyBreadChatId||'';
