# 2026-12-10 옛 로컬 미반영 2건 Next.js 이식

담당: Claude. 사용자 승인: 옛 `04. 하츠 푸시` 폴더에만 있던 작업 중 아래 2건을 새 기준으로 옮김.

## 바뀐 것
- **피드백방 함께하기 팝업(11/19 사용자 요청):** 로그인 뒤 공통 영역(`next-app/components/MemberArea.tsx`)에서 기기마다 하루 한 번 띄운다. 문구는 A 미커밋본과 같다. 다른 창(`dialog[open]`)이 떠 있으면 3초 간격 최대 20번 기다린다. '피드백방 만들러 가기'는 `/activities`(섭외자 목록)로 이동한다. 교육 전용·손님·출석 등 단독 화면에서는 뜨지 않는다.
  - 저장 키는 A와 같은 `fb_join_pop`(값 = 기기 현지 날짜 YYYY-MM-DD). 새 키를 만들지 않았다.
  - 파일: `next-app/lib/feedback-join.ts`, `next-app/components/home/FeedbackJoinPopup.tsx`, `tests/feedback-join-popup.test.mjs`(공유 검사에 추가).
  - A 코드는 되살리지 않았다. A에 있던 '할 일 있는 섭외자 창 바로 열기'(trNeedOpen)는 Next에 같은 창이 없어 옮기지 않았다.
- **`supabase/migrations/0042_gospel_items.sql`:** 서버 `server/actions/gospel.js`가 쓰는 복음방 자료 표 정의. 12/9 운영 DB에 이미 적용된 파일 그대로이며(옛 폴더 미추적 파일), Git에만 없던 것을 넣었다. **운영 DB에 다시 실행하지 않는다**(`if not exists`라 실행해도 변화 없음). 자체 호스팅 때 스키마 재현용.

## 검증
- `check:handoff` 통과, 공유 검사 192개 중 191 통과·0 실패·1 건너뜀(새 4건 포함), `tsc --noEmit` 통과, `build:handoff` 통과.
- 로컬에 비밀값·운영 DB가 없어 실제 로그인 화면에서 팝업을 띄워 보지는 않았다. 운영 배포 뒤 실제 브라우저에서 '하루 한 번·닫기·이동'을 확인해야 한다. 실기기 PWA 미확인.
- 운영 배포·DB·봇·예약·외부 호출 없음.

## 남은 문제
- 서버가 쓰는데 생성 정의가 기준 브랜치에 없는 표 3개: `edu_dept_heads`, `edu_excused_detail_log`, `edu_excused_self`. 정의는 열린 PR #1(`feature/education-management`)의 `supabase/proposals/`와 `vercel-supabase`의 `0041_edu_excused_self_friday.sql`에 나뉘어 있다. 운영 스키마와 대조 후 마이그레이션으로 정리해야 자체 호스팅에서 DB를 재현할 수 있다([자체 호스팅 인계](../SELF_HOSTING.md) 8항).
