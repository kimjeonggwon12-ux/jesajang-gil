// 전체 Next.js 전환: 이전 배정·환경·개인 쿠키로 A를 되살리지 않는다.
// 배정 이력은 DB에 보존하며 이 모듈에서는 조회/변경하지 않는다.
import {AccessError} from './request-context.js';
export const pilotEnabled=()=>false;
export const canManagePilot=()=>false;
export const isPilotOperator=()=>false;
export async function pilotSite(){return {site:'B',enabled:false,retired:true};}
async function getPilotAdmin(){return {retired:true,site:'B',routingEnabled:false};}
async function savePilotAdmin(){throw new AccessError('전체 사용자 전환이 완료되어 접속 배정을 변경할 수 없어요.',409);}
export default {getPilotAdmin,savePilotAdmin};
