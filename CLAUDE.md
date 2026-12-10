# Claude 작업 시작
작업 시작/재개 때마다 원격 공동 기준 브랜치의 지침 변경을 확인하세요. 기존 변경은 보존하세요.
1. `AGENTS.md`, `docs/handoff/START_HERE.md`, `docs/handoff/OPERATIONS.md`, `docs/handoff/changes/20261210-next-only-cutover.md`를 먼저 읽으세요.
2. 전체 Next.js 전환 후에는 HTML A와 B를 동시에 개발하지 않습니다. 신규 기능·장애 수정은 Next.js와 공통 서버에서만 합니다.
3. 운영 DB·PIN·기록·첨부·기기 초안은 유지합니다. A 소스 재배포나 예전 DB 복원으로 문제를 우회하지 마세요.
4. 실제 운영 배포와 Git 소스를 대조하고 다른 배포 담당자와 겹치지 않게 진행하세요. 승인 없는 운영 DB/예약/봇 변경·실제 발송은 하지 마세요.
5. 기존 화면·업무·권한을 유지하면서 저장/실패/취소 후 결과까지 검증하고 중요한 결과를 변경 문서에 남기세요.
6. 기능 추가·변경·삭제도 Next.js와 공통 서버에서만 하세요. A 전용 코드는 사용처를 확인해 제거하고, 구주소·QR·PWA 호환과 필요한 독립 자료는 유지하세요.
7. 기능 개발에서는 기존 루트 주소와 `/teachers` 빌드의 호환을 유지하세요. 내부 주소·기기 저장소는 공통 경로/저장 도구를 사용하고 불필요한 플랫폼 의존성을 줄이세요. 자체 호스팅 이전은 김근희님과 Codex의 별도 작업이며 현재 기능 개발 범위에 포함되지 않습니다.
8. 기존 로컬 변경과 비밀 설정을 보존한 뒤 최신 Git을 새 폴더에 받아 기준을 교체하세요. 옛 폴더는 보관용이며 그 소스로 운영을 덮어쓰지 마세요.
9. 최종 운영 목표는 Vercel·Supabase 클라우드 의존성 종료와 자체 서버 자동 배포입니다. 기능 개발은 계속 Git PR로 전달하세요. 검증된 운영 반영분을 서버에 자동 배포하는 연결은 김근희님과 Codex가 별도로 구축합니다. 현재 이 목표를 이유로 기존 서비스를 해지하거나 배포·DB 연결을 바꾸지 마세요.
10. `docs/handoff/DATABASE_OPERATIONS.md`에서 실제 운영 DB와 이전 상태를 매번 확인하세요. 2026-12-11 06:43 KST부터 기존 Vercel 사이트의 업무 DB는 자체 서버 PostgreSQL입니다. 전환 기록 `docs/handoff/changes/20261211-production-db-cutover.md`를 먼저 읽고 최신 공동 소스를 받으세요. 예전 Supabase `Teacher-squar` 프로젝트는 백업 확인 후 삭제했고 유료 구독도 취소했습니다. `docs/handoff/changes/20261211-supabase-cancellation.md`를 읽고 삭제된 DB로 연결하거나 옛 프로젝트를 재생성하지 마세요. `DATABASE_API_URL`·`DATABASE_API_KEY`와 기존 암호화/초대 키·Storage·예약 분리 규칙을 유지하세요. 관리자 백업은 암호화 R2, HTTP 예약 4개는 자체 서버로 이전했습니다. `docs/handoff/changes/20261211-supabase-runtime-exit.md`를 읽고 `TEACHERSQUARE_BACKUP_R2`를 유지하세요. Supabase cron을 다시 켜거나 옛 Storage를 운영에 연결하지 마세요. 앱 호스팅은 Vercel에 남아 있습니다.
교육은 `EDUCATION.md`, 권한은 `BOUNDARIES.md`, Next.js는 `next-app/AGENTS.md`를 추가로 읽으세요. 운영 결과와 후속 문제는 전환 기록이 기준입니다.
