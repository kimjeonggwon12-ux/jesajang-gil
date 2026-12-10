# 운영 DB 직접 변경 기록

운영 DB(Supabase 프로젝트 Teacher-squar)에 **코드 배포 없이 직접** 넣거나 고친 내용을 모두 적는다. 누가(어느 AI/사람), 언제, 어느 표의 어느 열쇠를, 왜, 어떻게 되돌리는지를 적는다.
실명·고유번호·연락처·PIN 값은 적지 않는다. 대상자는 DB 안에서 찾을 수 있는 열쇠(표·열·시각·kind)로만 가리킨다.

## 2026-11-26 (Claude, 운영자 요청)

| # | 시각(KST) | 표 | 내용 | 이유 | 되돌리기 |
|---|---|---|---|---|---|
| 1 | (오후, 정확한 시각 기록 없음) | `attend_records` | 목요 사명자 교육(`MT261126081123664`)에 교사 2명 출석 행 추가. `method='관리자처리'`, `at='2026-11-26 09:00:00'`, `late=''`, `record_id` = `AT26112609000000000xx` 형식 | 핀 장애로 QR 출석을 못 한 교사를 운영자가 출석 처리하라고 지시 | `delete from attend_records where meeting_id='MT261126081123664' and method='관리자처리'` |
| 2 | 15:09 | `member_pins`, `pin_enrollment_attempts`, `roster_changes` | 교사 1명 임시 PIN 발급(첫 등록 실패). 실패 기록 1행 삭제. `roster_changes` kind `PIN 임시 발급` 1행 | 직접 신고, 등록 실패 | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 3 | 17:35 | `member_pins`, `roster_changes` | 같은 날 14:57에 임시 PIN을 받은 교사 1명에게 임시 PIN을 다시 발급. 사유 `임시 PIN 재발급` | 첫 임시 PIN을 전달받지 못함 | 위와 같음 |
| 4 | 20:40 | `member_pins`, `roster_changes` | 교사 1명 PIN 분실, 임시 PIN 발급. 사유 `직접 신고 - PIN 분실, 임시 PIN` | 직접 신고 | 위와 같음 |
| 5 | 22:0x | `edu_roster_policy` | **`roster_key='목요사명자'` 행 추가**. 값은 `월요모임` 행과 같음: `excluded_positions=[원장]`, `always_present_nids` 2명, `dept_overrides` 2명(협력교회). `source_note`에 사유 기록 | 이 행이 없어서 `eduFor()`가 "교육 집계 예외 설정이 준비되지 않았어요"로 throw → 10:20 오전 마감부터 방별 출석 전부 중단(아래 사고 기록) | `delete from edu_roster_policy where roster_key='목요사명자'`. **지우면 목요 집계가 다시 멈춤** |
| 6 | 23:0x | `report_rooms` | `dept='장년회#사명자'`, 방 '도마장년 사명자' 연결(`active=true`) | 운영자 요청: 장년회 전체 방과 같은 화요·목요 출석 묶음을 장년 사명자 방에도. **지금 코드로는 이 열쇠로 아무것도 안 감(발송 없이 확인)**. 코드 반영 대기(아래 요청 R3) | `update report_rooms set active=false where dept='장년회#사명자'` |

- 2~4의 `roster_changes.actor_name`은 운영자 계정 이름으로 남겼다(작업은 Claude가 함). 같은 날 14:57에 4명에게 나간 `PIN 임시 발급` 기록은 다른 작업자의 것이다.
- PIN 해시 방식은 운영 `server/actions/pins.js`와 같다(scrypt 32바이트, salt 16바이트 hex, `ver`=UUID). DB의 해시와 발급한 값이 맞는지 대조해서 확인했다.

## 2026-11-27 (Claude, 운영자 요청)

| # | 시각(KST) | 표·설정 | 내용 | 이유 | 되돌리기 |
|---|---|---|---|---|---|
| 7 | 10:4x | `education_delegations` | 전도부 서무 1명(관리자 명단에 있음)에게 정기 교육 3개(화요전도단·목요 사명자·금요 교사, `scope_type='series'`)의 `permissions=['reports']` 위임 3행. `actor_nid`=운영자 | 공무 결석자 화면 조회(canRead) | `update education_delegations set revoked=true where actor_nid=<운영자> and permissions='{reports}' and updated_at::date='2026-11-27'` |
| 8 | 10:46 | Vercel env `EDU_EXCUSED_EXPORT_NIDS`(Production) | 위 1명의 고유번호 1개. 운영자(owner)와 이 사람만 공무 결석자 엑셀 내려받기 | 운영자 요청("나랑 둘") | env 삭제 후 재배포 |
| 9 | 10:47 | Vercel | `dpl_4zrC…`(11/26 22:49 Codex) **소스 그대로** redeploy(env 반영) → `dpl_EQCw…` | env 반영 | — |
| 10 | 10:50 | Vercel 배포 `dpl_6TVJeKNBbiTZ2tiraaehk8bTgfRS` | `dpl_4zrC…` 운영 소스 + **2줄 변경**: `shared/login-options.js` LOGIN_DEPTS에 `'장로회'`(교역자 뒤), `app.html` 입장 부서 `<option>장로회</option>` | 운영자 요청: 장로도 입장 부서 선택 | `dpl_4zrC…`/`dpl_EQCw…` 로 promote. **다음 배포 후보에 이 2줄을 포함해 주세요** |
| 11 | 10:5x | `teachers`, `roster_changes` | 목요 사명자 재적의 `dept='장로회'` 3명을 교사 명단에 추가(dept·region·affiliation·note='장로회', tier 활동교사). `roster_changes` kind `교사 추가` 3행 | 장로가 교사광장 전체 기능 사용 | `delete from teachers where dept='장로회'` |

- 11: 교사 명단 엑셀을 다시 반영하면 엑셀에 없는 장로 3명이 '빠질 사람'으로 나온다. 반영 화면에서 '남기기'를 고르거나 엑셀에 넣어야 한다.
- 장로회는 대부분의 통계 부서 목록(교자장부청)에 없어 부서별 수치에는 잡히지 않는다(의도: 사용만 허용).

## 앞으로 적는 방법

새 줄을 맨 아래 날짜 묶음에 추가한다. SQL 원문이 필요하면 값(개인정보)을 빼고 형태만 적는다.

## 2026-11-27 19:03 운영 배포 (Claude, 사용자 지시)
- 공무 결석 보고 공무 항목 고르기 화면 수정, app.html만 변경.
- 상세: CHANGE_20261127_EXS_REASON_UI.md
- 복귀: dpl_6TVJ…

## 2026-11-29 (Claude, 운영자 요청)

| # | 시각(KST) | 표·설정 | 내용 | 이유 | 되돌리기 |
|---|---|---|---|---|---|
| 12 | 14:4x | `cron.job` jobid 1 `ts-daily-summary`(매일 07:00 KST → `tsDailySummary`) | `cron.alter_job(1, active => false)` | 운영자: 아침 7시 '교사 활동 현황'(휴·활·정·우 막대) 카드 중단 | `select cron.alter_job(1, active => true)` |
| 13 | 14:4x | Vercel 배포 `dpl_31h23xPRqkcHvizd4DGTgmwkRFkM` | `dpl_33Mn…`(11/27 19:03) 운영 소스 + `server/lib/edu-attendance.js`·`room-attendance.js` 변경. 원문 `patches/20261129-att-no-attendee-names.patch` | 운영자: 화전단·목사교 출석 글에서 **참석자 이름은 지역 방 글에만**, 그 밖의 방(부서 전체·청년회#교육·#교육 방·교역자 방·#중진/#24부서)은 지각·공무·불참만 | `dpl_33Mn…` promote |

- 13 세부: `sectionLines(..., withCame=true)`(지역 방 = 그대로, `kyoTexts`만 false) · `deptListTexts` 참석자 줄 삭제 · `buildJungjinReport` 참석자 줄은 월요모임만 · `kyoRoomText` 참석자 줄 삭제 · 화전단 `regionTexts`(부서 전체 방에 모아 보내는 지역 글)는 정상 출석자 이름 없이(지각자 이름은 남김). 지역 방 글은 화전단·목사교 모두 출석자 이름 그대로.
- 13 검증: 11/24 화전단·11/26 목사교 최종을 발송 없이 생성. 지역 방 외 참석자 명단 0, 지역 방 참석자 명단 유지(화전단 41·목사교 56 블록).
- **W-001(Codex) 파일과 겹침.** Codex가 3일간 배포·푸시가 없고 12/1(화) 화전단 전에 운영자가 직접 지시해서 운영 최신본 위에 최소 변경으로 반영했다. **Codex 다음 후보에 위 patch와 #10(장로회 2줄)을 포함해 주세요.**

## 2026-11-29~30 (Claude, 운영자 요청)

| # | 시각(KST) | 표·설정 | 내용 | 이유 | 되돌리기 |
|---|---|---|---|---|---|
| 14 | 11/29 | Vercel env `EDU_ATTENDANCE_TEST_CHAT`(Production) = 나만의 교사광장 시험 방 | `dpl_31h23x…` 소스 그대로 redeploy | 교육 출석 글 시험 방 발송(`tsEduAttTest`)이 이 값이 없어 거절됨 | env 삭제 후 재배포 |
| 15 | 11/30 | Vercel 배포 `dpl_4mSWYcbMWMzPwBb8S92nknZwYhZJ` | 직전 운영 소스 + `app.html` `actAdHtml()` 첫 줄 `return ''`, `next-app/.../ActivityAds.tsx` `return null` | 운영자: '교사님! 지금 어서 피드백방을 만드세요' 알림판(내 활동 보고·피드백방 탭 위) 없앰. 섭외자 칸의 '피드백방을 만드세요' 단추는 그대로 | 이전 운영 배포 promote |
| 16 | 11/30 | Vercel 배포 `dpl_Faagcfjo7b9u6g2j8jogJSxS8TGZ` | `app.html` 광장 맨 위 '신청 받는 행사': 카드 → 1열 한 줄(D-day·제목·NEW + 작은 '스탭 신청'·'참석 신청' 단추, 기능 같음). '앱 설치 QR(휴대폰 카메라로 찍어 주세요)' 카드 없앰(`if (0)`) | 운영자: 광고만 한 줄로, QR 안내 지움 | `dpl_4mSW…` promote |
| 17 | 11/30 | Vercel 배포 `dpl_AShdqEqhr83copwbBZ5us4LrkAk7` | `app.html`: 나의 교실 탭 줄에서 '피드백방' 탭 뺌(`ACT_PAGES`; 방·초대 링크·섭외자 칸에서 열기는 그대로) · 달력(`#calFull`) 굵은 초록 테두리 · '📅 전도 일정' 제목 지움(문의·일정 추가 단추 남김) · 12/26까지 입장 때 눈 내림+성탄 인사(접속마다 1번, `xmasEnter`)와 머리줄 전구 | 운영자 요청 | `dpl_Faag…` promote. 성탄 효과는 12/27부터 저절로 꺼짐 |
| 18 | 11/30 | Vercel 배포 `dpl_F35Yi1GNp2R148FUQfJM7xsqP7ie` | `app.html`: 성탄 전구를 PC 머리줄(광장 앱바·다른 탭 dk-nav)에도 · '신청 받는 행사' 줄 새 디자인(달력 날짜 칸·D-day·장소·작은 신청 단추, 위에 '🙋 신청 받는 행사 N' 제목) | 운영자 요청 | `dpl_AShd…` promote |
| 19 | 11/30 | Vercel 배포 `dpl_3DBa5kis3QgboMAVYiC5TT9ukFCE` | `app.html` 나의 교실: 섭외자 칸 → 중간 화면 없이 바로 피드백방(`erTile`→`trOpen(id, tab)`). 담당 교사는 방 탭에서 기능 그대로(피드백 기록·단계향상·감동주기·HEARTS·개강 계획·종합 = 예전 중간 화면 `erCellBodyHtml`/`erMasterHtml`, 활동 이력 = 게이지+교육 제목+이력 표). 방 첫 탭 = 수업 계획표(강조), AI 탭에 AI 표시, 초대 탭 맨 뒤, 머리줄에 재보고·사례로 남기기, 보고 완료 칩 없앰, 다른 탭에서도 새 대화 확인(대화 탭 숫자). 초대받은 분은 예전처럼 읽기만 | 운영자 요청 | `dpl_F35Y…` promote |
| 20 | 11/30 | Vercel 배포 `dpl_kHutHzRTiwnRZb7fJpvCPJCc8wXc` | `app.html` 달력 크리스마스(`html.xm`, 12/26까지): 초록 테두리+빨간 바깥 줄, 위 전구 줄, 제목 🎄·❄, 24·25일 칸 분홍·25일 🎁 | 운영자 요청 | `dpl_3DBa…` promote(12/27부터 저절로 꺼짐) |
| 21 | 11/30 | Vercel 배포 `dpl_6spMGQePFpqoSpcYAzGKYhQEVLuW` | `app.html` 피드백방 탭: 아이콘 뺌(AI 표시는 둠), 순서 초대·수업 계획표·대화·피드백 기록·AI 5개, 여러 줄로 한 화면에, 활동 이력 탭 없애고 수업 계획표 아래에 이어서 | 운영자 요청 | `dpl_kHut…` promote |
| 22 | 11/30 | Vercel 배포 `dpl_7VZqnG1qmo4JxdxgZQmZHcFf1aKQ` | `app.html` 광장 광고·공지 칸 숨김(`#pzAdTitle, #calAds`), 새 글 숫자에서 광고 뺌 | 운영자 요청 | `dpl_6spM…` promote |
| 23 | 11/30 | Vercel 배포 `dpl_Fj7H8e6QD5JzgCxaPtEe7cBM5U77` | `app.html` 달력 위 "🗓️ 달력" 접기 머리 숨김(달력 늘 펼침), 행사 줄 위 "신청 받는 행사" 제목 뺌 | 운영자 요청 | `dpl_7VZq…` promote |

- 참고: 15:28 다른 Claude 세션(user-3e)이 크리스마스 장식 배포 `dpl_B8kK…`(별도 script: 고정 전구·캔버스 눈·트리)를 했으나 15:29 `dpl_kHut…`부터 이 세션 소스로 덮임. 그 세션이 손 뗌, 이 세션의 `html.xm` 장식만 유지.
| 24 | 11/30 | Vercel 배포 `dpl_62SwDMrFZNF7JrvjgeNZcbB9EEec` | `app.html` 광장 달력 옆 '⭐ 이번 주 일정' 칸(`.pz-week`) 숨김 → 달력 전체 폭 | 운영자 요청 | `dpl_Fj7H…` promote |
| 25 | 11/30 | Vercel 배포 `dpl_4HzTxsfWdo2E98ppkNQhVVeNENyi` | `app.html` 피드백방 초대 탭: 초대 링크 만들기 맨 위+안내 아래 → 이름으로 초대(설명 뺌) → 초대할 분(아직 안 들어온 인교섬협) 노란 상자 → 이 방에 있는 분 진한 제목 줄 | 운영자 요청 | `dpl_62Sw…` promote |
| 26 | 11/30 | Vercel 배포 `dpl_HWQX8hkLg4CWVxTJK372jsGTEYgA` | `app.html` 달력: 오늘 단추 숨김, 요일 크게, 일정 칩 강조, 달력 장식 전구→캔디케인 줄. PC(1024px 이상): 월 제목 30px, 요일 17px, 칩 13px, 부서 탭 전체 이름(전도부·교역자·자문회·장년회·부녀회·청년회) 50px 두께. 폰은 한 글자 탭 그대로 | 운영자 요청 | `dpl_4HzT…` promote |
| 27 | 11/30 | Vercel 배포 `dpl_6bBQxm3nPy2ChJRBgjkRSe3a9UV7` | `app.html` 피드백방: 재보고 = 머리줄 아래 전체 폭 주황 띠(최근 기록 날짜 표시), 사례로 남기기 = 종합 피드백 뒤 맨 끝 탭(AI 표시, 담당 교사만) | 운영자 요청 | `dpl_HWQX…` promote |
| 28 | 11/30 | Vercel 배포 `dpl_A8F8yJMD25mABTyeQ4HS6Va7sVN7` | **사고 수정**: #26(`dpl_HWQX…`)에서 달력 장식 CSS 한 줄의 닫는 `}` 누락 → 그 뒤 스타일(광장·피드백방·섭외자 칸 등) 깨짐. 규칙 닫고 옛 전구 규칙 정리, style 4개 괄호 균형 확인 | 운영자 신고 "디자인 깨짐" | — |
| 29 | 11/30 | Vercel 배포 `dpl_8DKzGE1zTVxExUPtqRiMp2S2ass8` | `app.html` 폰 일정 탭 좌우 흔들림: `html, body`·`#appSections` 가로 넘침 숨김, `#sec-calendar` overflow-x:clip, 입장 인사(.xm-hi) 화면 폭 안으로 | 운영자 신고 | `dpl_A8F8…` promote |
| 30 | 11/30 | Vercel 배포 `dpl_4C6de8zmPE6VFhiNFwvy4Q1pJjMy` | `app.html` 피드백방 탭에서 HEARTS 뺌(코드·HEARTS 기능은 그대로, 열려던 경우 수업 계획표로) | 운영자 요청 | `dpl_8DKz…` promote |
| 31 | 11/30 15:54~55 | Vercel 배포 `dpl_GpMoy…`·`dpl_4x9Za…` (**다른 Claude 세션 system32-8e**) | 로컬 vercel-supabase HEAD(7f1db20)로 "앱 이름 공모" 삭제 배포 → 운영 최신 소스(오늘 변경·server 전부)를 2~3분 덮음 | — | 15:57 `dpl_4C6d…`(이 세션 최신본)로 복구 |
| 32 | 11/30 | Vercel 배포 `dpl_E5dsEF9EhfPcrL5MoaXkELwoiaDh` | 최신본에 "앱 이름 공모" 삭제 옮김(자리 2줄·이름 공모 탭·첫 불러오기 뺌, renderContest 자리 없으면 멈춤) | 운영자 요청(다른 세션 작업) | `dpl_4C6d…` promote |
| 33 | 11/30 | Vercel 배포 `dpl_C1ABUq2XAxSGhzqF54XFEizdtFV1` | 피드백방 HEARTS 탭 되살림(#30 되돌림), 대신 아래 탭·PC 메뉴의 AI상담 숨김(기능 그대로) | 운영자 정정 | `dpl_E5ds…` promote |
| 34 | 11/30 | Vercel 배포 `dpl_3gQ9rTsXtdVuX5bpx6PHxHvZf99z` | `shared/lesson-plan.css` 수업 계획표 달력 강조(초록 테두리·머리 띠·요일 크게·계획 있는 날 초록 칸·오늘 주황), "○월 계획 N건" 목록 회색 상자·날짜 칩으로 구분 / `app.html` 재보고 큰 주황 단추 카드(빛남), "새 보고 쓰기" → "새 등록" | 운영자 요청 | `dpl_C1AB…` promote |
| 35 | 11/30 | Vercel 배포 `dpl_74xkzBfdvYb4sJhv5QiVMeJ5B9vv` | `app.html` 피드백방 HEARTS 탭 분홍 강조 + "HEARTS 상담 화면 열기" 카드(드롭다운 화면, 자동 실행 안 함), 기본 인적 사항을 상황 칸에·기록 속 MBTI를 MBTI 칸에, "기록으로 MBTI 추정해서 넣기"(generateContent, 이름 가림), HEARTS 화면에 "‹ 피드백방으로" | 운영자 요청 | `dpl_3gQ9…` promote |
| 36 | 11/30 | Vercel 배포 `dpl_E473ts4bYhXRi7HUaANANGbm31qC` | 재보고 단추 두 번째 "재보고" 글자 뺌, 수업 계획 목록 = 날짜·제목 한 줄 + 아래 요약 | 운영자 요청 | `dpl_74xk…` promote |
| 37 | 11/30 | Vercel 배포 `dpl_GV2QhTLQB1WE4KL1Un7R6go1MS4t` | `shared/lesson-plan-ui.mjs` "○월 계획 N건" → 모든 달 "📚 누적 활동 내용 N건"(누르면 그 달로) / `app.html` 방 활동 이력에서 누적 교육 제목·보고 칸 뺌(검색·표는 둠), **담당 교사는 방에서 수업 계획표 쓰기·고치기(view detail)** — 중간 화면을 없애며 빠졌던 편집 되살림 | 운영자 요청 | `dpl_E473…` promote |
| 38 | 11/30 | Vercel 배포 `dpl_EQs3eRs8D31oGTpTK1c3VDzUu8M8` | 수업 계획표 제목 "2026년 11월 수업 계획표" → "11월 계획표" | 운영자 요청 | `dpl_GV2Q…` promote |
| 39 | 11/30 | Vercel 배포 `dpl_95rL2KMnfMRXC7ek8WsqRHgV3jGY` | **서버 포함**: `server/actions/targets.js` 새 action `targetConceptFeedback`(kind `AI 컨셉 짜기`, target_ai_notes에 쌓음, 표 변경 없음)·getTargetInfo가 concept 목록 반환, `target-room.js` 초대받은 분 읽기에 concept, `registry.js` 이름 가림 목록에 추가 / `app.html` 피드백방 "컨셉 짜기 AI" 탭(감동주기 옆), 계획표 이름 = 상담 아래 "전도 계획표"·상담 이상 "수업 계획표" / `shared/lesson-plan-ui.mjs` 제목·저장 문구에 같은 이름 | 운영자 요청 | `dpl_EQs3…` promote (쌓인 컨셉 기록은 남음) |
| 40 | 11/30 | Vercel 배포 `dpl_A3jDqXvNorVUvcfexNvegQPnnvfu` | **서버 포함** 컨셉 짜기 개편: 입력 = 역할(인도자·교사·섬김이·협력자)·기능·특기·전도 멤버 안 역할(필수)·요청 → `targetConceptFeedback`가 섭외자 누적 기록과 합쳐 그 멤버의 맞춤 컨셉(6항목), basis에 역할·기능·멤버 역할 기록 | 운영자 요청 | `dpl_95rL…` promote |
| 41 | 11/30 | Vercel 배포 `dpl_BpH3LMkGFcj9TsztUNVEZ12BJXbL` | **서버 포함** 컨셉 짜기: 협력자를 고르면 "협력자의 구체적인 역할" 칸(필수) → 서버 `roleDetail`, 프롬프트·기록에 "협력자(…)" | 운영자 요청 | `dpl_A3jD…` promote |
| 42 | 11/30 | Vercel 배포 `dpl_9ZPqrHtkXhHNuX3pwNDtcx5iWUrk` | `app.html` 출석 QR(#attend=)은 누구도 PIN을 묻지 않음: 저장된 입장의 "PIN 다시 입력" 건너뜀, 입장 칸 PIN 검사 건너뜀, 출석 화면 동안 PIN 잠금 안 띄움 → 서버 공개 출석 action으로 출석만. 출석 뒤 교사광장으로 넘어갈 때는 지금처럼 PIN 확인. 서버·DB 변경 없음 | 운영자 요청 | `dpl_BpH3…` promote |
| 43 | 11/30 | Vercel 배포 `dpl_GjpguDRdiKw3i68Wy1TdJe8rX2Z6` (**다른 Claude 세션 user-3e**, 운영자 지시 "이번 한 번 예외") + 운영 DB `education_delegations` 위임 행(교육 QR 담당 관리자 1명: 정기 QR 2개·화요전도단 attendance·reports) | `server/lib/education-access.js` 교육 생성 권한(EDUCATION_CREATOR_NIDS 1명, requireEducationCreator, 만든 교육에 자동 위임), `server/actions/attendance.js` 새 모임·정기 교육 생성 = owner 또는 creator, canAssign = owner만, `app.html` 담당자 지정 단추는 canAssign일 때만. 기준 = `dpl_9ZPq…`(이 세션 최신) 그대로 | 총무님(운영자) 요청 — 담당 관리자가 새 교육 QR을 직접 만들게. 제안서 CHANGE_20261130_EDU_CREATOR.md | `dpl_9ZPq…` promote, 위임 행 `revoked=true` |
| 44 | 11/30 | `education_delegations` (**다른 Claude 세션 user-3e**, 총무님 OK, actor = 운영자) | id 4·5·6 새로 추가: 교육 QR 담당 관리자 1명에게 정기 교육 3개(부녀회 특전대 모임·금요 교사 교육·화요전도단) `[attendance, reports]`. id 1·2·3(#7의 전도부 서무 위임) `permissions` `[reports]` → `[attendance, reports]`(공무 해제 단추용) | 위임 도입 뒤 교육QR 화면이 비어 현장 문의, 공무 해제 | id 4~6 `revoked=true`, id 1~3 `permissions=['{reports}']` |
| 45 | 11/30 19:0x | Vercel 배포 `dpl_gX9hnYF9H2xbAVR3N2Ef3uKCHXTa` | **내일의양식 되살림**(11/25 이후 운영본에서 빠짐): `server/lib/daily-bread.js`(git origin/vercel-supabase 그대로)·`server/assets/daily-bread/2026-11-20~29.jpg`·`registry.js`·`lib/auth.js` CRON_ACTIONS `dailyBread` / **`server/actions/attendance.js` attAutoSummary 끝에 dailyBreadTick 호출 2줄(운영자 지시 예외, 집계 로직 무관)** | 운영자 요청(다른 세션 system32-8e 발견) | `dpl_GjpguDR…` promote |
| 46 | 11/30 19:1x | Vercel 배포 `dpl_G7WUJhFYC3ZyrMJqXxbXf1HRr1FP` | 내일의양식 카드 `server/assets/daily-bread/2026-12-01~06.jpg` 추가(system32-8e 제작). preview 12/1·12/2 photo:true, 12/1 아직 안 올림 → 틱이 사진과 함께 | 다른 세션 요청 | 파일 지우고 재배포 |
| 47 | 11/30 | Vercel 배포 `dpl_5GJiG8vUDKHTXTCb9vEadC34TcQw` (**다른 Claude 세션 user-3e**, 총무님 지시) + DB `attend_meetings` 열 `self_check boolean default false`·`attend_code text default ''` 추가, 12/1 모임 생성, 위임 id 7(meeting, attendance·reports) | 줌·단회 모임 번호 출석: `server/actions/attendance.js`(selfCheck·attendCode, getSelfCheckMeetings, submitAttendance 번호 확인), `app.html`(나의교실 출석 칸·배너, QR 번호 입력, 모임 만들기 토글). 기준 = `dpl_G7WUJ…` | 12/1 밤 모임 | `dpl_G7WUJ…` promote(열은 기본값이라 남겨도 무방) |
| 48 | 11/30 | Vercel 배포 `dpl_6d7zxxV4opmoLxx87GaeE9DRDcio` | **서버 포함** 피드백방 공동 편집(총무님 요청, 운영자 진행 지시): `targets.js` `roomEditableTarget`(담당 교사 + 방에 초대된 분, 손님은 자기 방만)로 피드백 기록·감동주기·컨셉·종합·HEARTS 자료·사례 초안·수업 기록 action 허용, `target-room.js` 수업 계획표 읽기/쓰기 방 멤버 허용, `lib/auth.js` GUEST_ACTIONS에 해당 action, `lib/gemini.js` AI 이름 가림에 그 섭외자 이름 추가, `registry.js` targetMovingFeedback 가림, `app.html` 초대받은 분 탭(피드백 기록·감동주기·컨셉·종합 = 편집, 단계향상·HEARTS·개강 계획 = 보기). 기준 = `dpl_5GJiG8…` | 운영자 요청 | `dpl_5GJiG8…` promote |

## 2026-11-30 밤 ~ 12-01 (Claude system32-fc · user-3e)

| # | 시각(KST) | 표·설정 | 내용 | 이유 | 되돌리기 |
|---|---|---|---|---|---|
| 49 | 11/30 밤 | Vercel 배포 `jesajang-d48vzjrie`·`dpl_6GcKKieD2reWvFBRFLfrKH87XenF`(xl104esgg)·`dpl_AoPAGbjLLj34A9gxFNCjZcedZkGL`·`dpl_FHbQNGiY2Czb9p6oP2TQxZ4spXbt` (**다른 세션 user-3e**, 총무님 승인) | 피드백 기록 탭 무한 스피너: 원인 = #48의 `window.erInfoLoad = tid => erInfoLoad(tid)`(클래식 스크립트 최상위 함수가 자기 자신을 부르는 무한 반복). `window.__erInfoLoad`로 분리, 방 열 때 누구든 기록 불러오기, `roomEditableTarget`에 앱 관리자·방 관리자(isRoomManager) 허용. 화전단 QR 404: `pdEnter` e-토큰을 클래식에 없는 경로로 보내던 것 → 출석 QR이면 그 자리에서 출석 | 총무님 신고 | 각 이전 배포 promote |
| 50 | 12/01 | Vercel 배포 `dpl_Di9z6vTbgyAW7uX57x34Fyvv1cnq` (기준 `dpl_FHbQ…`) | **개인정보 보호(운영자 승인)**: `targets.js` `viewerSafe` — 담당 교사가 아닌 분(초대 교사·손님·관리자)에게 주는 getTargetInfo·getTargetFile 응답은 섭외자·담당 교사 이름과 연락처 지움, getTargetFile의 HEARTS 상담 원문은 담당만, `heartsDossier`(활동 전문·상담 원문)는 다시 담당만, 초대받은 분은 자기가 쓴 피드백 기록만 삭제. `lib/auth.js` 손님 action에서 deleteTargetInfo·AI 4종 제외. `app.html` renderHome 맨 앞에서 방 갱신 예약 | #48에서 가림 처리 없이 원문을 열었던 것 바로잡음 | `dpl_FHbQ…` promote |
| 51 | 12/01 | Vercel 배포 `dpl_23YtopaxN4sg1AAibtRHV84UxCvJ`(user-3e 2차 핫픽스: QR 출석은 verifyLogin 없이 바로 출석, 번호 비교 `/\D/g`) → 18초 뒤 **이 세션 `dpl_Di9z…`(FHbQ 기준)가 덮음** → `dpl_CYvV4sHn854bRpSg4kgdtW8EHx7Y`로 23Yt 소스 위에 #50 다시 얹어 복구 | 배포 겹침(직전 확인 후 2분 사이 다른 세션 배포) | 교훈: 배포 직전 `vercel ls --prod` 맨 위 **배포 ID**를 기준 ID와 비교, 다르면 멈춤 | `dpl_23Yt…` promote(#50 빠짐) |
| 52 | 12/01 10:0x | `attend_records` id 8797 (12/01 모임 `MT261201080712525`, 청년회 비교사 1명) | `late` `57분 지각` → `정상 출석` (`at` 시각은 그대로) | 총무님: 시간 전에 왔고 출결만 늦게 찍음 (Claude user-db) | `late`를 `57분 지각`으로 되돌림 |
| 53 | 12/01 10:04 | `member_pins`, `roster_changes` | 교역자 1명 임시 PIN 발급(PIN 없음, 입장 화면 "처리 중 문제" 신고). `roster_changes` kind `PIN 임시 발급` 1행, 사유 `입장 오류 신고(총무님 지시), 임시 PIN` | 총무님 텔레그램 지시 (Claude user-15396) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 54 | 12/01 10:3x | `attend_records` id 8806 (12/01 화요전도단 `MT261201080712525`, 교역자 1명) | 오전 출석 행 추가: `method=수기`, `at=2026-12-01 09:00:00`, `late=정상 출석`, `pick_org=교역자` (11/17 수기 행과 같은 형식) | 총무님: QR 체크를 놓침, 출석으로 처리 (Claude user-15396) | id 8806 행 삭제 |
| 55 | 12/01 10:5x | Vercel 배포 `dpl_958LGKPGq4cjWsn2WjU9uVyZGo9r`(같은 소스 `jesajang-kawvzcomr` 직후 한 번 더, 기준 `dpl_FAgaRtTLA8j3ZxL1QKn3LNdSeyHE`) | `app.html`만: 사례 › 만남 사진 자랑하기 안내 띠(`pzEventStrip` 만남자랑) 안에 점선으로 나눈 **삼겹줄 챌린지** 칸 추가(인교섬·협력자 세 명이 한 사랑이 전도 사진 자랑, 전 4:12, [📸 챌린지 사진 올리기]=`pzWriteBrag`), CSS `.pz-3cord` 등. 배포 전 node --check·style 괄호 검사, 배포 뒤 운영 app.html 일치 확인. **B(next-app) 미반영** | 총무님 터미널 지시 (Claude user-23) | `dpl_FAga…` promote |
| 56 | 12/01 11:0x | Vercel 배포 `dpl_Gxtk3QXwZutmqUc4EAmk4BYe6zms` (기준 `dpl_958L…`) | `app.html`만: 삼겹줄 챌린지 칸 간소화 — EVENT·**삼겹줄 챌린지**(21px)와 전 4:12 구절만 남기고 설명 줄·[챌린지 사진 올리기] 단추 삭제. B 미반영 | 총무님 터미널 지시 (Claude user-23) | `dpl_958L…` promote |
| 57 | 12/01 11:1x | Vercel 배포 `dpl_x3qJaQjssi572mDAcbN6pXgDKboA` (기준 `dpl_Gxtk…`) | `app.html`만: 삼겹줄 챌린지 칸을 이벤트 띠로 — 박스 아래쪽을 진분홍 그라데이션으로 꽉 채움, 🪢 흰 원 아이콘, 노란 ✨ EVENT, 제목 28px(PC 32px) 흰 글씨, 반짝이 장식, 점선 없앰, 전 4:12 구절 유지. B 미반영 | 총무님 터미널 지시 (Claude user-23) | `dpl_Gxtk…` promote |
| 58 | 12/01 10:55 | `member_pins`, `roster_changes` | 같은 날 10:40에 임시 PIN을 받은 부녀회 교사 1명에게 임시 PIN 재발급. 사유 `임시 PIN 재발급(첫 번호 미전달), 총무님 요청`. DB 해시와 발급 번호 대조 확인 | 총무님: 입력했는데 안 됨 (Claude user-15396) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 59 | 12/01 11:01 | `member_pins`, `roster_changes` | 청년회 교사 1명 PIN 분실, 임시 PIN 발급(이전 fails 2). 사유 `PIN 분실, 서무님 요청 임시 PIN` | 운영 관리자 방 서무님 요청 (Claude user-15396) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 58 | 12/01 11:4x | Vercel 배포 `dpl_HwaL3G9JuTKvrL4t2CvMVZza1c92` (기준 `dpl_x3qJ…`) | **재보고 = 오늘 날짜 새 보고**: `app.html` `rpOpenRedo`(최근 기록의 섭외자 정보로 새 기록 양식, 날짜 오늘·제목/오늘 한 일/사진 비움, 누적 교육 제목 전부), 사람 화면·피드백방의 [✏️ 재보고] 3곳을 rpOpenRedo로(‘이 기록 고치기’는 그대로 수정). `server/actions/activities.js` `submitActivity` 앞 `sameDayActivity`: 같은 교사·섭외자·날짜·교육 제목(제목 없으면 같은 활동 묶음) 기록이 있으면 새 줄 대신 updateActivity(보고방엔 수정본, 횟수 그대로, 응답 merged). B 미반영 | 총무님 지시: 재보고가 옛 기록 수정이라 6번 올려도 2회로 집계(부녀회 교사 신고) | `dpl_x3qJ…` promote |
| 59 | 12/01 12:0x | Vercel 배포 `dpl_8qoL2WXFXSbyF9UwyumYL25ab9bH` (기준 `dpl_HwaL…`) | `app.html`만: 재보고·고치기 양식의 날짜 칸을 큰 카드(.rd-date)로 — "📅 활동한 날짜 / 꼭 확인! 이 날짜가 바뀌어야 활동이 쌓여요", 22px 날짜 입력, 상태 줄(새 날짜=초록 "새 보고, 횟수 1회 늘어요" / 지난 보고와 같은 날=주황 경고 / 고치기=회색 "횟수 안 늘어요, 새 회차는 재보고"), 날짜 바꾸면 바로 다시 그림. B 미반영 | 총무님 지시 | `dpl_HwaL…` promote |
| 60 | 12/01 14:00 | `member_pins`, `roster_changes` | 부녀회 교사 1명 임시 PIN 발급. 사유 `운영방 서무님 요청 임시 PIN` | 운영 관리자 방 서무님 요청 (Claude user-15396) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 61 | 12/01 17:13 | `education_delegations` (id 9) | 모임 `MT261130191200417`(전도필요 사명자 모임)에 전도부 기획과원 1명 담당 위임 추가(attendance·reports), actor=모임 생성자. 생성자 외엔 위임자만 날짜별 모임 카드가 보여 누락됨 | 운영 관리자 방 서무님 신고, 총무님 OK (Claude user-15396) | 해당 행 `revoked=true` |
| 62 | 12/01 17:2x | Vercel 배포 `dpl_F4R1DsGNBj8mF7ZrYRnj8Z3XD4WT` (기준 `dpl_8qoL…`) | `server/lib/room-attendance.js` `regionTexts`만: 부서 전체 방(장년·부녀·청년)의 지역별 출석 글(지역마다 한 통, 지각 명단 포함)을 **표 한 통**으로 — 지역 한 줄씩 출석·지각·결석 수(`<pre>`, 숫자 앞·지역 이름 뒤), 합계 줄, 지각 명단 없음. 최종(저녁)은 오전·저녁 통합(같은 사람 한 번). 결석 = 재적 − 교사 참석(비교사 제외). 노랑 표 사진·지역 방 글은 그대로. B 미반영 | 총무님 지시(시험 방 견본 확인 "괜찮은 거 같아") | `dpl_8qoL…` promote |
| 63 | 12/02 09:27 | Vercel 배포 `dpl_43cqfkN9EJsaZ9LSoeG7YEFevo1f` (기준 `dpl_2z6y275RQkDe9J9JEPoXCkQCzUX4`, 운영본 받아 수정) | `app.html`만: `xmasEnter`의 입장 인사 팝업(`.xm-hi` "○○ 교사님, 기쁜 성탄을 준비해요") 3줄 삭제. 눈 내림·머리줄 전구·달력 장식(`html.xm`)은 그대로, 12/27 자동 꺼짐도 그대로. 배포 전 인라인 script node --check 통과·배포 직전 운영 ID 대조, 배포 뒤 운영 app.html이 수정본과 같음 확인. B 미반영(해당 코드 없음) | 총무님 텔레그램 지시 (Claude user-98) | `dpl_2z6y…` promote |
| 64 | 12/02 | Vercel 배포 `dpl_Bqy51EpEmuTfdgjLwVmeDpj198ox` (기준 `dpl_43cqfkN9EJsaZ9LSoeG7YEFevo1f`, 운영본 받아 수정) | `app.html`만: 아래 탭 '사례' → **'나눔'**, '함께' 탭 단추 숨김(`#join` 주소·기능은 그대로). 나눔 화면 맨 위 작은 두 칸 `#pzShareTabs`(🍇 열매 나눔=story / 💬 소감·건의=etc, 새 글 숫자). 처음 여는 화면(720 이벤트 배너·사례 목록)은 그대로. 나눔 N = 사례+소감·건의 새 글('함께' 첫 열기 N 뺌), #join일 때 나눔 단추·PC 메뉴 켜짐. node --check 통과, 미리 보기 확인, 배포 직전 운영 ID 대조, 배포 뒤 운영 app.html 일치. B 미반영 | 총무님 지시 (Claude system32) | `dpl_43cq…` promote |
| 65 | 12/02 15:35 | Vercel 배포 `dpl_8jvYxhQRWMDDNVEMpiUr8iHKY8x9` (기준 `dpl_Bqy51EpEmuTfdgjLwVmeDpj198ox`, 운영본 받아 수정, 직전 inspect로 기준 일치 확인) | **전도 계획표 칸**(W-008): 상담 미만 섭외자는 '전도 계획표' — 1. 만남 운영(제목·목표·지난 만남·장소와 순서·다음 약속) 2. 대상자 이해(일상·고민·신앙 배경·걸림돌) 3. 관계와 상담 연결(친분·상담 잇기) 4. 그 밖의 계획(감동 주기·협력자·기타 = 수업 계획표와 같은 키), 칸 안 예시 문구. 서버 저장·읽기 = 두 표 칸 합집합(`PLAN_FIELDS`), 보기는 적힌 칸 전부. 이름표 '전도/수업 계획표'를 나의 교실·사람 칸·피드백방(A), TargetDetail·ClassicPersonDetail·RoomView(B)에. 운영 app.html node --check·CSS 괄호 통과, B tsc 새 오류 없음 | 사용자 지시(제미나이 초안 → Claude 점검) (Claude system32-b4) | `dpl_Bqy5…` promote (새 키 글은 남지만 옛 화면엔 안 보임) |
| 66 | 12/02 | Vercel 배포 `dpl_GpmbLaUBaB2q6JbH3aT6QYEgFfvH` (기준 `dpl_8jvY…`) | `shared/lesson-plan.mjs`만: 전도 계획표 2차 — 지난 만남 돌아보기 삭제(이미 적은 글은 보기에 남김), 만남 목표를 맨 위로, 장소·진행 순서 나눔(새 키 place), 3·4묶음 합쳐 '3. 상담 연결과 그 밖의 계획' 1)~5). 최종 파일 = patches/20261202-lesson-plan.mjs | 사용자 지시 (Claude system32-b4) | `dpl_8jvY…` promote |
| 67 | 12/03 17:43 | `member_pins`, `roster_changes` | 청년회 교사 1명 임시 PIN 발급(기존 PIN 없음, 번호는 요청값). 사유 `총무님 요청 임시 PIN(번호 지정)`. DB 해시와 발급 번호 대조 확인. 함께 요청된 다른 1명은 교사·관리자 명단에 없어 발급하지 않음 | 총무님 터미널 지시 (Claude system32-b4) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 68 | 12/03 17:57 | `member_pins`, `roster_changes` | #67에서 보류한 1명(청년회, `edu_roster` 목요사명자에만 있고 `teachers`·`admins`에는 없음) 임시 PIN 지정(요청값), DB 해시 대조 확인. **교사 명단에 추가되기 전에는 PIN 입장이 적용되지 않음**(교육 전용 입장만 가능) | 총무님 터미널 재지시 (Claude system32-b4) | `member_pins` 해당 행 삭제. 기록은 `roster_changes`에 남음 |
| 69 | 12/03 | Vercel 배포 `dpl_4kJqLfURTwJBTZZoXTvY9pba7B6w` (기준 `dpl_Gpmb…`, 직전 일치 확인) | `server/lib/room-attendance.js` `kyoRoster`만(W-009, **W-001과 겹침**): 교역자 글·카드(교역자 방·#중진, 교사 재적 기준)에서 교사 명단 지역 김제·남원·완주 제외. 모임 날짜 2026-12-10부터(그 전 모임은 예전 재적). 날짜별 재적 시험 12/3·12/8 = 170, 12/10 = 134. 배포 전 견본 1통은 시험 방에만. 패치 `patches/20261203-kyo-skip-regions.patch` | 총무님 터미널 지시 (Claude system32-b4) | `dpl_Gpmb…` promote |
| 70 | 12/04 | Vercel 배포 `dpl_c8ADt93brUQGfzG1ByNKEUTxY2VP` (기준 `dpl_4kJq…`, 직전 일치 확인) | **아래 탭 '성경'**(W-010): 새 폴더 `bible/`(개역한글 66권 `krv.json` 4.4MB·압축 1.2MB, 검색은 휴대폰 안에서), `app.html` `#sec-bible` iframe(처음 열 때만 불러옴). 소제목·각주·NIV는 저작권 때문에 안 넣음. 서버·DB 변경 없음. 원본 `patches/20261204-bible*` | 사용자 터미널 지시 (Claude system32-6e) | `dpl_4kJq…` promote |
| 71 | 12/04 | Vercel 배포 `dpl_GYHqc8mPs9fsPC8Xpmdpa1p1DxQN` (기준 `dpl_c8AD…`, 직전 일치 확인) | 성경 탭 **중요 성구 표시**(W-010): 복음방 교재 50과 + 상담 교재 5과(`courses` 읽기만)에 나온 장절 954절을 `bible/key-verses.json`으로, 노란 형광펜·'중요 성구' 이름표. 교재가 바뀌면 `extract-key-verses.py` 다시 실행. 서버·DB 변경 없음 | 사용자 터미널 지시 (Claude system32-6e) | `dpl_c8AD…` promote |
| 72 | 12/04 | Vercel 배포 `dpl_59KCZYQQ8Cuz9ojWAAhsNyjePYgQ` (기준 `dpl_GYHq…`, 직전 일치 확인) | 아래 탭 이름 '나눔'→'자랑'(W-011), B 같은 탭 이름도. 서버·DB 변경 없음 | 사용자 터미널 지시 (Claude system32-d8) | `dpl_GYHq…` promote |
| 73 | 12/04 | Vercel 배포 `dpl_7GXZSis97Vu6enGEAb25pt927GLa`(내용 변경 없음, 수정 실패 뒤 잘못 나간 배포) → `dpl_gCpyPGJAPosgbLKWR2LSUxSsBn3e` (기준 `dpl_59KC…` 전체 파일 일치 확인) | 내일의양식 방 매일 14시 글 양식 변경(W-012): `server/lib/daily-bread.js` `breadText`만. 12/5 글을 새 양식으로 한 번 더 올림(message 136). 패치 `patches/20261204-daily-bread-text.patch` | 사용자 터미널 지시 (Claude system32-ce) | `dpl_59KC…` promote |
| 74 | 12/04 | Vercel 배포 `dpl_F22QPGminx2kGvLEtfbbenF8GD35` (기준 `dpl_gCpy…`, 직전 일치 확인) | 내일의양식 글(W-012) 2차: 인용 상자·잠언 한 절(31장 고정 목록)·바로가기 단추 2개, 관리 op edit가 사진 설명도 고침. message 136을 새 모양으로 수정. 패치 `patches/20261204-daily-bread-text.patch`(1차+2차) | 사용자 터미널 지시 (Claude system32-ce) | `dpl_gCpy…` promote |
| 75 | 12/04 | Vercel 배포 `dpl_GSTua6Jk6YHfpkdNgsmJHWnJAL3i` (기준 `dpl_F22Q…`, 직전 일치 확인) | 내일의양식 글(W-012) 3차: 제목 「오늘의 양식」, 1번 「계시록 10문제 풀기」, 단추 「계시록 10문제」. message 136 수정. 패치 `patches/20261204-daily-bread-text.patch`(1~3차) | 사용자 터미널 지시 (Claude system32-ce) | `dpl_F22Q…` promote |
| 76 | 12/04 | Vercel 배포 `dpl_7gbyUNiNFWXzaQtnCb7c7s2yvb8F` (기준 `dpl_GSTua6Jk6YHfpkdNgsmJHWnJAL3i`, 직전 일치 확인) | 내일의양식 글(W-012) 4차: 아래 단추 제거(전달하면 사라짐), 본문 링크를 👉 👈 로 강조. message 136 수정. 패치 `patches/20261204-daily-bread-text.patch`(1~4차) | 사용자 터미널 지시 (Claude system32-ce) | `dpl_GSTua6Jk6YHfpkdNgsmJHWnJAL3i` promote |
| 77 | 12/04 | Vercel 배포 `dpl_6DaihGcMx3kdLQqpbSnvGe42wj91` (기준 `dpl_7gbyUNiNFWXzaQtnCb7c7s2yvb8F`, 직전 일치 확인) | 성경 탭 중요 성구에 복음방·상담 과목 이름 주(오른쪽): `bible/bible.js`·`bible.css` 수정, `bible/key-lessons.json` 추가. 서버·DB 변경 없음 | 사용자 터미널 지시 (Claude system32-c4, 화면은 제미나이) | `dpl_7gby…` promote |
| 78 | 12/04 | Vercel 배포 `dpl_8rBDkeVTzhxKzwGMNz68LpUmyjka` (기준 `dpl_6DaihGcMx3kdLQqpbSnvGe42wj91`, 직전 일치 확인) | 교육 생성 담당 1명 추가: `server/lib/education-access.js` `EDUCATION_CREATOR_NIDS` 1명 → 2명(지파 교육부 교역자). 기존 교육의 담당 위임 행은 **아직 안 넣음**(앱 '담당자 지정'에서 할 일) | 운영자 터미널 지시 (Claude system32-c4) | `dpl_6Dai…` promote |
| 79 | 12/04 18:51 | `member_pins`, `roster_changes` | 교사 2명 임시 PIN 발급. 사유 `PIN 분실, 총무님 요청 임시 PIN` | 총무님 터미널 지시 (Claude system32-c4) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 80 | 12/04 | Vercel 배포 `dpl_2FDLxNg8EtZ8umJ4YijL6vHSsGad` (기준 `dpl_8rBDkeVTzhxKzwGMNz68LpUmyjka`, 직전 일치 확인) | 성경 탭 검색창 위에 상표 글씨 "교사의 성경"(글꼴 윤곽선 SVG): `bible/bible.html`·`bible.css`. 서버·DB 변경 없음 | 사용자 터미널 지시 (Claude system32-75) | `dpl_8rBDkeVTzhxKzwGMNz68LpUmyjka` promote |
| 81 | 12/04 | Vercel 배포 `dpl_GLzR7r89CHaRD5sgHHiu7Q7vumuX` (기준 `dpl_2FDLxNg8EtZ8umJ4YijL6vHSsGad`, 직전 일치 확인) | 성경 탭 상표 글씨 2차: 가는 명조·짙은 초록 한 색으로 교체(`bible/bible.html`·`bible.css`) | 사용자 터미널 지시 (Claude system32-75) | `dpl_2FDLxNg8EtZ8umJ4YijL6vHSsGad` promote |
| 82 | 12/04 | Vercel 배포 `dpl_GL6GMavCZS4jgzuXt1MDNa9sggbc` (기준 `dpl_GLzR7r89CHaRD5sgHHiu7Q7vumuX`, 직전 일치 확인) | 성경 탭 상표 글씨 이름 변경: "교사의 성경" → "교사들의 성경"(`bible/bible.html`·`bible.css`) | 사용자 터미널 지시 (Claude system32-75) | `dpl_GLzR7r89CHaRD5sgHHiu7Q7vumuX` promote |
| 83 | 12/04 | Vercel 배포 `dpl_42XjFQJh8KNEPuza2yW2bPyMgzFv` (기준 `dpl_GL6GMavCZS4jgzuXt1MDNa9sggbc`, 직전 일치 확인) | 성경 탭 검색창 안내 글 → "찾고 싶은 단어를 입력하세요."(`bible/bible.html` 1줄) | 사용자 터미널 지시 (Claude system32-c4) | `dpl_GL6GMavCZS4jgzuXt1MDNa9sggbc` promote |
| 84 | 12/06 11:29 | `member_pins`, `roster_changes` | 교사 1명(부녀회 09지역) 임시 PIN 발급(요청값 지정, 기존 PIN 교체). 사유 `PIN 분실, 임시 PIN 발급` | 사용자 터미널 지시 (Claude system32) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 85 | 12/06 | `member_pins`, `roster_changes` | 재등록 막힌 교사 36명(빈 PIN·재등록 필요·본인 재등록 불가·연락처 있음) 일괄 임시 PIN 발급, 사이에 재등록한 사람은 덮어쓰지 않게 조건 걸음. 36명 해시 대조 일치. 사유 `재등록 막힘(연락처 대조), 일괄 임시 PIN`. 전달 명단 엑셀은 사용자 PC에만 | 사용자 터미널 지시 (Claude system32) | 본인이 PIN 변경. 기록은 `roster_changes`에 남음 |
| 86 | 12/07 | Vercel 배포 `dpl_42rF2Vz36qPLRumvuWw8kuHb1Ewt` (기준 `dpl_42XjFQJh8KNEPuza2yW2bPyMgzFv`, 직전 일치 확인, 사용자가 직접 실행) | 내일의양식 카드 `server/assets/daily-bread/2026-12-08~20.jpg` 13장만 추가(코드 변경 없음). 이어서 dailyBread send 12/8(force)·12/9~14 사진글 | 사용자 지시 |
| 87 | 12/07 | `member_pins`, `roster_changes` | 교사 1명(장년회 08지역) 본인 요청 PIN 변경(요청값 지정, 기존 PIN 대조 일치 확인 후 교체, 잠금·실패 횟수 초기화) | 사용자 지시 |
| 88 | 12/08 | Vercel 배포 `dpl_Bc7qyMMcNPshVG6iwY2Hsp8Uy5MR` (기준 `dpl_A8yMdFNstmLKhs1GVr7oAavTd5dB`, 직전 일치 확인, 사용자가 직접 실행, 배포 파일 대조·문법 검사 통과) | W-016 출석 글 방 범위(전 부서 = 화전단·목사교·금요 교사만, 그 외 모임 부서 방만), 금요 교사 교육 교역자 방 X·#24부서 카드, 부서 전체 방 지역 글 표 중복 삭제 | 사용자 지시 |
| 89 | 12/10 | `attend_records` id 11436 (모임 `MT261210081030221` 목요 사명자 교육) | 교역자 1명 휴대폰 두고 와 QR 못 찍음 → 오전 정상 출석 수기 추가(at 08:39, method `수기(폰 두고 옴)`, late `정상 출석`) | 사용자 지시 (Claude system32) | 지우면 원복 |
| 90 | 12/10 | `edu_roster` id 183·184 (roster_key 목요사명자, 24부서 문화부) | 대상자 아닌 2명(문화부 확인 요청) 목요 사명자 재적에서 삭제 → 오늘 저녁 집계부터 제외. 문화부 재적 16→14 | 사용자 지시 (Claude) | 백업 CSV(사용자 PC Documents\Claude작업원본\edu_roster_backup_1210_문화부2명.csv)로 다시 넣으면 원복 |
