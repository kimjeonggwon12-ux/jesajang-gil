import {ORG_DEPTS} from './directory.ts';

const key='__teacherSquareStatusTools';
export type StatusToolsView={dept:string;month:string|null;scrollTop:number};

export function readStatusToolsView(state:Record<string,unknown>|null):StatusToolsView|null{
 const view=state?.[key] as Partial<StatusToolsView>|undefined;
 if(!view||!view.dept||!ORG_DEPTS.includes(view.dept)||(view.month!==null&&(typeof view.month!=='string'||(view.month!==''&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(view.month))))||
    typeof view.scrollTop!=='number'||!Number.isFinite(view.scrollTop)||view.scrollTop<0)return null;
 return {dept:view.dept,month:view.month,scrollTop:view.scrollTop};
}

// 브라우저 뒤로에 쓰는 화면 선택값만 보관한다. 명단, 집계 결과와 로그인 정보는 보관하지 않는다.
export function rememberStatusToolsView(state:Record<string,unknown>|null,{dept,month,scrollTop}:StatusToolsView){
 return {...state,[key]:{dept,month,scrollTop}};
}
