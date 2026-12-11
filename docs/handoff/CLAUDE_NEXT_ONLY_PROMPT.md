# Claude 전달 메시지

교사광장은 전체 사용자의 Next.js 전환을 완료했고 HTML A 사이트 운영과 A/B 사용자 배정은 종료했습니다. 앞으로 신규 기능과 문제 해결은 Next.js와 공통 서버에서만 진행하세요. A와 B를 이중 개발하거나 A로 복귀시키지 마세요.

작업 전 Git 원격을 갱신하고 `codex/ab-education-baseline-20261116`의 최신 내용을 확인하세요. 전환 소스는 `codex/next-only-cutover-20261210`에도 있습니다. 기존 로컬 변경과 작업 브랜치를 보존하고 최신 코드와 비교하세요. 과거 운영 브랜치로 현재 운영을 덮어쓰면 안 됩니다.

먼저 다음을 읽으세요.
1. AGENTS.md와 CLAUDE.md
2. docs/handoff/START_HERE.md
3. docs/handoff/OPERATIONS.md
4. docs/handoff/changes/20261210-next-only-cutover.md
5. 해당 작업의 EDUCATION.md / BOUNDARIES.md / next-app/AGENTS.md

기존 운영 주소를 유지하며 실제 운영 업무 DB 대상은 `docs/handoff/DATABASE_OPERATIONS.md`의 최신 기록을 따릅니다. 2026-12-11 06:43 KST에 운영 업무 DB를 자체 서버 PostgreSQL로 전환했습니다. `docs/handoff/changes/20261211-production-db-cutover.md`를 먼저 읽고 최신 공통 접속 코드를 받으세요. `DATABASE_API_URL`·`DATABASE_API_KEY`를 유지하고 이전 Supabase `Teacher-squar` 프로젝트는 백업 확인 후 삭제했고 유료 구독도 취소했습니다. `docs/handoff/changes/20261211-supabase-cancellation.md`를 읽고 삭제된 원본을 재연결·재생성하지 마세요. 현재 앱·API·봇 웹훅·HTTP 예약 4개는 자체 서버이며 운영 주소는 `https://edu.scjthomas.kr/teachers`입니다. 관리자 백업은 암호화 R2입니다. 기존 Vercel 주소는 기기 자료 전달과 옛 PWA/링크 연결만 유지합니다. `docs/handoff/changes/20261211-app-host-cutover.md`를 읽으세요. `docs/handoff/changes/20261211-supabase-runtime-exit.md`를 읽고 `TEACHERSQUARE_BACKUP_R2`를 유지하세요. Supabase 예약을 다시 켜지 마세요. 기존 `SUPABASE_SERVICE_ROLE_KEY`는 로컬 식별값 암호화·초대 서명에 필요하므로 삭제/회전하지 마세요. 회원·PIN·연락처·활동·상담·출석·첨부·권한·기기 초안을 초기화하거나 재생성하지 마세요. 새 기능도 기존 UI·동선·계산·권한을 보존하고 실제 저장, 실패, 취소 뒤 결과 화면과 복귀까지 검증하세요. 기존 HTML/QR/초대/설치 앱 주소는 Next.js 호환 진입점입니다. 원래 A 파일을 복구하지 마세요.

Node 24.x와 루트/next-app의 의존성을 준비하고, 새 환경의 공개 자료는 `node tools/fetch-operating-assets.mjs`로 해시 검증 후 준비하세요. check:handoff, test:handoff, build:handoff를 실행하세요. 과거 A 원문 비교 검사는 역사로 보존됐으며 운영 DB를 연결해 실패를 우회하지 않습니다.

운영 배포는 최신 실제 배포와 소스를 대조하고 한 담당자만 진행합니다. 사용자 요청 범위의 수정안을 검증하고 변경·결과·남은 문제를 한국어 문서에 남기세요. 운영 DB/봇/예약/R2를 임의로 바꾸거나 불명확한 보고를 재전송하지 마세요.

남은 후속 확인: 12월 10일 목요 최종 보고의 부녀회 05지역 한 건은 실제 수신 확인이 필요하며 완료 처리/삭제/중복 재전송하지 않습니다. 기존 휴대전화 PWA 실기기 확인 3건도 미확인으로 유지합니다.

교육 생성 담당·공개 예외·내일의양식 보고방은 자체 서버 비공개 실행 설정 `TEACHERSQUARE_PRIVATE_POLICY`에 보관됩니다. 기존 설정을 유지하고 실제 번호를 코드/Git에 다시 넣지 마세요.

앞으로 기능 추가·수정·삭제도 모두 Next.js와 공통 서버에서 진행하고, A 전용 코드·목업·분기 엔진을 복구하지 마세요. 기존 URL·QR·PWA 호환, 공통 업무 로직과 독립 자료는 보존하세요. 불필요한 플랫폼 의존성을 줄이고 필요한 실행 조건은 기능 변경 문서에 기록하세요.

자체 호스팅·공용 서버·도메인 이전은 김근희님과 Codex가 별도로 진행합니다. 현재 맡은 교사광장 기능 개발에 이 이전 작업을 포함하지 마세요.

최종 목표는 Vercel·Supabase 클라우드 없이 자체 서버의 Next.js·PostgreSQL로 운영하고, 검증된 변경을 자동 배포하는 것입니다. 담당자님은 계속 최신 Git을 받아 Next.js 기능을 개발하고 PR로 전달하면 됩니다. 운영 반영이 승인된 커밋을 자체 서버에 자동 배포하는 연결은 김근희님과 Codex가 구축·검증합니다. 공동 기준 브랜치 병합분은 5분마다 검사·빌드·자동 배포합니다. 검증·운영 반영이 승인된 PR만 병합하세요. 기능 브랜치 push는 배포하지 않으며 SQL·운영 구성은 별도 검토합니다. 현재 운영 연결·DB·서비스 해지를 임의로 변경하지 마세요.

기능 개발 시에는 기존 루트 주소와 `/teachers` 빌드에 함께 호환되어야 합니다. Next Link/Router와 공통 `appPath`·`useAppPathname`·`appStorage` 도구를 사용하고 내부 주소/저장 키를 전역 루트로 하드코딩하지 마세요. 화면·기능과 설치 앱 범위를 두 구성에서 유지하세요. 이 호환 규칙은 서버 준비나 배포 업무를 맡기는 지시가 아닙니다.

기존 로컬 폴더의 미커밋 작업·미추적 파일·비밀 설정을 먼저 보존한 뒤, 최신 Git을 새 폴더에 받아 기준을 교체하세요. 필요한 미반영 기능만 최신 Next.js 코드와 대조해 이식하고, 예전 폴더는 보관용으로 표시해 개발·운영 배포에 사용하지 마세요. 새 폴더 경로·브랜치·HEAD·미반영 작업과 검증 결과를 알려 주세요.
