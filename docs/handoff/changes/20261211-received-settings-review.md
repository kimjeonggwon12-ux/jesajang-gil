# 기존 메모 수신 설정 확인

2026-12-11 09:24 KST, Codex. 사용자 요청으로 Telegram의 원 담당자 대화에서 09:19에 전달된 기존 운영 메모를 읽었다. 메시지를 보내거나 지우지 않았으며 운영 설정은 바꾸지 않았다. 메모 안의 옛 Vercel/Supabase 개발 지시는 현재 작업 지침으로 적용하지 않는다.

## 확인한 항목

| 항목 | 결과 |
| --- | --- |
| Gemini API 키 후보 | 비공개 파일에 권한 600으로 저장했다. 공식 Gemini API에 키를 헤더로 전달한 `GET /v1beta/models?pageSize=1`이 **HTTP 200**, 모델 1개를 반환했다. 모델 조회 인증만 확인했으며 실제 답변 생성·할당량/결제·현재 Vercel 원본과의 동일성 검증은 별도다. 새 키를 만들거나 운영 키를 교체하지 않았다. |
| Supabase access token | 메모에 관리용 개인 접근 토큰이 있다. 필요한 기존 `SUPABASE_SERVICE_ROLE_KEY`로 대신 쓰지 않는다. 다른 프로그램의 토큰은 별도 보관/조회에 사용하지 않았다. 삭제한 Supabase 프로젝트로 접속하지 않았다. |
| Cloudflare/R2 | 메모에 관련 키가 있지만 새 서버의 전용 R2 설정은 이미 확보했다. 기존 검증 설정을 교체하거나 다른 버킷에 접근하지 않았다. |
| Telegram 봇 토큰 2개 | 해당 메모에서 확인되지 않았다. 기존 원본 확보가 필요하다. |
| 로그인 서명·기존 서비스 키 | 해당 메모에서 확인되지 않았다. `AUTH_SIGNING_KEY`와 기존 `SUPABASE_SERVICE_ROLE_KEY` 원본/후보 확인은 계속 필요하다. |

## 보관·검증 범위

키 값은 도구 출력·채팅·Git에 적지 않았다. 대화 전체의 임시 추출은 필요한 Gemini 후보만 분리한 뒤 삭제했다. 다른 프로그램의 자격정보는 추출 보관하지 않았다. 남긴 후보와 값 없는 결과는 Git 밖 `artifacts/teacher-host-deploy-preparation-20261211/received-settings/`에 있으며 폴더 700·파일 600이다.

비공개 증적은 `received-gemini.candidate.private.json`, `received-settings-summary.json`, `gemini-readonly-check.json`이다. 모델 조회 1회 외 생성 요청은 **0건**이며 상담 원문/개인 자료를 Google에 보내지 않았다. 운영 배포·DB·봇·예약·발송·공개 경로 변경은 없다.

후속 작업에서는 이 후보를 확보 상태에 반영하고 기존 키 원본·봇 토큰·현재 보고/권한 설정을 대조한다. 인증 성공만으로 전체 이전 완료나 현재 운영과 동일한 Gemini 키라고 기록하지 않는다.
