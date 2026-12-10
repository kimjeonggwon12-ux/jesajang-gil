# Next.js 작업 지침
루트 AGENTS.md와 docs/handoff/START_HERE.md 및 최신 전환 기록을 먼저 읽는다.
- 전체 사용자가 Next.js를 사용한다. A 사이트·배정·HTML 업무 파일을 재도입하지 않는다. 옛 주소의 Next.js 호환과 기존 디자인/업무는 유지한다.
- 기능 추가·수정·삭제는 React/Next.js 화면과 공통 서버에서만 진행한다. `legacy` 이름이 있는 Next.js 호환 화면도 현재 서비스이므로 기능·링크를 확인해 다룬다.
- 자체 호스팅을 준비하므로 실행 환경/플랫폼 연동은 서버 경계에 두고 의존성을 `docs/handoff/SELF_HOSTING.md`에 기록한다. 현 작업에서 호스팅·도메인·DB를 이전하지 않는다.
- app/api/route.ts → api/index.js → 공통 server/의 인증·권한·DB 계약을 보존한다. 서버/DB 키를 브라우저로 보내지 않는다.
- 명단/통계 전체 조회와 상담·서류 담당 범위를 구분한다. 개인 자료를 공용 캐시에 저장하지 않는다.
- 계정 전환 뒤 늦은 응답을 버리고 쓰기를 자동 재시도하지 않는다. 임시저장/로그인/PIN 기억 저장소를 초기화하지 않는다.
- public은 생성물이다. prepare-next-legacy.mjs의 명시 허용 자료만 복사한다. 서비스워커와 manifest 앱 ID·scope, 기존 QR/초대 경로를 유지한다.
- 기능·권한별 결과 화면/실패 복구를 검증하고 실제 PWA와 브라우저 모의를 구분한다.
- Node 24.x로 check:handoff, test:handoff, build:handoff를 실행한다. 운영 배포는 공동 배포 절차와 사용자 요청 범위에 따른다.
