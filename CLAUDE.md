# Claude 작업 시작
작업 시작/재개 때마다 원격 공동 기준 브랜치의 지침 변경을 확인하세요. 기존 변경은 보존하세요.
1. `AGENTS.md`, `docs/handoff/START_HERE.md`, `docs/handoff/OPERATIONS.md`, `docs/handoff/changes/20261210-next-only-cutover.md`를 먼저 읽으세요.
2. 전체 Next.js 전환 후에는 HTML A와 B를 동시에 개발하지 않습니다. 신규 기능·장애 수정은 Next.js와 공통 서버에서만 합니다.
3. 운영 DB·PIN·기록·첨부·기기 초안은 유지합니다. A 소스 재배포나 예전 DB 복원으로 문제를 우회하지 마세요.
4. 실제 운영 배포와 Git 소스를 대조하고 다른 배포 담당자와 겹치지 않게 진행하세요. 승인 없는 운영 DB/예약/봇 변경·실제 발송은 하지 마세요.
5. 기존 화면·업무·권한을 유지하면서 저장/실패/취소 후 결과까지 검증하고 중요한 결과를 변경 문서에 남기세요.
교육은 `EDUCATION.md`, 권한은 `BOUNDARIES.md`, Next.js는 `next-app/AGENTS.md`를 추가로 읽으세요. 운영 결과와 후속 문제는 전환 기록이 기준입니다.
