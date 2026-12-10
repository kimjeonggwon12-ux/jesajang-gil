# 자체 서버 백업·복원과 R2 유지

후속: [운영 후보 준비·복구 시험](../../../docs/handoff/changes/20261211-db-cutover-preparation.md). `SCJ_BACKUP_PROFILE=production`은 별도 `backup-production/`과 `teachersquare/production/`을 사용한다. `prepared`는 지정 복원 후보만, `active`는 지정 운영 DB만 허용하며 비공개 `scj_runtime.identity`를 확인한다. 현재 자동 대상은 **준비 후보**다. 운영 연결은 승인·최종 동기화 이후다. 이 프로필은 백업/외부 사본 2시간 지연과 API 키 만료 14일 전을 실패로 판정한다. 외부 조회는 기본적으로 `active`를 요구한다.

**최신 운영:** DB `teachers_live_20261211`의 production/active 백업·감시가 활성화됐다. 관리자 백업은 암호화 R2, HTTP 예약은 서버 systemd로 이전했다. [최신 기록](../../../docs/handoff/changes/20261211-supabase-runtime-exit.md)이 아래 준비 당시 설명보다 우선한다. 운영 백업 단위는 `teachersquare-production-backup` / `teachersquare-production-backup-monitor`다.

담당: 김근희님과 Codex. 아래는 준비 당시 기록이다. 2026-12-11 사용자는 사진·첨부를 **R2 무료 한도 안에서 계속 사용하고, 자체 저장소 이전은 나중에 판단**하기로 했다. 사진·첨부 원본을 이동하거나 지우지 않는다.

## 적용 범위

- 현재 자동 백업 대상은 `teachers_app_verify_20261211` 격리 시험 DB다. 운영 DB와 최종 동기화·연결 전환은 하지 않았다. 이 백업이 현재 Supabase 운영 자료를 계속 백업한다고 해석하지 않는다.
- DB 전용 계정의 `backup-system/` 아래에 설정·암호화 저장소·실행 기록·복원 시험을 분리했다. 파일 600, 폴더 700이며 비밀값·덤프·명단은 Git에 넣지 않는다.
- 기존 사진·첨부 버킷과 분리한 비공개 `teacher-square-server-backups`의 `teachersquare/rehearsal/`에 암호화 사본을 보관한다. 공개 접근·브라우저 CORS가 필요 없다. 새 쓰기 키는 이 버킷만 허용한다.
- 감시용 읽기 키는 같은 백업 버킷의 읽기만 허용한다. 암호화 백업 객체도 읽을 수 있지만 복호화 암호는 주지 않는다. 감시 도구는 상태 객체 하나만 조회하며 DB·백업 생성·Telegram에 접근하지 않는다.

## 실행과 판정

`teachersquare-backup.timer`는 매일 **02:17 KST부터 최대 2분의 분산 지연** 후 실행한다. `Persistent=true`로 서버가 꺼져 있던 실행도 부팅 후 보완한다. `teachersquare-backup-monitor.timer`는 부팅 5분 후부터 15분마다 점검한다. 두 타이머는 DB 전용 계정의 사용자 서비스다.

1. 대상 이름·시험 표식·네트워크 없는 컨테이너·파일 권한을 확인한다. 운영 DB 이름은 거절한다.
2. 읽기 전용 반복 읽기 트랜잭션에서 내보낸 동일 스냅샷으로 DB 덤프와 전체 표의 행 비교 자료를 만든다. 잠금 대기는 최대 5초다.
3. 해당 프로그램의 실행 설정과 덤프를 Restic 암호화 저장소에 보관한다. 복호화 암호는 보관본 안에 포함하지 않는다. manifest 재조회와 전체 저장소 데이터 검사를 통과해야 로컬 성공으로 기록한다.
4. R2에 암호화 사본을 복사하고 manifest·전체 암호화 데이터 검사를 다시 한다. 외부 사본의 원본 스냅샷이 최신 로컬 성공본과 같아야 정상이다.
5. 실패·30시간 이상 지연·30분 이상 실행 중단·저장소 누락·디스크 부족·외부 사본 누락을 감지해 비공개 상태/장애 파일에 남긴다. 외부에서도 읽도록 개인정보 없는 상태 객체를 R2에 갱신한다.

실패해도 `lastSuccess`와 이전 암호화 스냅샷은 보존한다. 자동 삭제·보존 기간 정리·기존 DB 덮어쓰기 기능은 없다. 외부 백업은 사용량과 예상 추가 용량을 조회해 **1GiB 상한에 가까우면 복사를 중단하고 장애로 기록**한다. 이 제한은 전체 R2 계정의 청구 한도나 모든 앱 파일의 증가 제한이 아니다. 로컬 백업은 남는다.

암호화 백업 실패 시의 평문 임시 파일은 전용 700 폴더에 남아 조사에 사용한다. 성공한 임시 파일은 제거한다. 실패 파일 정리는 원인과 보존본을 확인한 뒤 해당 실행 폴더만 대상으로 한다.

## 새 DB 복원 시험

원본 서버가 없어도 최신 소스, 호환 PostgreSQL 이미지/정렬 환경, 암호화 R2 사본, **서버 밖에 보관한 복호화 암호**가 필요하다. 백업·복원 도구와 전체 행 비교 SQL도 암호화 보관본의 `settings/`에 포함한다. 암호를 잃으면 암호화 백업을 복원할 수 없다. 이번 작업에서는 암호화 보관본과 암호를 Mac의 별도 비공개 파일로도 보관하고 파일 해시를 확인했다. 개인 Mac만을 장기 복구 수단으로 삼지 말고 실제 운영 전 책임자 보관 위치를 확정한다.

복원은 정상 서버 안에서도 반드시 새 DB에 먼저 한다. 검증한 PostgreSQL 17.12·ICU 74 환경과 `postgres/inventory.sql`을 준비한다. 대상 컨테이너와 DB 계정의 분리를 유지한다. DB 전용 계정에서 실행 예:

```sh
python3 backup-system/deploy/restore-check.py --database teachers_backup_check_local_example
python3 backup-system/deploy/restore-check.py --database teachers_backup_check_r2_example --offsite
```

`teachers_backup_check_` 이름의 **아직 없는 DB만** 허용하며 기존 DB나 기존 시험 폴더도 덮지 않는다. 내려받은 파일의 크기·SHA-256을 확인한 뒤 하나의 트랜잭션으로 복원한다. 표·칼럼·제약·색인·함수·트리거·RLS 정책·시퀀스 및 모든 행을 비교한다. 실제 운영 복원은 이 시험 성공과 별개로, 장애 후 새 기록을 보존할 전환 절차를 검토해야 한다.

## 외부 감시와 알림의 현재 경계

`tools/check-self-hosting-backup.py`를 서버 밖 Mac에서 실제 R2 읽기 전용 키로 실행해 정상 상태를 확인했다. 상태 갱신이 45분 넘게 끊기거나 백업/외부 사본이 30시간 넘게 오래됐으면 실패한다. 서버 전원·통신이 끊겨도 오래된 성공을 정상으로 판단하지 않는다.

후속 작업에서 사용자에게 감시 파일 2개의 main 반영 예외 승인을 받아 PR #8을 병합했다. **매시간 31분 예약은 활성화했고, 기본 브랜치에서 기존 격리 백업과 준비 후보의 실제 수동 조회도 성공했다.** 운영 `active` 감시는 아직 꺼져 있다. 예약 활성화와 첫 실제 `schedule` 이벤트 관찰을 구분하며 [최신 결과](../../../docs/handoff/changes/20261211-shared-git-watch-boot.md)를 따른다. 기존 실패 이메일의 실제 수신 증적은 재사용했다. 기존 클라우드 `backup-watch.yml`은 유지하며 이 예외를 앱 코드의 main 반영 허용으로 확대하지 않는다.

GitHub 활성화 시 필요한 값은 `SELF_HOSTED_BACKUP_WATCH_ENABLED=true`, `SELF_HOSTED_BACKUP_R2_ENDPOINT`, 읽기 전용 `SELF_HOSTED_BACKUP_R2_ACCESS_KEY_ID`·`SELF_HOSTED_BACKUP_R2_SECRET_ACCESS_KEY`다. 값은 저장소의 비밀 설정으로만 전달한다. 기존 운영 감시 인증이나 DB 키를 재사용하지 않는다. 실제 실패 실행과 책임자 수신 여부를 확인한 뒤 알림 완료로 기록한다.

## 중지·복구

새 백업에 문제가 있으면 DB 전용 계정에서 `teachersquare-backup.timer`와 `teachersquare-backup-monitor.timer`만 중지한다. DB·앱·API·프록시·기존 백업은 중지하지 않는다. 실행 중이라면 종료와 상태를 확인하고 원인을 수정한 뒤 새 백업을 실행한다. 복호화 암호와 이전 스냅샷을 지우거나 재초기화하지 않는다. 새 R2 키 폐기는 백업/감시 중단과 복구 사본 확인 후 해당 신규 키에만 수행한다.

검증 결과와 R2 현황은 [2026-12-11 기록](../../../docs/handoff/changes/20261211-server-backup-r2.md)을 따른다.
