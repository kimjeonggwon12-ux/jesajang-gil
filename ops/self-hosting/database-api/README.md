# DB 우선 이전: Vercel → 자체 서버 접속 준비

운영 후보 준비와 쓰기 차단/복구·부팅 설정은 [후속 기록](../../../docs/handoff/changes/20261211-db-cutover-preparation.md)을 따른다. 운영용 서비스 예시는 **설치·검증용**이며 임의 enable/start하지 않는다. `web-firewall.py`의 root 실행본은 `/usr/local/libexec/`의 root 소유 파일로 설치한다. DB 계정이 수정할 수 있는 경로의 파일을 root 서비스에서 실행하지 않는다. 전체 재부팅 검증과 실제 전환은 별도다.

상태: 2026-12-11 접속 분리 1단계 후 [HTTPS·Vercel 후보 검증](HTTPS_REVIEW.md)을 완료했다. 시험용 HTTPS 입구와 보호된 Preview만 활성화했으며 운영 DB·운영 Vercel 설정·기존 Caddy·예약은 유지했다. 실제 운영 DB 전환은 아직이다. 자세한 근거는 [1단계 기록](../../../docs/handoff/changes/20261211-database-connection-stage1.md), 전체 적용 조건은 [DB 우선 이전 검토](../../../docs/handoff/changes/20261211-db-first-cutover-review.md)를 따른다.

## 주소의 용도

| 주소 | 용도·현재 상태 |
| --- | --- |
| `https://edu.scjthomas.kr` | 교육부 공통 호스트. 교사광장 전용으로 사용하지 않는다. |
| `https://edu.scjthomas.kr/teachers` | 앱 전체 이전 때 교사광장 화면. 현재 사용자의 Vercel 주소는 유지한다. |
| `https://edu.scjthomas.kr/teachers/_db` | DB 우선 이전 때 Vercel 업무 서버가 사용할 보호된 API 기준 주소. **시험 복원 DB용 HTTPS 입구만 활성화했다. 운영 DB는 연결하지 않았다.** |
| 내부 PostgreSQL·PostgREST | 전용 계정과 Unix 소켓. PostgreSQL TCP 포트를 인터넷에 열지 않는다. |

DB API는 사용자의 로그인 화면이나 PostgreSQL 직접 접속 주소가 아니다. `db()`가 `/rest/v1`을 붙이고 Caddy가 프로그램/호환 접두사를 제거해 PostgREST에 전달한다. 이 경로는 서버만 사용하며 브라우저에 키를 보내거나 `NEXT_PUBLIC_` 설정에 넣지 않는다.

## 접속 설정 분리

`client.env.example`은 **업무 DB 접속의 새 설정 이름만** 보여 준다. 값은 비공개 환경 설정에 보관한다.

- `DATABASE_API_URL`·`DATABASE_API_KEY`를 함께 설정하면 업무 DB만 새 API를 사용한다. 한 값만 있으면 요청 전에 실패하고 기존 DB로 우회하지 않는다.
- 두 값이 없으면 기존 Supabase 업무 DB 접속이 그대로다. 현재 운영 환경은 아직 이 상태다.
- `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY`·`AUTH_SIGNING_KEY`·봇/AI/R2·책임자/담당자 설정을 기존 값으로 유지한다. 기존 DB 키는 식별값 암호화·피드백방 초대 서명에도 쓰이므로 덮어쓰지 않는다.
- `backupStorage()`는 별도의 기존 Supabase Storage 클라이언트를 사용한다. 새 업무 DB에서 읽은 백업을 기존 Storage에 보관할 수 있다. 백업 상태 조회·목록·다운로드 서명도 같은 Storage를 쓴다. 파일을 실제로 옮기기 전에는 Supabase Storage를 종료하지 않는다.
- 새 DB 호출은 지정 출처의 REST 경로로 제한하고 다른 주소 리다이렉트를 거절한다. 새 DB의 저장 실패를 기존 DB 재저장으로 처리하지 않는다.
- `DATABASE_API_SOCKET`은 서버 내부/격리 검증용이다. Vercel에는 넣지 않는다. 기존 격리 모드는 외부용 새 URL/키를 거절하고 준비 모드는 운영 DB 설정을 거절한다.

## 게이트웨이 후보

`gateway.caddy`는 **기존 설정 전체가 아닌 import할 조각**이다. 현재 설치된 Caddy 2.6.2에서 검증했으며 접근 로그 제외 이름은 `skip_log`다. Caddy 2.8 이상을 쓰면 같은 기능의 `log_skip`으로 바꿔 해당 바이너리로 다시 검증한다. [공식 이름 변경 설명](https://caddyserver.com/docs/caddyfile/directives/log_skip)

- `DATABASE_GATEWAY_KEY`는 게이트웨이의 비공개 환경 파일에 보관하고 `DATABASE_API_KEY`와 일치시킨다. 인증이 없는 요청·다른 키는 프록시 진입 전 401이다. 이후 PostgREST의 서명/DB 역할 검증도 유지한다.
- 현재의 격리 API는 외부 네트워크가 없다는 전제의 익명 역할 설정이다. 이를 공개용 정책으로 그대로 승격하지 않는다. 운영 전용 DB/API 역할·JWT·키 권한·인증 없는 직접 소켓 접근 거절을 별도 준비한다.
- `/teachers/_db/rest/v1/*`만 DB로 전달한다. 해당 경로의 일반 접근 로그는 끄고 응답은 `private, no-store`로 둔다. 인증값·SQL 필터/개인 식별값을 로그로 남기지 않는다. 예약 실패 기록과 업무 감사 이력은 계속 유지한다.
- `/teachers/_db`와 그 밖의 예약 경로는 404다. `/teachers/*` 화면·교육부의 다른 프로그램·공통 첫 화면과 경로를 나눠 전달한다.
- 템플릿의 `/run/teachersquare/database-api.sock`는 후보 경로다. 실제 공개 전 소켓 생성/그룹 권한·디렉터리 통과 권한·서비스 시작 의존성을 검증한다. 이번 시험은 DB 전용 계정의 기존 시험 소켓을 사용했다.
- 1단계의 임시 loopback 시험은 종료했다. 후속 [HTTPS 시험](HTTPS_REVIEW.md)에서는 기존 공용 Caddy와 별개인 인증 필수 시험 입구만 활성화했다. 운영용 설정으로 임의 import하거나 현재 시험 DB를 운영으로 승격하지 않는다.

## 순서와 복구

1. **이번 완료:** 접속/Storage 분리, 설정 오류·키 전송·저장 실패 방지, 기존 방식 호환, 실제 서버의 내부 경로와 인증 거절 확인.
2. **[시험 후보 완료](HTTPS_REVIEW.md):** 시험 키·TLS/443·소켓·접근 통제·실제 Vercel 왕복과 로그인·저장·권한·엑셀·백업·실패 복구를 확인했다. 운영 앱/DB 연결은 유지했고 실제 보고를 보내지 않았다. 운영 전용 역할·키·영구 서비스는 다음 검토 대상이다.
3. **최종 자료 준비:** 최신 운영 상태와 다른 개발자의 변경을 확인하고 쓰기·예약·진행 중 요청 통제, 최신 일관된 백업, 별도 운영 DB 복원, 모든 자료·구조·시퀀스 대조, 운영 백업/감시 프로필·복구를 준비한다. 시험 DB를 운영으로 쓰지 않는다.
4. **검토 후 운영 연결:** 새 DB 하나만 쓰도록 전환한다. 기존 HTTP 예약의 실행 위치는 유지할 수 있으나 옛 DB 직접 쓰기·옛 배포의 저장을 차단해야 한다. 새 서버에 같은 예약을 중복 활성화하지 않는다.
5. **운영 확인:** 로그인/PIN 기억·권한·저장·목록·출석·엑셀·첨부·기존 초대·자동 보고·실패 감지와 복구를 확인한다. 전체 앱/도메인 이전과 자동 배포는 이후 단계다.

이 코드는 운영에는 미배포다. 현재 시험 후보/HTTPS 입구만 종료하는 방법은 [시험 종료 절차](HTTPS_REVIEW.md)를 따르고 기존 운영은 유지한다. **새 DB 쓰기 시작 전**에는 새 DB 접속 두 설정을 함께 제거하고 재배포하면 기존 방식으로 돌아간다. **새 DB 쓰기 시작 후**에는 주소만 옛 DB로 되돌리지 않는다. 쓰기를 멈추고 새 기록의 일관된 백업·이관·대조를 먼저 수행한 뒤, 어느 DB를 쓸지 결정한다. 사용자 기록을 옛 백업으로 덮지 않는다.
