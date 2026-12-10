# Next.js 작업 지침
루트 AGENTS.md와 docs/handoff/START_HERE.md 및 최신 전환 기록을 먼저 읽는다.
- 전체 사용자가 Next.js를 사용한다. A 사이트·배정·HTML 업무 파일을 재도입하지 않는다. 옛 주소의 Next.js 호환과 기존 디자인/업무는 유지한다.
- 기능 추가·수정·삭제는 React/Next.js 화면과 공통 서버에서만 진행한다. `legacy` 이름이 있는 Next.js 호환 화면도 현재 서비스이므로 기능·링크를 확인해 다룬다.
- 기존 루트 주소와 `/teachers` 빌드에 함께 호환되게 개발한다. Next Link/Router에는 업무 경로를 주고, Native 링크·API·정적 파일에는 `shared/app-path.mjs`의 `appPath`를 사용한다. 경로 비교는 `useAppPathname`/`appRelativePath`, 기기 저장은 `appStorage`/`appStorageKey`를 사용한다. 다른 프로그램의 저장소·워커·캐시를 지우지 않는다. 실제 호스팅·빌드·배포는 사용자님과 Codex의 별도 작업이다.
- 실행 환경/플랫폼 연동은 서버 경계에 두고 필요한 의존성을 기능 변경 문서에 기록한다. 자체 호스팅 이전은 김근희님과 Codex의 별도 작업이며 일반 기능 개발에서 호스팅·도메인·DB를 이전하지 않는다.
- app/api/route.ts → api/index.js → 공통 server/의 인증·권한·DB 계약을 보존한다. 서버/DB 키를 브라우저로 보내지 않는다.
- 명단/통계 전체 조회와 상담·서류 담당 범위를 구분한다. 개인 자료를 공용 캐시에 저장하지 않는다.
- 계정 전환 뒤 늦은 응답을 버리고 쓰기를 자동 재시도하지 않는다. 임시저장/로그인/PIN 기억 저장소를 초기화하지 않는다.
- public은 생성물이다. prepare-next-legacy.mjs의 명시 허용 자료만 복사한다. 서비스워커와 manifest 앱 ID·scope, 기존 QR/초대 경로를 유지한다.
- 기능·권한별 결과 화면/실패 복구를 검증하고 실제 PWA와 브라우저 모의를 구분한다.
- Node 24.x로 check:handoff, test:handoff, build:handoff를 실행한다. 운영 배포는 공동 배포 절차와 사용자 요청 범위에 따른다.
