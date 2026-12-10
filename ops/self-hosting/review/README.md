# 복원 DB에 연결한 격리 앱 검증

운영 이전 전 기능 검증용이다. 이 구성을 공개하거나 운영 비밀값을 넣지 않는다. 현재 결과는 [2026-12-11 검증 기록](../../../docs/handoff/changes/20261211-server-app-restored-db-verification.md)을 따른다.

## 연결과 보호

브라우저 → SSH 전달 → 서버 `127.0.0.1:18081`의 별도 Caddy → 앱 Unix 소켓 → PostgREST Unix 소켓 → PostgreSQL Unix 소켓 순서다. 앱은 `/teachers`로 빌드한다. DB·조회 API·앱 컨테이너는 모두 `Network=none`이며 공개 포트가 없다. 기존 준비 앱과 공용 Caddy 설정을 변경하지 않는다.

현재 시험 서비스는 `db-teachersquare`의 rootless 컨테이너로 실행한다. 같은 비로그인 시험 계정에 소켓을 두고, 컨테이너에는 필요한 소켓·캐시·로그만 마운트한다. 기존 `app-teachersquare` 준비 계정은 그대로다. 이 시험 계정 구성을 여러 부서 프로그램의 공통 DB 관리자 계정으로 재사용하지 않는다.

- `postgrest.container` → `teachersquare-review-api.container`
- `app.container` → `teachersquare-review-app.container`
- `proxy.service` → `teachersquare-review-proxy.service`
- `Caddyfile` → 비공개 `integration/deploy/Caddyfile`

`integration/config/`의 PostgREST 설정과 `app.env`는 비공개 파일(600)이다. 복원 기준 DB를 복제한 **별도 시험 DB**와 임의 인증 서명/JWT 비밀값을 사용한다. DB 로그인 역할 `teachersquare_review_api`는 시험 DB에서만 SCRAM 인증을 허용하고 다른 DB에는 거절하는 HBA 규칙을 먼저 둔다. `service_role`/`anon` 전환 권한은 기존 API와 동일하게 쓰되 슈퍼유저·DB 생성·역할 생성 권한은 주지 않는다.

PostgREST 설정의 핵심은 다음과 같다. 실제 비밀값은 여기서 만들거나 출력하지 않는다.

```conf
db-uri = "host=/var/run/postgresql dbname=<시험 DB> user=teachersquare_review_api password=<시험 비밀값>"
db-schemas = "public"
db-anon-role = "anon"
db-config = false
db-channel-enabled = false
db-pool = 5
db-max-rows = 1000
jwt-secret = "<시험 JWT 비밀값>"
server-unix-socket = "/run/data-api/postgrest.sock"
server-unix-socket-mode = "600"
log-level = "error"
```

실행 환경의 핵심은 `SCJ_PREPARATION_MODE=0`, `SCJ_ISOLATED_REVIEW=1`, `DATABASE_API_SOCKET=/run/data-api/postgrest.sock`, `SUPABASE_URL=http://postgrest.internal`, `SCJ_LISTEN_SOCKET=/run/app/app.sock`, `SCJ_REVIEW_EGRESS_LOG=/run/review/egress.jsonl`이다. 복제 DB에만 만든 `scj_review_probe()`의 시험 식별값과 `SCJ_REVIEW_RUN_ID`가 일치해야 시작한다. 실제 복원 기준 DB에는 이 함수를 추가하지 않는다.

`SUPABASE_*` 이름은 기존 SDK와의 호환 설정이다. 이 실행은 Supabase 클라우드에 연결하지 않는다. `SUPABASE_SERVICE_ROLE_KEY`에는 시험 JWT, `AUTH_SIGNING_KEY`에는 별도 시험 서명 키를 넣고 책임자·정책도 가상 계정용으로 지정한다. 현재 시험 JWT의 유효기간은 7일이며, 만료 후 재검증 시 시험 값만 다시 준비한다. 교육 관리가 필요한 시험은 `EDU_MGMT_ENABLED=1`이다.

**Podman `--env-file`에는 `KEY=value` 원문을 쓴다.** 값 전체를 쉘용 따옴표로 감싸면 따옴표도 환경값에 포함된다. JSON 정책도 JSON 자체만 넣는다. 파일 내용을 콘솔에 출력해 확인하지 않는다.

## 실행과 검증

1. 기준 DB의 해시·행 수를 보관하고 새 시험 DB로 복제한다. 기존 `local-*` 검사 도구는 명단을 비우는 코드가 있으므로 이 복원 DB에서 실행하지 않는다.
2. 필요한 시험 ID가 없는지 확인한 뒤 트랜잭션으로 가상 회원·PIN·과정·모임·위임만 추가한다. 기존 회원이나 보고방을 시험 계정으로 바꾸지 않는다.
3. PostgREST 이미지는 digest로 고정하고 `Exec=postgrest /etc/postgrest.conf`로 실행한다. 이 이미지에는 entrypoint가 없으므로 명령을 명시한다. 설정 검사는 비밀값이 포함된 `--dump-config` 출력을 저장/출력하지 않고 종료 상태만 확인한다.
4. DB → 조회 API → 앱 → 별도 프록시 순서로 시작한다. 조회 API 서비스가 `active`여도 소켓 수신이 준비됐는지 확인한 뒤 앱을 시작한다. 앱의 DB 표식 확인 실패는 안전하게 시작을 중단한다. 첫 이미지 시작은 파일 소유권 준비 때문에 시간이 더 걸릴 수 있다.
5. Caddy는 `caddy validate` 후 시작한다. `GET /teachers/_scj/health`에서 `ok`, `isolatedReview`, `basePath`를 확인한다. 격리 모드의 health는 DB 표식까지 조회한다.
6. 별도 브라우저 프로필에서 가상 계정으로 로그인한다. 저장 후 API 재조회·DB 행·결과 화면·복귀를 확인한다. 취소는 행이 생기지 않는지, 실패는 원래 기록·입력이 남고 직접 재시도 시 중복되지 않는지 확인한다. 엑셀은 실제 파일을 내려받아 시트와 셀을 대조한다.
7. 종료 전 기준 DB 전체 해시와 복원 원본 각 행의 해시를 다시 대조한다. 원본 설정·방화벽·기존 준비 앱과 외부 발송 여부를 확인하고 증적은 비공개로 보관한다.

앱/조회 API 중단 시험은 이 세 시험 서비스만 대상으로 한다. 복원 기준 DB나 기존 준비 앱을 중단하지 않는다. 앱 서비스 재시작으로 프록시도 중지될 수 있으므로 재연결 순서와 health까지 확인한다. 검증 서비스는 현재 자동 시작을 활성화하지 않았다.

## 발송·예약·실패 처리

`SCJ_ISOLATED_REVIEW=1`에서는 예약 action과 `/api/*` 웹훅을 입구에서 거절한다. 앱은 외부 네트워크가 없는 Linux 컨테이너, 지정 Unix 소켓과 시험 DB 표식이 모두 맞아야 시작한다. R2·실제 AI·Vercel 설정은 거절하고 봇 값도 `scj-review-` 접두사의 가상 값만 허용한다.

Telegram 저장 후 전달은 **모의 응답**으로만 확인한다. 로그에는 시각·작업명·본문 해시·`delivered:false`만 남기며 토큰·수신방·본문은 기록하지 않는다. 화면의 전달 성공은 이 모의 응답에 대한 결과이며 실제 수신 증명이 아니다. 예약 호출을 시험용 서버에 등록하거나 운영 웹훅을 연결하지 않는다.

요청·응답을 보존하는 Unix HTTP 전송 계층은 저장을 자동 재시도하지 않는다. 운영 HTTP Supabase 연결은 `DATABASE_API_SOCKET`을 설정하지 않는 한 기존 방식이다. 빌드/공유 검사에는 시험 연결·운영 비밀 설정을 넘기지 않는다.

## 정리·복구

시험 환경을 닫을 때는 프록시 → 앱 → 조회 API 서비스만 중지하고 SSH 전달과 임시 VPN 연결을 닫는다. DB·볼륨·백업을 지우지 않는다. 새 시험 DB와 임의 인증값은 운영으로 승격하지 않는다.

DB 소켓을 tmpfs에서 비공개 디렉터리 마운트로 바꾼 직전 Quadlet과 HBA 원문은 `/var/backups/scj-platform/20261211-app-verify`에 보존했다. 필요하면 시험 서비스 중지 후 해당 파일을 복구하고 DB 서비스만 다시 시작해 이전 준비 상태로 돌아갈 수 있다. HBA 복구 시 시험 API 역할이 다른 DB에 연결되지 않도록 시험 서비스를 먼저 중지한다. 기존 운영 Supabase/Vercel에는 이 복구 작업이 필요하지 않다.
