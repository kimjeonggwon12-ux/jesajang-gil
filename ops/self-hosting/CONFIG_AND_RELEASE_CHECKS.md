# 운영 설정 반입과 교체·복귀 준비 검사

현재 운영은 Vercel Next.js와 자체 서버 PostgreSQL이다. 아래 도구는 설정 반입과 **격리된 준비 앱 교체 연습**용이며 운영을 자동 변경하지 않는다.

## 원본 설정 검사

Node.js 24의 `parseEnv`를 사용한다. 파일을 쉘로 실행하지 않고 달러·해시·따옴표·여러 줄 JSON 값을 치환 없이 보존한다. UTF-8 BOM을 허용하고 값은 출력하지 않는다. 입력은 비공개 일반 파일이어야 하며 심볼릭 링크·공개 읽기 권한·1MiB 초과 파일은 거절한다.

```sh
node ops/self-hosting/config-check.mjs source /private/incoming.env
node ops/self-hosting/config-check.mjs source /private/combined.env --out /private/new.checked.json
node ops/self-hosting/config-check.mjs runtime /private/combined-runtime.json
```

- `source`는 양식의 14개 항목을 검사한다. 한 담당자가 14개를 모두 갖고 있어야 한다는 뜻이 아니다. 기존 보관 자료와 받은 파일로 **전체 설정을 구성한 뒤** 검사한다. 부분 파일은 운영 실행 설정이 아니며 명시적인 빈 값과 아직 모르는 값을 구분한다.
- `runtime`은 원본 설정에 이미 확보한 자체 DB·사진/첨부 R2·암호화 백업·예약 인증·실행 경로를 합친 뒤 검사한다. DB는 `https://edu.scjthomas.kr/teachers/_db`, 앱은 `https://edu.scjthomas.kr/teachers`, 빌드 경로는 `/teachers`, 모드는 `SCJ_PREPARATION_MODE=0`이어야 한다. 시험 표식이 섞이면 거절한다.
- `SUPABASE_URL` 호환 필드는 새 DB API 주소로 파생한다. 삭제된 Supabase 주소를 되살리지 않는다. **기존 `SUPABASE_SERVICE_ROLE_KEY` 문자열은 암호화/초대에 계속 필요하므로 유지한다.**
- 허용된 설정만 반입하고 외부 파일의 `NODE_OPTIONS` 등은 가져오지 않는다. 정책은 현재 공통 서버와 같은 파서로 검사한 뒤 환경 변수를 즉시 원복한다. 사진과 비공개 첨부 버킷이 같은 구성은 거절한다.
- `--out`은 저장소 밖 권한 700 폴더에 새 JSON을 권한 600으로 만든다. 기존 파일은 덮지 않는다. 보관 JSON은 Quadlet의 활성 `EnvironmentFile`이 아니며 실행 설정을 자동 교체하지 않는다.
- 결과의 `productionIdentityVerified:false`는 형식 검사가 운영 키의 동일성·로그인·외부 연동을 증명하지 않는다는 뜻이다. 격리 시험용 키를 운영 원본으로 사용하지 않는다.

14개에는 비밀키 외에 보고방·책임자·교육/다운로드 정책과 감시 해시도 포함된다. [요청 문서](../../docs/handoff/SERVER_MIGRATION_ENV_REQUEST.md)의 보유 상태를 먼저 확인한다. 실제 값은 Git/채팅에 넣지 않는다. 원본 반입 후 앱 키도 전용 비공개 설정 및 외부 암호화 복구 사본에 포함해야 한다. DB 백업 성공만으로 아직 반입하지 않은 앱 키까지 복구 가능하다고 판정하지 않는다.

## 실제 교체 실패·복귀 연습

`rehearse-release.py`는 고정 이미지의 Next.js 준비 사본 두 개를 임시 Caddy로 교체한다. 사용자 A/B 분기나 실제 운영 자동 배포 도구가 아니다.

- 전용 앱 계정·새 `/srv/scj/apps/teachersquare/validation/release-rehearsal-*` 폴더·빈 `127.0.0.1:18083`만 허용한다.
- 두 앱은 준비 모드, 네트워크/운영 키 없음, 읽기 전용 루트·권한 제거 상태다. 운영 Caddy·기존 준비 앱·DB·예약은 바꾸지 않는다.
- 시작 실패/잘못된 프록시 설정은 전환 전에 거절한다. 사전 확인 직후 후보를 실제 중단해 이전 응답/설정으로 복귀하는지 확인하고 정상 교체·명시적 복귀도 검증한다.
- 종료 시 연습이 만든 정확한 컨테이너와 임시 프록시만 정리한다. 전체 정리/이미지 자동 갱신을 하지 않는다. 기존 준비 앱 PID·이미지도 대조한다.
- Next 캐시는 전용 바인드 폴더를 사용한다. 이미지에 약 254MB 캐시가 있어 128MiB tmpfs에 복사하면 기동이 실패할 수 있다. 디스크 전체 정리로 대응하지 않는다.

2026-12-11 08:54 KST 이미지 `698435389f9d487bbb5909308033b9fbe6d5ec9e0e016c8d17eed4e04cb6f100`로 실제 연습 10개를 통과했다. 시험 컨테이너와 18083 수신을 정리했고 기존 준비 앱은 유지했다. 실제 로그인·저장·외부 수신·휴대전화 설치 앱 검증은 별도다.

## 실제 주소 전환 때 함께 인계할 대상

예약 실행자는 서버지만 HTTP 대상 4개는 아직 Vercel `/api`다. `jobs/run.py`의 허용 URL 검사와 전용 설정을 같이 변경해야 한다. URL만 바꾸면 거절된다. 기존 전송/미확정 기록을 유지하고 실행자를 중복 활성화하지 않는다.

`tools/backup-watch.mjs`도 아직 Vercel `/api/backup-health`를 호출한다. 실제 이전 때 새 `/teachers/api/backup-health`와 기존 인증으로 확인한 뒤 인계한다. Telegram 웹훅·QR/초대·보고 링크도 확인하며 활성 발송 경로는 하나만 유지한다. 지금은 바꾸지 않는다.

새 출처로 로그인/PIN 기억·기기 초안·PWA가 자동 이동한다고 가정하지 않는다. 구주소 호환과 실기기 확인 전에 Vercel을 없애지 않고 인증 토큰을 URL에 붙이지 않는다.

## 원본 JSON의 실제 앱 기동

[원본 설정 후보 검증](../../docs/handoff/changes/20261211-original-runtime-verification.md)을 기준으로 한다. `Containerfile`은 `node --import ./ops/self-hosting/runtime-preload.mjs`를 먼저 실행하며 `SCJ_RUNTIME_CONFIG`가 가리키는 비공개 JSON 원문을 모듈 평가 전에 주입한다. 빈 줄/따옴표/개행을 `.env`로 다시 변환하지 않는다.

실제 DB 대조는 `SCJ_READ_ONLY_REVIEW`의 전송 차단을 사용하고, 저장 검증은 네트워크 없는 시험 DB 소켓을 사용한다. 시험 표식이 있는 JSON은 운영 설정 검사에서 거절한다. 읽기 프로필을 생산용으로 복사해 차단 표식만 지우는 방식으로 전환하지 않는다.

현재 서버에서 확인한 실행 조건은 명시적 `slirp4netns:allow_host_loopback=true,enable_ipv6=false`, `edu.scjthomas.kr:10.0.2.2` 호스트 연결과 배포 관리자가 정한 `NODE_OPTIONS=--dns-result-order=ipv4first --no-network-family-autoselection`이다. 외부 설정 파일의 실행 제어 옵션을 가져오지 않는다. 기존 준비 Quadlet을 임의로 운영 서비스로 바꾸지 않으며, 실제 서비스 정의/공개 전환은 별도로 검증한다.
