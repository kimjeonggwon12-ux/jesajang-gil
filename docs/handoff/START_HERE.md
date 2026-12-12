# 교사광장 현재 기준

**현재 운영 — 2026-12-11 KST:** [사이트 자체 서버 이전 결과](changes/20261211-app-host-cutover.md). 운영 주소는 **https://edu.scjthomas.kr/teachers**다. 앱·API·PostgreSQL·Telegram 웹훅·HTTP 예약 4개는 자체 서버, 사진·비공개 첨부·암호화 백업은 R2다. 기존 서명·암호화·초대 키와 사용자 기록을 유지한다. 옛 Supabase 프로젝트·유료 구독·팀 참여는 종료했다.

기존 Vercel 주소는 로그인·사진 임시저장·학습 진행을 새 출처로 전달하는 호환 입구다. 기존 PWA·QR·초대 때문에 삭제하지 않는다. 앱 자체 호스팅과 Vercel 프로젝트 완전 종료는 구분한다. 브라우저 이전은 검증했고 휴대전화 PWA 실기기 3개는 별도 미확인이다.

전체 사용자는 Next.js를 사용한다. HTML A 서비스와 A/B 배정은 종료했다. 과거 이중 개발 지침은 종료 전 역사다.

## 소스와 개발

- 공동 기준: `codex/ab-education-baseline-20261116`. 이전 작업 브랜치: `codex/next-only-cutover-20261210`.
- 화면: `next-app/app`, `next-app/components`; API: `api/index.js`, `server/`; 공통 계산: `shared/`, `next-app/lib`.
- `AGENTS.md`, `CLAUDE.md`, [운영 절차](OPERATIONS.md), [현재 DB](DATABASE_OPERATIONS.md)를 작업 시작/재개 때마다 읽는다. 교육은 `EDUCATION.md`, 권한은 `BOUNDARIES.md`, Next.js는 `next-app/AGENTS.md`도 읽는다.
- 기존 로컬 변경·비밀 설정을 보존한 뒤 최신 Git을 새 폴더에 받아 개발한다. 옛 폴더는 보관용이다. 필요한 미반영 기능만 최신 소스에 이식하며 오래된 소스로 운영을 덮지 않는다.
- 기능 추가·수정·삭제는 Next.js와 공통 서버에서만 한다. 기존 화면·기능·권한·계산·회원/PIN·기기 자료를 보존하고 저장·실패·취소 후 결과와 복귀까지 검증한다.
- `/teachers` 빌드의 링크·API·정적 자료·QR/초대·설치 범위·저장소를 유지한다. 공통 경로/저장 도구를 사용한다.

Node.js 24.x에서 루트와 `next-app`의 의존성을 각각 설치한다. 새 체크아웃의 공개 자료는 `node tools/fetch-operating-assets.mjs`로 58개를 받고 SHA-256을 확인한다. 기존 파일은 덮어쓰지 않고 운영 DB/API는 호출하지 않는다. `npm run check:handoff`, `npm run test:handoff`, `npm run build:handoff`가 DB 없는 검증이다. 과거 A 원문 검사·고정 DB 도구의 실패를 운영 DB 연결로 우회하지 않는다.

## 운영 반영

공동 기준 브랜치는 **5분 주기 자동 배포 대상**이다. 검증·운영 반영이 승인된 PR만 병합한다. 기능 브랜치 push는 배포하지 않는다. [자체 서버 배포·복구](../../ops/self-hosting/deployment/README.md)를 따르고 실제 커밋·이미지·성공/실패를 확인한다. SQL·운영 구성은 자동 적용하지 않는다. 일반 기능 PR에 DB/도메인/봇/예약/R2 변경을 섞지 않는다.

**모든 작업자는 [배포 자원 보호 유지 규칙](OPERATIONS.md#배포-자원-보호-유지-규칙)을 먼저 확인한다.** 공유 메모리 예산·빌드 전 자원 검사·낮은 빌드 우선순위·개인정보 없는 지연 기록은 일반 기능 개발에서도 유지한다. 자원 부족이면 기존 운영을 유지하고 담당자에게 넘긴다. [지침 보강 기록](changes/20261212-deployment-guardrails-guidance.md)을 함께 확인한다.

원본 설정 14개는 확보·대조·보관했고 이전에 사용했다. 같은 키를 다시 요청하거나 재발급하지 않는다. 자료·설정값을 Git에 넣지 않는다. [전체 Next.js 전환](changes/20261210-next-only-cutover.md), [A 코드 정리](changes/20261210-next-only-source-cleanup.md), [Claude 서버 이전·개발·자동 배포 전달문](CLAUDE_NEXT_ONLY_PROMPT.md)을 함께 확인한다.

## 최근 기능 변경

- [공통학습목표 글 복사](changes/20261212-common-learning-copy.md): **12월 12일 19:28 KST PR #39 운영 반영.** 네 단계 태그·줄바꿈·대화·말씀 근거를 포함한 글 복사와 제한 시 직접 선택 경로를 제공한다. 운영의 실제 클립보드 5개/모바일 배치 2개 확인, 390/320px 정상·브라우저 오류 0. 휴대전화 실기기는 별도 미확인이다.

- [배포 시간 초과 3건 조사·보완](changes/20261212-deployment-timeout-investigation.md): 교체 전 이미지 준비 중 실제 예약 지연 확인. **12월 12일 03:00 KST PR #35 운영 반영.** 공유 자원 예산·빌드 전 검사·개인정보 없는 지연 진단을 보완했다. 배포 전후 외부 조회 352회/서버 건강 조회 66회 오류 0, 자연 예약 0.761초/새 앱 0.110초 정상 확인. 과거 개별 사용자 영향의 확인 한계도 기록했다.

- [단계향상멘트·필수6과 메뉴](changes/20261211-stage-ment-library.md): **12월 11일 17:47 KST PR #29 운영 반영/실제 웹 검증 완료.** 9개 방·58개 소분류·689개 멘트, 비공개 R2 자료와 교사 전용 조회. 데스크톱/모바일 Chromium·WebKit 22개 흐름 확인. 원문/스티커는 Git에 넣지 않는다.

- [단계향상멘트 시각화 개선](changes/20261211-stage-ment-visual-refinement.md): **12월 11일 20:06 KST PR #31 운영 반영.** 방별 채색·가독성·이동 배지·한 문단 본문/색상 배지·간결한 새김 연습. 실제 운영 파일 해시·건강·검색/접근 차단 확인. 담당자 운영 검토 가능. 이후 로그인된 실제 모바일 동선 검증은 아래 PR #33 후속 기록을 참조한다.

- [공통학습목표 후속 피드백](changes/20261212-common-learning-feedback.md): 명칭 변경·1열 목록·상단 검색/위치 맵·대화 줄바꿈/따옴표·검정 성구·해당 메뉴 워터마크 제거. **12월 12일 02:05 KST PR #33 운영 반영.** 실제 Chrome PC·모바일 26개 흐름과 공개 응답 9개 검사 통과. 배포 중 외부 조회 시간 초과 3건·회복 후 연속 20회 정상도 기록했다. 원문 689개와 기존 주소/권한을 보존했다.
