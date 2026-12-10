# 운영 HTTP 예약

현재 상태는 [2026-12-11 이전 기록](../../../docs/handoff/changes/20261211-supabase-runtime-exit.md)을 따른다. 이미 운영 중이므로 설치/enable 명령을 다른 서버에 무작정 반복하지 않는다.

- 전용 사용자 `jobs-teachersquare`, 상태 폴더 `/var/lib/scj/teachersquare-jobs` 권한 700.
- 실행 파일 `/usr/local/libexec/teachersquare-jobs/run.py`, 설정 `/etc/scj/teachersquare-jobs/<작업명>.json` 권한 600/root 소유. `LoadCredential`로만 전달한다.
- 설정 형식은 `{ "url": "https://jesajang-gil.vercel.app/api", "body": { "action": "기존 action", "key": "비공개 예약 키" }, "calendar": "해당 타이머와 같은 시각" }`. 실제 값은 Git 밖 복구 묶음에 있다.
- `teachersquare-job@.service`와 각 타이머는 실제 설치본이다. 활성 예약은 4개이며, 이전 Supabase cron은 비활성으로 보존했다.
- `run.py <작업명> --check`는 주간 백업이면 상태만 조회한다. 다른 작업은 API의 GET 연결만 확인하며 실제 action 인증/보고 결과까지 검증한 것은 아니다. 실제 예약 결과는 별도로 확인한다.
- 각 작업의 JSON 상태와 비공개 응답은 원인을 조사할 수 있도록 보존한다. `needs_review`/`unconfirmed`를 발송 완료로 해석하거나 강제 재전송하지 않는다. systemd 실패가 곧 보고 미수신을 뜻하지 않는다.
- 한 작업이 5분 넘게 걸리면 같은 서비스의 다음 타이머는 겹쳐 실행하지 않는다. 재부팅 뒤 과거 실행은 재생하지 않는다. 기존 업무별 누락 점검/전송 원장 정책도 유지한다.

예약 변경은 기존 타이머 중지·진행 중 요청/발송 원장 확인·수정·검증·단일 활성 경로 확인 순서로 진행한다. 이름·주기·수신방·본문은 일반 배포에서 임의로 바꾸지 않는다. 장애 시 해당 타이머만 중지하고 최신 자료와 상태를 보존한다. Supabase 예약을 동시에 켜지 않는다.
