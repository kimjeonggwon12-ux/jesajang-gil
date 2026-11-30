# Claude 시작 지침

작업을 시작하거나 재개할 때마다 GitHub의 `codex/ab-education-baseline-20261116` 최신 커밋에서 지침 변경을 확인하세요. 현재 작업 중인 브랜치는 보존하고, 원격의 `CLAUDE.md`와 `AGENTS.md` 및 이번 작업에 해당하는 인계 문서의 최신 내용을 작업에 적용하세요.

먼저 `AGENTS.md`, `docs/handoff/START_HERE.md`, `docs/handoff/OPERATIONS.md`를 읽으세요. 교육 작업은 `docs/handoff/EDUCATION.md`, 권한은 `docs/handoff/BOUNDARIES.md`, Next.js 작업은 `next-app/AGENTS.md`를 추가로 읽으세요.

기준 브랜치에서 별도 기능 브랜치를 만들고 HTML(A)·Next.js(B) 양쪽 화면과 공통 API를 개발·검증합니다. PR은 기준 브랜치로 전달합니다. 운영 배포는 사용자와 정한 작업 범위에 따라 담당자가 공동 배포 절차로 진행합니다. DB 변경, 실제 발송, A/B 시범 변경은 별도로 결정합니다.

권한을 바꿀 때는 [권한 변경 전후 대조](docs/handoff/BOUNDARIES.md#권한-변경-전후-대조)를 따라 기존 담당자의 업무가 이어지는지 확인합니다. 운영 주소를 연결할 때는 환경변수만 반영하는 재배포도 [A/B 배포 확인](docs/handoff/OPERATIONS.md#ab-배포-확인)을 수행합니다.
