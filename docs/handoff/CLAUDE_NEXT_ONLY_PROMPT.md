# Claude 전달문 — 서버 이전 완료와 앞으로의 개발·자동 배포

작성 기준: 2026-12-12 KST(배포 자원 보호 지침 보강). 작업 시작/재개마다 최신 공동 Git의 지침과 현재 운영 상태를 다시 확인하세요. 이 문서를 과거 커밋에 고정하는 근거로 사용하지 마세요.

## 현재 운영

교사광장의 핵심 서비스 이전을 완료했습니다. 운영 주소는 **https://edu.scjthomas.kr/teachers**입니다.

| 항목 | 현재 위치·기준 |
| --- | --- |
| 화면·API | 자체 서버 Next.js, Node.js 24.x, `/teachers` 빌드 |
| 업무 DB | 자체 서버 PostgreSQL. 기존 회원·PIN·연락처·활동·상담·교육·출석·권한·전송 원장 유지 |
| 사진·비공개 첨부·암호화 백업 | 기존 Cloudflare R2 유지 |
| 출석 봇·정기 예약 | 자체 서버 웹훅과 systemd 예약 4개. 기존 봇·수신처·중복 방지 원장 유지 |
| 기존 Vercel 주소 | 이전 설치 앱·QR·초대·기기 자료를 새 주소에 잇는 호환 입구. 아직 필요하므로 삭제하지 않음 |
| Supabase | 이전 프로젝트 삭제·유료 구독/팀 참여 종료. 재연결·재생성하지 않음 |
| 자동 배포 | 공동 기준 브랜치의 변경을 5분마다 확인하고 검사·빌드·건강 검사 후 적용 |

HTML A 운영과 A/B 사용자 배정은 종료했습니다. 신규 기능·수정·삭제·장애 대응은 `next-app/`, 공통 `server/`, `shared/`에서만 진행하세요. 옛 HTML 구현을 병행하거나 A를 복구하지 마세요.

## 1. 먼저 최신 Git과 지침 받기

저장소: `https://github.com/kimjeonggwon12-ux/jesajang-gil`

**공동 기준 브랜치: `codex/ab-education-baseline-20261116`**. 이름에 과거 A/B가 남아 있지만 현재 운영 기준입니다. `main`, `vercel-supabase`, 옛 로컬 폴더, 이전 작업 브랜치를 새 기능의 기준으로 사용하지 마세요.

1. 기존 작업 폴더의 경로·브랜치·HEAD·미커밋/미추적 파일·원격과의 차이를 확인하세요. 비밀 설정과 미반영 작업을 보존하세요. 출처가 불분명한 변경을 덮거나 `reset --hard`, 강제 push로 정리하지 마세요.
2. 기존 로컬 폴더는 보관용으로 두고, 최신 공동 기준을 **다른 빈 폴더에 새로 복제**하세요. 기능 브랜치를 만든 뒤 필요한 미반영 기능만 최신 소스와 비교해 이식하세요. 오래된 폴더 전체를 새 폴더 위에 복사하지 마세요.
3. 기존 체크아웃을 계속 써야 한다면 먼저 원격을 갱신하고 미커밋/분기 차이를 보존·검토한 뒤 최신 공동 기준을 반영하세요. 현재 작업 도중 원격에 후속 수정이 생기면 배포 전에 다시 대조하세요.

새 폴더 예시입니다. 같은 이름의 폴더가 있으면 다른 빈 이름을 사용하세요. 기능 브랜치 이름은 실제 작업에 맞게 정하세요.

```sh
git clone --branch codex/ab-education-baseline-20261116 https://github.com/kimjeonggwon12-ux/jesajang-gil.git teacher-square-current
cd teacher-square-current
git switch -c feature/your-task
```

먼저 아래 문서를 읽으세요. 과거 문서와 다르면 최신 운영 기록과 현재 AGENTS 지침을 따르세요.

- 루트 `AGENTS.md`, `CLAUDE.md`
- [현재 기준](START_HERE.md), [공동 운영](OPERATIONS.md), [운영 DB](DATABASE_OPERATIONS.md)
- [사이트 이전 결과](changes/20261211-app-host-cutover.md), [구형 주소·검색 차단 후속](changes/20261211-legacy-entry-and-search-block.md)
- [자체 서버 배포·복구](../../ops/self-hosting/deployment/README.md)
- 화면 변경은 `next-app/AGENTS.md`, 교육은 [EDUCATION.md](EDUCATION.md), 권한은 [BOUNDARIES.md](BOUNDARIES.md)

## 2. 개발·검증

Node.js **24.x**에서 저장소 루트와 `next-app`의 의존성을 각각 준비하세요. 일반 검사·빌드에는 운영 비밀값이나 운영 DB 접속이 필요하지 않습니다.

```sh
npm ci
npm ci --prefix next-app
node tools/fetch-operating-assets.mjs
npm run check:handoff
npm run test:handoff
```

공개 자료 58개는 위 도구가 새 운영 주소에서 받아 SHA-256을 확인합니다. 원문을 임의로 Git에 추가하거나 기존 파일을 덮지 마세요.

**실제 운영과 같은 `/teachers` 구성으로도 빌드하세요.** macOS/Linux는 다음과 같습니다.

```sh
NEXT_PUBLIC_APP_BASE_PATH=/teachers npm run build:handoff
```

Windows PowerShell에서는 다음과 같습니다.

```powershell
$env:NEXT_PUBLIC_APP_BASE_PATH = '/teachers'
npm run build:handoff
```

Windows에서 검사 실행기의 경로 문제가 나오면 앱 문제와 구분하세요. 과거 열린 PR의 검사기 보완이 이미 들어왔는지 최신 Git과 비교하고, 운영 DB 연결로 검사 실패를 우회하지 마세요.

개발 시 지킬 기준입니다.

- 기존 디자인·동선·기능·계산·권한을 보존하세요. 변경에 영향받는 사용자 유형과 하위 화면을 확인하고, 저장·수정·삭제·취소·거절·실패 후 자료/결과 화면과 복귀까지 검증하세요. 유효한 기존 증적은 재사용하고 바뀐 부분과 빠진 부분을 검증하세요.
- Next Link/Router에는 업무 경로를 주고, Native 링크·API·정적 자료에는 `shared/app-path.mjs`의 `appPath`를 사용하세요. 경로 비교는 `appRelativePath`/`useAppPathname`, 기기 저장은 `appStorage`/`appStorageKey`를 사용하세요. `/teachers` 접두 경로를 잃거나 두 번 붙이지 마세요.
- `/app.html#admin` 같은 구주소, QR·방 초대, 설치 앱·워커·manifest 범위와 기억된 계정/PIN·사진 초안·학습 진행을 유지하세요. `legacy`라는 이름이 있어도 현재 사용 중인 Next.js 호환 화면을 임의로 없애지 마세요.
- **검색 노출은 기본 차단**입니다. 별도 요청 없이 robots 메타/HTTP의 `noindex, nofollow, noarchive`, 호스트 `robots.txt` 전체 차단을 제거하거나 사이트맵·검색엔진 등록을 추가하지 마세요.
- 실제 저장 검증은 격리 시험 DB/가상 자료를 먼저 사용하세요. 운영 회원의 가짜 활동·상담을 만들거나 Telegram 보고를 임의 발송하지 마세요. 실제 발송과 운영 변경은 해당 작업에서 승인된 범위를 따르세요.

## 3. Git에서 자체 서버 자동 배포까지

**기능 브랜치 개발 → 검사·브라우저 검증 → 공동 기준 대상 PR → 운영 반영이 승인된 PR 병합 → 자체 서버 자동 배포 → 실제 결과 확인** 순서입니다.

1. 기능 브랜치를 원격에 올리고 PR의 대상 브랜치를 반드시 `codex/ab-education-baseline-20261116`으로 지정하세요. PR에는 문제·변경·영향받는 역할/화면·검증·DB/외부 연동 영향·남은 확인을 적으세요.
2. 운영 반영이 승인된 PR만 공동 기준에 병합하세요. 이미 승인된 작업 범위는 기존 승인을 따르세요. 기능 브랜치 push나 PR 생성만으로 운영이 바뀌지는 않습니다.
3. 서버가 **5분마다 변경을 확인**합니다. 감지 뒤 검사와 빌드 시간이 추가됩니다. 새 앱의 DB 연결을 포함한 건강 검사가 통과하면 HTTPS 연결을 교체하고 이전 앱은 진행 중 작업의 종료를 기다립니다. 배포 실패 시 기존 실행본을 유지합니다.
4. 현재 Vercel Git 자동 배포 차단은 유지하세요. `vercel deploy`, 과거 Vercel 운영 소스 덮어쓰기, 서버에서 임의 `git pull` 후 실행 파일 교체를 병행하지 마세요. 일반 기능 자동 배포에는 개발자 PC의 SSH/운영 비밀키가 필요하지 않습니다.
5. `supabase/migrations/`, `ops/self-hosting/`, `.github/`, `vercel.json` 변경은 자동 배포의 검토 대상입니다. DB SQL·서버 구성·예약·키 변경을 일반 기능 PR에 섞지 말고 적용/복구 계획을 별도로 준비하세요. 다른 위치의 SQL도 자동 적용을 가정하지 마세요. 검토 대상이면 담당자가 확인하며 `--approve-infra`로 임의 우회하지 마세요.
6. **[배포 자원 보호 유지 규칙](OPERATIONS.md#배포-자원-보호-유지-규칙)을 매 작업에서 지키세요.** 현재 적용된 공유 메모리 12GiB/14GiB, 빌드 6GiB·CPU 200%와 낮은 우선순위, 소스 준비 전 실제 자원 검사, 개인정보 없는 지연 기록을 보존하세요. 기능 개발자가 매번 재설정할 필요는 없습니다. 보호 코드를 제거하거나 옛 관리 파일로 덮지 마세요. 자원 부족으로 멈추면 기존 앱을 유지하고 실패 원인과 필요한 예산을 운영 담당자에게 넘기세요. 검사 생략·기존 앱 중지·무제한 빌드·`--approve-infra`로 우회하지 마세요. 자원 예산 변경은 담당자의 별도 운영 검토 범위입니다.

## 4. 실제 반영 확인

운영 주소에서 변경 기능의 사용자 역할·도착 화면·저장 결과·복귀를 확인하세요. Git 병합·빌드 성공과 실제 운영 반영을 구분하세요.

읽기 전용 상태 확인은 다음 주소입니다.

`https://edu.scjthomas.kr/teachers/_scj/health`

응답의 `ok: true`, `preparation: false`, `isolatedReview: false`, `basePath: "/teachers"`와 HTTP 헤더 **`X-SCJ-Release`**를 확인하세요. macOS/Linux는 아래 명령이며 Windows에서는 `curl` 대신 `curl.exe`를 사용하세요.

```sh
curl -sS -D - https://edu.scjthomas.kr/teachers/_scj/health
```

`X-SCJ-Release`는 현재 **실행 이미지의 소스 커밋**입니다. 배포된 커밋이 해당 기능의 병합 커밋을 포함하는지 Git 이력과 대조하세요. 문서만 반영해 같은 이미지를 유지한 경우 최신 Git 커밋과 다를 수 있습니다. 기능이 배포됐다는 판단은 해당 코드 포함 여부와 실제 동작으로 하세요.

확인이 안 되면 Git 병합 결과·기대 커밋·실제 응답·관찰 시각을 정리해 운영 담당자에게 전달하세요. 서버 접근 권한이 있는 운영 담당자는 `/var/lib/scj/teachersquare-release/`의 `state.json`, `last-result.json`과 `teachersquare-release.service`/`.timer` 기록에서 대기·빌드 실패·구성 검토 여부를 확인합니다. 빌드 실패를 이유로 테스트를 끄거나 오래된 앱을 덮어쓰지 마세요.

## 5. 사용자 자료·비밀 설정·복구

- 운영 DB는 기존 자료를 유지한 자체 PostgreSQL입니다. 재복원·seed·전체 마이그레이션 재실행·PIN 초기화로 기능 문제를 해결하지 마세요. 새 SQL은 기존 구조/적용 이력과 대조하고 격리 DB에서 확인하세요.
- 업무 DB는 공통 `server/lib/db.js`와 `DATABASE_API_URL`/`DATABASE_API_KEY`를 사용합니다. 기존 `SUPABASE_SERVICE_ROLE_KEY`는 로컬 식별값 암호화·초대 서명에 계속 필요합니다. 변수명/SDK 이름을 이유로 삭제·회전하거나 새 DB 접속 키로 바꾸지 마세요.
- 기존 로그인 서명·정책·봇·R2 설정은 이미 확보해 서버에 보관했습니다. 이전을 이유로 같은 키를 다시 요청하거나 재발급하지 마세요. 실제 값·회원 명단·PIN·상담·DB 덤프·세션을 Git/채팅/빌드 산출물에 넣지 마세요.
- 정기 보고와 초대·첨부·다운로드·책임자/담당 권한을 보존하세요. 미확정 보고를 재전송하거나 완료/실패 원장을 임의 삭제하지 마세요. 중복 예약을 만들지 마세요.
- 긴급 앱 복귀는 운영 담당자가 보관한 이전 실행 이미지로 수행합니다. 회원 자료를 과거 DB 백업으로 덮지 않습니다. 서버 재시작·키 변경·DB 적용은 일반 기능 개발과 구분하세요.

## 6. 인계 당시 남은 확인과 완료 보고

2026-12-11 인계 시 실제 휴대전화 PWA 3개, 기존 목요 보고 수신 미확정 1건, 이전 후 저녁·주간 예약의 첫 정시 결과 확인이 별도로 남아 있습니다. 후속 기록에서 해소됐는지 먼저 확인하세요. 확인을 위해 보고를 임의 재발송하거나 브라우저 모사를 실기기 검증으로 기록하지 마세요. 기존 열린 PR도 최신 Next.js 기준과 중복/충돌을 대조한 뒤 필요한 변경만 이식하세요.

완료 보고에는 작업 폴더·브랜치·커밋·PR, 변경 범위, 실제 검증한 역할/화면/저장/실패/복귀, 운영 반영 여부와 실행 커밋, DB/예약 변경 유무, 남은 확인을 구분해 적으세요. 핵심 변경과 다른 AI가 이어받을 정보는 한국어 인계 문서에 남기세요.
