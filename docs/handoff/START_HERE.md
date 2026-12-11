# 교사광장 현재 기준

**최신 운영 상태:** [Supabase 구독 취소·원본 프로젝트 삭제](changes/20261211-supabase-cancellation.md) 완료. 현재 업무 DB·백업·예약은 자체 서버·R2다. 옛 Supabase 원본 프로젝트는 삭제됐으므로 아래 전환 당시의 “쓰기 차단 상태” 설명은 역사다. 기존 암호화/초대 키는 계속 유지한다.
최신 운영 의존성은 [Supabase 백업·예약 이전 기록](changes/20261211-supabase-runtime-exit.md)을 따른다. 업무 DB·백업 Storage·HTTP 예약의 Supabase 실행 의존성은 이전했으며 앱 호스팅은 Vercel에 남아 있다. 기존 키와 새 R2 설정을 유지하고 옛 cron을 다시 켜지 않는다.
전체 사용자의 Next.js 전환과 HTML A 서비스 종료가 현재 목표/운영 기준이다. 자세한 실제 배포 결과는 [전환 기록](changes/20261210-next-only-cutover.md)을 읽는다. 과거 A/B 동시 개발 지침은 종료 전 역사다.
## 소스와 환경
- 공동 기준: `codex/ab-education-baseline-20261116`. 전환 작업 브랜치: `codex/next-only-cutover-20261210`.
- 화면: `next-app/app`, `next-app/components`; API: `api/index.js`, `server/`; 업무 표시 계산: `shared/`, `next-app/lib`.
- 이전 HTML 주소는 Next.js 호환 진입점이다. 정적 공개 자료 생성은 `tools/prepare-next-legacy.mjs`, 실제 앱 워커는 `next-app/worker/`.
- 운영 주소는 유지하며 업무 DB는 2026-12-11 자체 PostgreSQL로 전환했다. [운영 DB 전환 기록](changes/20261211-production-db-cutover.md)을 먼저 읽는다. 옛 Supabase 프로젝트는 삭제했고 팀 탈퇴도 완료했다. 백업/예약은 자체 서버·R2다. 새 개발 환경에 운영 덤프·비밀값을 복사하지 않는다.
- 기능 개발/배포 전 [DB 이전 공동 기준](DATABASE_OPERATIONS.md)을 읽는다. 자체 DB 시험 성공과 운영 전환을 구분하고, 전환 후에는 최신 접속 분리 코드를 받은 상태에서 작업한다.
## 개발
Node.js 24.x에서 루트와 next-app의 npm 의존성을 각각 설치한다. `npm run check:handoff`, `npm run test:handoff`, `npm run build:handoff`가 현재의 DB 없는 검증이다.
과거 A 원문 비교 테스트와 고정 로컬 DB 도구는 역사/특정 환경용이며 현재 운영 DB로 실행하지 않는다.
새 작업은 기준 브랜치에서 기능 브랜치를 만들고, 기존 기능·권한·데이터·기기 저장 계약을 보존한다. 교육은 EDUCATION.md, 권한은 BOUNDARIES.md, 배포는 OPERATIONS.md를 읽는다.

공개 성경·교재·광고 자료 원문은 Git에 넣지 않는다. 새 체크아웃은 빌드 전에 `node tools/fetch-operating-assets.mjs`로 현재 기준 58개 자료를 받고 SHA-256을 확인한다. 기존 파일은 덮어쓰지 않으며 운영 DB/API는 호출하지 않는다.

## 다음 계획
앱 자체 호스팅은 [현재 후보와 남은 단계](changes/20261211-app-host-migration-readiness.md)를 따른다. 원본 설정 14개는 확보했고 [실제 서버 후보 연동 검증](changes/20261211-original-runtime-verification.md)을 완료했다. 기존 주소/PWA 자동 연결과 공개 전환·웹훅/예약 인계·자동 배포는 남아 있다. 담당자에게 같은 키 파일을 다시 요청하지 않는다.
기능 추가·수정·삭제는 Next.js와 공통 서버에서만 수행한다. A 전용 실행 코드와 목업은 활성 소스에서 제거하며 기존 URL/PWA 호환은 유지한다. 자체 호스팅 이전은 김근희님과 Codex가 별도로 진행한다. [자체 호스팅 계획](SELF_HOSTING.md)은 해당 이전 작업용이며 Claude의 일반 기능 개발 범위에 포함되지 않는다.

[잔여 A 코드 정리와 검증 결과](changes/20261210-next-only-source-cleanup.md), [클로드 전달문](CLAUDE_NEXT_ONLY_PROMPT.md)을 함께 확인한다.
