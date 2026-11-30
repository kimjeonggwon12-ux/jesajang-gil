# 변경 제안: 교육 생성 권한(교육 생성 관리자) — 2026-11-30

- 작업 브랜치 / 기준 커밋 / 최종 커밋: 제안만(코드 미작성). 운영 소스 기준(dpl_33MnYYbdT2bqjZ5gbwfGo5QARMFQ 이후 운영본)의 `server/lib/education-access.js`, `server/actions/attendance.js`
- 요구사항과 바뀐 동작:
  - 총무님(최종 책임자) 요청: 전도부 교육 QR 담당 관리자 1명이 **새 교육·새 QR(날짜별 모임, 정기 QR)을 스스로 만들고 관리**할 수 있어야 한다.
  - 현재: `requireEducationOwner()`가 최종 책임자만 새 교육 생성·담당 지정 허용, `getAttendAdmin`의 `canCreate: grants === null`.
  - 위임(education_delegations) 도입 후 다른 관리자 교육QR 화면이 비어 현장 문의 발생(11/30). 임시로 해당 관리자에게 본인이 만든 정기 QR 2개의 `attendance, reports` 위임 2행 추가(운영 DB, 11/30).
- 공통 API/권한/계산 변경(제안):
  1. 전역 생성 권한을 위임 표로 표현: `scope_type='global'`, `scope_id='*'`, `permissions=['create']`. 지정·회수는 최종 책임자만(기존 지정 화면 재사용).
  2. `requireEducationCreator()` 추가 = 최종 책임자 또는 활성 global create 위임. 새 교육 생성 경로(`saveAttendMeeting`/`saveAttendSeries`의 새로 만들기, 과정 생성 경로)만 이것으로 바꾼다. **담당 지정(`requireEducationOwner`)은 그대로 최종 책임자 전용.**
  3. 생성자가 만든 교육은 같은 트랜잭션에서 생성자에게 해당 범위 위임을 자동으로 넣는다(모임/정기: `attendance, reports`; 과정: 전체 업무). "생성자=권한" 규칙을 코드에 두지 않고 위임 행으로만 판단하는 현재 원칙 유지.
  4. `getAttendAdmin`의 `canCreate` = 최종 책임자 또는 global create 위임.
- DB 변경 제안: 스키마 변경 없음(기존 education_delegations에 행 추가). 회수 = `revoked=true`.
- A/B: A HTML 교육QR의 [+ 새 모임 만들기] 노출은 `canCreate`만 따름 → 서버 변경으로 충분한지 B Next.js 화면도 확인 필요.
- 검증 요청: global create 위임 있는 관리자 생성 성공 + 자동 위임 행 생성 / 위임 없는 관리자 생성 거절 / 생성 권한자가 남의 교육 조회 거절 / 담당 지정 화면 거절 / 회수 후 생성 거절.
- 실제 외부 서비스 호출: 없음.
- 전환 측 검토 요청: 권한 위임 기반 변경이라 BOUNDARIES.md에 따라 전환 담당 확인 후 적용. 승인되면 Claude가 구현·검증·배포 가능.

실제 이름·고유번호는 넣지 않았다.
