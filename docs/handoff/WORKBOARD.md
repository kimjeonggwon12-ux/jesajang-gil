# 작업 현황판 (Codex · Claude · 운영자 공용)

> **규칙:** 작업을 시작하기 전에 이 표에 줄을 추가해서 **커밋·푸시**한다(= 선점). 끝나면 상태와 커밋·배포 ID를 채운다.
> 다른 줄과 **수정 파일이 겹치면** 시작하지 말고 운영자에게 먼저 알린다.
> 개인정보·비밀값은 적지 않는다. 운영 DB 직접 변경은 `OPS_LOG.md`에 따로 적는다.

| ID | 담당 | 작업 | 수정 범위(파일·표) | 브랜치 | 상태 | 커밋 / 배포 ID | 비고 |
|---|---|---|---|---|---|---|---|
| W-001 | Codex | 출석 집계 장애 코드 수정·구조 개선(오류 문구 기록, 반복 실패 알림, policy 검증) | `server/actions/attendance.js`, `server/lib/edu-attendance.js`, `room-attendance.js`, `report-delivery-batch.js`, `edu-delivery.js` | (Codex 기입) | 진행 중 | | INCIDENT_20261126 R4 |
| W-002 | Codex(제안: Claude) | 목사교 교역자 방 = 카드+명단(R1), 청년회 기타 나누기(R2), 장년회#사명자 방(R3) | 위와 같은 파일, `report-room.js` | | 대기 | | W-001과 파일이 겹쳐 Codex가 함께 처리 |
| W-003 | Claude | 11/26 운영 DB 조치 기록·발송 검증·규칙 대조 문서 | `docs/handoff/*` | `claude/ops-record-20261126` | 완료 | (이 커밋) | 코드 변경 없음 |
| W-004 | Claude | 공무 결석자 내려받기 1명 추가(env+위임), 장로회 입장 부서 | `shared/login-options.js`, `app.html`(입장 option 1줄) / DB `teachers`·`education_delegations` | 운영 소스 `dpl_4zrC…` 직접 | 배포 | `dpl_6TVJeKNBbiTZ2tiraaehk8bTgfRS` | OPS_LOG #7~11. 출석 파일 안 건드림. **Codex 다음 후보에 2줄 포함 요청** |
| W-005 | Claude | 아침 7시 휴·활·정·우 카드 중단(cron), 화전단·목사교 출석 글 참석자 이름은 지역 방만 | DB `cron.job` 1 / `server/lib/edu-attendance.js`, `room-attendance.js` (**W-001과 겹침**) | 운영 소스 `dpl_33Mn…` 직접 | 배포 | `dpl_31h23xPRqkcHvizd4DGTgmwkRFkM` | OPS_LOG #12·13, `patches/20261129-att-no-attendee-names.patch`. Codex 후보에 포함 요청 |
| W-006 | Claude(user-3e) | 교육 생성 권한(담당 관리자 1명이 새 모임·정기 교육 생성, 담당 지정은 owner만) | `server/lib/education-access.js`, `server/actions/attendance.js`(**W-001과 겹침**), `app.html` 1줄 | 운영 소스 `dpl_9ZPq…` 직접 | 배포 | `dpl_GjpguDRdiKw3i68Wy1TdJe8rX2Z6` | 운영자 지시 "이번 한 번 예외". OPS_LOG #43, CHANGE_20261130_EDU_CREATOR.md. **Codex 다음 후보에 포함 요청** |
| W-007 | Claude(system32) | 아래 탭 '사례'→'나눔', '함께' 탭을 나눔 안으로 합침(처음 여는 화면은 그대로) | `app.html`만 | 운영 소스 `dpl_43cq…` 직접 | 배포 | `dpl_Bqy51EpEmuTfdgjLwVmeDpj198ox` | 총무님 지시, OPS_LOG #64. **B 미반영** |
| W-008 | Claude(system32-b4) | 상담 미만 = '전도 계획표' 전용 칸 14개(4묶음, 칸 안 예시), 상담 이상은 수업 계획표 그대로. 제미나이 초안 → Claude 점검 | `shared/lesson-plan.mjs`·`lesson-plan-ui.mjs`(+`.d.mts`), `server/actions/target-room.js`(저장·읽기 칸 = 두 표 합집합), `app.html`(planWordOf, 이름표 3곳), B `LessonPlan`·`TargetDetail`·`ClassicPersonDetail`·`RoomView`(stage 전달) | 운영 소스 `dpl_Bqy5…` 직접 | 배포 | `dpl_8jvYxhQRWMDDNVEMpiUr8iHKY8x9` | 사용자 지시. DB 변경 없음(같은 JSON에 새 키). A·B(next-app) 둘 다 운영 소스에 반영. **기준 브랜치 `codex/ab-education-baseline-20261116`엔 수업 계획표 자체가 없어 적용 불가** → `patches/20261202-evangelism-plan.patch`. Codex 다음 후보에 포함 요청 |
| W-009 | Claude(system32-b4) | 교역자 출석 글(교사 재적 기준) 재적에서 김제·남원·완주 지역 제외, **모임 날짜 2026-12-10부터** | `server/lib/room-attendance.js` `kyoRoster`만(**W-001과 겹침**) | 운영 소스 `dpl_Gpmb…` 직접 | 배포 | `dpl_4kJqLfURTwJBTZZoXTvY9pba7B6w` | 총무님 지시. DB 변경 없음. **Codex 다음 후보에 포함 요청** |
| W-010 | Claude(system32-6e) | 아래 탭 '성경'(나의교실 다음) — 개역한글 읽기·장절/낱말 찾기. 제미나이가 화면, Claude가 자료·점검·연결 | 새 폴더 `bible/`, `app.html`(탭·칸·CSS), B `classic-navigation.mjs`·`classic-icons.json`·`(member)/bible/page.tsx`, `shared/pilot-paths.mjs` | 운영 소스 `dpl_4kJq…` 직접 | 배포 | `dpl_c8ADt93brUQGfzG1ByNKEUTxY2VP` | B 코드도 같은 배포에 포함(B 빌드·화면은 미확인). 서버·DB 변경 없음. **Codex 다음 후보에 포함 요청** |
| W-011 | Claude(system32-d8) | 아래 탭 '나눔'→'자랑'(이름만, 안쪽 '열매 나눔'·'소감·건의'는 그대로) | `app.html` 3줄, B `classic-navigation.mjs`·`Community.tsx` 제목 | 운영 소스 `dpl_GYHq…` 직접 | 배포 | `dpl_59KCZYQQ8Cuz9ojWAAhsNyjePYgQ` | 사용자 지시, OPS_LOG #72. B 빌드·화면 미확인 |
| W-012 | Claude(system32-ce) | 내일의양식 방 글 양식(번호 제목 + 바로가기 링크 + 설명) | `server/lib/daily-bread.js` `breadText`만 | 운영 소스 `dpl_59KC…` 직접 | 배포 | `dpl_7gbyUNiNFWXzaQtnCb7c7s2yvb8F` | 사용자 지시, OPS_LOG #73. 서버 예약 기능이라 B 해당 없음 |
| W-013 | Claude(system32-c4) | 성경 탭 중요 성구에 과목 이름 주 | `bible/bible.js`·`bible.css`·`key-lessons.json`(새 파일) | 운영 소스 `dpl_7gby…` 직접 | 배포 | `dpl_6DaihGcMx3kdLQqpbSnvGe42wj91` | 사용자 지시, OPS_LOG #77. B는 같은 화면을 띄움(B 화면 미확인). **Codex 다음 후보에 포함 요청** |
| W-014 | Claude(system32-c4) | 교육 생성 담당 1명 추가(W-006과 같은 권한) | `server/lib/education-access.js` 1줄 | 운영 소스 `dpl_6Dai…` 직접 | 배포 | `dpl_8rBDkeVTzhxKzwGMNz68LpUmyjka` | 운영자 지시, OPS_LOG #78. 기존 교육 위임은 대기. **Codex 다음 후보에 포함 요청** |
| W-015 | Claude(system32-75) | 성경 탭 위에 상표 글씨 "교사들의 성경" | `bible/bible.html`(SVG)·`bible/bible.css` | 운영 소스 `dpl_8rBDkeVTzhxKzwGMNz68LpUmyjka` 직접 | 배포 | `dpl_GL6GMavCZS4jgzuXt1MDNa9sggbc` | 사용자 지시, OPS_LOG #80~#82. B는 같은 화면을 띄움(B 화면 미확인). **Codex 다음 후보에 포함 요청** |
| W-016 | Claude(system32-18) | 출석 글 방 범위: 전 부서 방은 화전단·목사교·금요 교사 교육만, 다른 모임은 모임 부서 방에만(부서 칸 → 없으면 제목의 부서 이름 하나, '전체'·모름 = 방에 안 올림). 금요 교사 교육은 교역자 방 X + 24부서 카드(#24부서 방만). 2차: 부서 전체 방·청년회#교육 방의 지역별 글 표(regionTexts) 삭제 — 노란 카드 표와 같은 내용 | `server/lib/room-attendance.js`·`edu-attendance.js`(**W-001과 겹침**) | 운영 소스 `dpl_A8yM…` 직접 | 배포 | `dpl_Bc7qyMMcNPshVG6iwY2Hsp8Uy5MR` | 사용자 지시 12/8. 운영 DB 읽기 전용 모의 실행으로 최근 8개 모임 전·후 방 목록 확인. `patches/20261208-att-room-scope.patch` + `20261208-att-room-scope-2-dup-table.mjs`. **Codex 다음 후보에 포함 요청** |

## 상태 값
`대기` → `진행 중` → `검토` → `배포` → `완료` / `보류`
