// Next.js의 현황 도구 → 명단 이동 경계. 인증·화면 배정과 무관하다.
export const isStatusToolsDirectory=(path,query=new URLSearchParams())=>path==='/members'&&query.get('from')==='status-tools'&&query.get('view')==='directory'&&!!query.get('dept')?.trim();
