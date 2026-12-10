# HTTPS와 Vercel 복원 DB 후보 검증

2026-12-11 [실행 결과](../../../docs/handoff/changes/20261211-db-https-vercel-verification.md)를 따른다. 기존 Vercel 운영 주소/환경·Supabase 업무 자료·기존 백업/예약은 유지한다. 아래 구성은 **격리된 복원 DB용 시험 환경**이다.

## 실제 연결

`보호된 Vercel Preview → HTTPS edu.scjthomas.kr/teachers/_db → 별도 Caddy → 시험 PostgREST Unix 소켓 → 복원 시험 DB`다. 기존 공용 Caddy는 loopback 준비 주소에 그대로 있고, 새로운 `teachersquare-db-https-review.service`만 TCP 80/443을 사용한다. DNS가 서버 공인 주소와 일치함을 확인한 뒤 기존 방화벽 규칙을 보존하고 공개 인터페이스의 해당 두 TCP 포트 허용 규칙 하나만 추가했다. SSH·PostgreSQL 공개 포트는 추가하지 않았다. [자동 HTTPS 요구 사항](https://caddyserver.com/docs/automatic-https)

공인 인증서의 호스트명·신뢰 체인을 외부 Mac에서 검증했다. 인증 없음/틀린 키는 401, 예약 경로와 다른 화면 경로는 404다. 공개 `/teachers` 앱을 제공하는 단계가 아니다.

`https-review.Caddyfile`·`https-review.service`는 실행 구조의 재현용 템플릿이다. 실제 배치에서는 `gateway.caddy`의 upstream을 기존 **시험** 소켓 `/srv/scj/db/teachersquare/integration/api-socket/postgrest.sock`로 치환하고 조각을 병합했다. 다른 프로그램의 프록시나 운영 설정에 시험 DB를 연결하지 않는다. 비밀 환경 파일과 TLS 자료는 전용 계정의 700 폴더·600 파일에 둔다. 서비스에 `--environ`을 넣어 키를 로그로 출력하지 않는다.

## 후보의 보호 조건

`SCJ_REMOTE_REVIEW=1`은 다음을 모두 만족해야 요청을 처리한다.

- Vercel Preview 환경, 지정 HTTPS DB 주소·서버 키, 서로 다른 가상 계정 7명, 그중 가상 책임자, 일치하는 실행 식별값과 DB의 `scj_review_probe()`.
- 로그인/PIN/소유권/업무 권한은 기존 공통 API를 사용한다. 실제 회원은 시험 후보 입장 전에 거절한다.
- 새 DB REST와 기존 Supabase Storage의 **해당 시험 보관함 경로**만 실제 통신한다. 기존 Supabase 업무 REST·기존 `backups`·다른 외부 서비스는 차단한다.
- 백업 보관함은 `review-db-<시험식별자>`로 고정하고 비공개로 만든다. 기존 백업 8개 유지 정책은 이 보관함 안에서만 실행한다.
- Telegram은 `scj-review-` 가짜 봇 값의 모의 응답만 반환하고 `delivered:false`를 기록한다. 실제 봇 토큰·R2·AI 설정은 거절한다. 예약·봇 웹훅·기존 첨부 다운로드·운영 백업 감시 경로는 차단한다.
- 보호된 후보는 기존 Vercel SSO를 유지한다. 검증 브라우저는 기존 CLI의 짧은 개발 OIDC를 **후보 출처에만** 넣는다. 인증서 검증을 끄거나 보호를 해제하지 않는다.

검증 후보에 기존 `SUPABASE_SERVICE_ROLE_KEY`가 필요한 이유는 기존 식별값 암호화/초대 서명 및 Storage 호환 때문이다. Vercel에 저장된 값을 후보가 내부에서 사용하며 Mac으로 추출하지 않는다. 시험 키·설정은 CLI 프로세스 환경으로 주입하고 명령 인자에는 설정 이름만 넣었다. 운영 환경 변수나 프로젝트의 기본 Preview 변수는 변경하지 않았다.

## 재검증과 종료

가상 계정·기존 시험 PIN·run ID는 Git 밖 비공개 자료를 사용한다. 원본 복원 DB 두 개와 시험 DB에 남아 있는 기존 62,023행을 해시로 대조하고, 생성한 자료가 시험 계정에만 속하는지 확인한다. 엑셀은 실제 다운로드하고 백업은 gzip 다운로드·해시·표별 행 수를 대조한다. 현재 앱 JSON 백업이 제외하는 `work_locks`, `attend_notify_queue`는 기존 함수의 의도된 범위다. 전체 PostgreSQL 백업/복원은 이 두 표도 포함하며 별도 검증한 결과를 재사용한다.

연결 장애 시험은 이 HTTPS 시험 서비스만 잠시 중지한 뒤 복구한다. 기존 공용 Caddy·DB·준비 앱·검증 앱·원본 DB와 운영 사이트는 중지하지 않는다. 입력 보존·503·직접 재시도 한 번 저장·이전 자료 보존을 확인한다.

이 시험의 서버 키 만료는 **2026-12-18 00:52:51 KST**다. 키가 만료되면 게이트웨이를 운영으로 우회시키지 않고 시험 키만 재준비한다. 후속 [실제 부팅 복구 검증](../../../docs/handoff/changes/20261211-shared-git-watch-boot.md)에서 시험 HTTPS 자동 시작과 전용 방화벽 서비스·API 준비 검사를 연결하고 실제 재부팅 후 복구를 확인했다. 운영 HTTPS 서비스는 계속 disabled/inactive다. 실제 운영 전 최신 동기화·운영 대상/키 활성화·단일 쓰기/자료 보존 복귀는 별도로 검토한다.

시험 종료는 후보를 보관 또는 폐기하고 `teachersquare-db-https-review.service`를 disable/stop한다. 현재 HTTPS 규칙은 `teachersquare-db-web-firewall.service`가 관리하며, 옛 임시 주석의 규칙은 이미 제거했다. 다른 교육부 HTTPS/운영 게이트웨이가 이 허용 규칙을 쓰지 않는지 확인한 뒤에만 방화벽 서비스를 중지한다. 그 서비스는 자기 규칙 하나만 제거한다. 전체 테이블 flush나 VPN/SSH 설정 복원은 하지 않는다. 보관함 정리는 해당 새 시험 보관함과 실행 파일만 대상으로 하며 DB·회원·기존 백업은 보존한다.
