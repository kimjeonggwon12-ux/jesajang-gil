# 구형 앱 진입 보완과 검색 노출 차단

2026-12-11 KST, Codex. 사이트 이전 마무리와 사용자의 “별도 요청이 없으면 모든 신규 사이트는 검색에 노출하지 않는다”는 지시를 반영한다.

## 구형 HTML 주소

새 서버 `/teachers/app.html`에서 클라이언트가 `/teachers`까지 포함한 경로를 옛 주소 해석기에 넘겨 일반 홈으로 빠지는 차이가 있었다. 계정/사진 초안/학습 자료의 전달은 정상이며 DB 자료 손실 문제가 아니다.

`LegacyEntry`에서 업무 경로를 `appRelativePath`로 해석한다. 검색/해시를 정리할 때는 브라우저의 실제 경로 `/teachers/...`를 유지한다. Next Router의 목적지에는 업무 경로만 전달한다. 구형 독립 화면도 같은 기준으로 해석한다. 기존 루트 Vercel 호환 입구는 수정하지 않는다.

로컬 `/teachers` 브라우저에서 아래 6개가 통과했다. API를 401로 고정해 운영 DB/발송에 접근하지 않는 진입 검사다. 기존 공개 파일도 같은 기준 경로로 생성해야 QR 연결 스크립트·앱 아이콘·워커 범위가 일치한다.

| 진입 | 도착 |
| --- | --- |
| `/app.html` | `/teachers/activities` |
| `/app.html#admin` | `/teachers/admin` |
| `/app.html#attend=MTFICTIONAL` | `/teachers/attend?meeting=MTFICTIONAL` |
| `/app.html#room=DEMO1234` | `/teachers/rooms?code=DEMO1234` |
| `/home.html` | `/teachers/home.html` 독립 화면 |
| `/admin.html` | `/teachers/admin-home.html` 독립 화면 |

관련 현재 전환/기기 자료 검사 9개와 TypeScript도 통과했다. 종료된 A/B 전용 과거 검사 파일은 삭제된 pilot 모듈을 참조하므로 현재 검증으로 사용하지 않는다. 로컬 dev가 자동 추가한 영문 AGENTS 블록은 이번 변경에 포함하지 않는다.

## 기본 검색 차단

- 전역 Codex 지침, 프로젝트 `AGENTS.md`, `CLAUDE.md`에 기본 검색 차단을 기록했다. 별도 승인 없이 사이트맵/검색엔진 등록/차단 해제를 추가하지 않는다. 로그인·담당 범위 검사는 계속 유지한다.
- 기존/새 사이트 모두 실제 HTTP `X-Robots-Tag: noindex, nofollow, noarchive`를 확인했다. Next.js 메타에도 `noarchive`를 명시하고 `/teachers/robots.txt`를 추가한다.
- 검색봇이 조회하는 **호스트 루트** `https://edu.scjthomas.kr/robots.txt`는 Caddy에서 `User-agent: *`, `Disallow: /`를 HTTP 200으로 제공한다. 공개되는 폴더에는 이 파일만 둔다. `ops/self-hosting/noindex.caddy`·`robots.txt`가 해당 구성이다. 교육부 호스트의 신규 프로그램도 별도 요청이 없으면 같은 기본 정책을 따른다.
- 실제 루트 robots 200/전체 차단·앱 응답 noindex·무인증 DB API 401을 확인했다. 처음 설정 후보의 구문 오류는 기존 설정으로 복귀한 뒤 수정해 재읽기했으며 DB/업무/예약을 재생성하거나 중단하지 않았다.

앱 배포는 공동 기준의 검증된 커밋을 사용한다. DB 구조·키·회원/PIN·활동·상담·출석·보고 수신 원장을 바꾸지 않는다. 실제 적용 커밋/이미지와 이후 운영 브라우저 결과는 아래 후속 결과와 서버 release 상태가 기준이다.
