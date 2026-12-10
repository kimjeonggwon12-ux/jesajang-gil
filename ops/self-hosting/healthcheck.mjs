// 컨테이너의 자기 상태만 확인한다. DB·외부 API·개인정보를 조회하지 않는다.
const base=process.env.NEXT_PUBLIC_APP_BASE_PATH||'';
if(base&&!/^\/[a-z][a-z0-9-]*(?:\/[a-z][a-z0-9-]*)*$/.test(base))process.exit(1);
try {
 const response=await fetch('http://127.0.0.1:3000'+base+'/_scj/health',{signal:AbortSignal.timeout(4000)});
 const body=await response.json();
 process.exit(response.ok&&body.ok===true&&body.application==='teachersquare'&&body.basePath===base?0:1);
}catch{process.exit(1);}
