# Claude 전달 메시지

교사광장은 전체 사용자의 Next.js 전환을 완료했고 HTML A 사이트 운영과 A/B 사용자 배정은 종료했습니다. 앞으로 신규 기능과 문제 해결은 Next.js와 공통 서버에서만 진행하세요. A와 B를 이중 개발하거나 A로 복귀시키지 마세요.

작업 전 Git 원격을 갱신하고 `codex/ab-education-baseline-20261116`의 최신 내용을 확인하세요. 전환 소스는 `codex/next-only-cutover-20261210`에도 있습니다. 기존 로컬 변경과 작업 브랜치를 보존하고 최신 코드와 비교하세요. 과거 운영 브랜치로 현재 운영을 덮어쓰면 안 됩니다.

먼저 다음을 읽으세요.
1. AGENTS.md와 CLAUDE.md
2. docs/handoff/START_HERE.md
3. docs/handoff/OPERATIONS.md
4. docs/handoff/changes/20261210-next-only-cutover.md
5. 해당 작업의 EDUCATION.md / BOUNDARIES.md / next-app/AGENTS.md

기존 운영 주소와 DB를 유지합니다. 회원·PIN·연락처·활동·상담·출석·첨부·권한·기기 초안을 초기화하거나 재생성하지 마세요. 새 기능도 기존 UI·동선·계산·권한을 보존하고 실제 저장, 실패, 취소 뒤 결과 화면과 복귀까지 검증하세요. 기존 HTML/QR/초대/설치 앱 주소는 Next.js 호환 진입점입니다. 원래 A 파일을 복구하지 마세요.

Node 24.x와 루트/next-app의 의존성을 준비하고, 새 환경의 공개 자료는 `node tools/fetch-operating-assets.mjs`로 해시 검증 후 준비하세요. check:handoff, test:handoff, build:handoff를 실행하세요. 과거 A 원문 비교 검사는 역사로 보존됐으며 운영 DB를 연결해 실패를 우회하지 않습니다.

운영 배포는 최신 실제 배포와 소스를 대조하고 한 담당자만 진행합니다. 사용자 요청 범위의 수정안을 검증하고 변경·결과·남은 문제를 한국어 문서에 남기세요. 운영 DB/봇/예약/R2를 임의로 바꾸거나 불명확한 보고를 재전송하지 마세요.

남은 후속 확인: 12월 10일 목요 최종 보고의 부녀회 05지역 한 건은 실제 수신 확인이 필요하며 완료 처리/삭제/중복 재전송하지 않습니다. 기존 휴대전화 PWA 실기기 확인 3건도 미확인으로 유지합니다.

교육 생성 담당·공개 예외·내일의양식 보고방은 Vercel 서버 Secret `TEACHERSQUARE_PRIVATE_POLICY`에 보관됩니다. 기존 설정을 유지하고 실제 번호를 코드/Git에 다시 넣지 마세요.
