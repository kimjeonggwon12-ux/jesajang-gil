# 공용 서버 준비와 교사광장 실행

현재 운영 업무 DB는 2026-12-11 전환한 `teachers_live_20261211`이다. [운영 전환 기록](../../docs/handoff/changes/20261211-production-db-cutover.md)과 [DB 공동 기준](../../docs/handoff/DATABASE_OPERATIONS.md)을 먼저 확인한다. 아래 준비/시험 명령을 운영 DB에서 다시 실행하지 않는다. 백업/예약 이전도 완료했다. 앱 호스팅은 Vercel에 남았고 [현재 서버 후보·원본 설정 요청](../../docs/handoff/changes/20261211-app-host-migration-readiness.md)을 따른다.


담당은 김근희님과 Codex다. Claude의 일반 기능 개발 지침과 별개다. 현재 운영 Vercel·DB·봇·첨부는 유지한다.

## 주소와 분리

- `edu.scjthomas.kr`은 교육부 공통 입구다. 교사광장은 `/teachers`로 준비한다. 다른 프로그램은 별도 실행 계정/저장소/포트와 각자의 경로를 사용한다.
- 서버는 Debian 13의 rootless Podman과 systemd Quadlet으로 프로그램별 실행 공간을 관리한다. 특정 프로그램의 Node 버전이나 라이브러리를 서버 전체에 강제하지 않는다. 일반 정적 HTML이나 다른 런타임도 별도 이미지로 운영할 수 있다.
- HTTPS 진입은 Caddy에서 경로별로 전달할 계획이다. **준비 단계에서는 Caddy도 `127.0.0.1:18080`에만 수신한다.** DNS가 이미 서버를 가리켜도 공개 80/443은 열지 않는다. Caddy 관리 API는 권한이 제한된 Unix 소켓만 사용한다. 관리 접속은 기존 WireGuard/SSH를 유지한다.
- 같은 도메인의 경로 분리는 브라우저 보안 경계가 아니다. 교사광장은 기기 저장 키·워커 scope·캐시를 분리하지만, 같은 출처의 다른 코드도 신뢰할 수 있어야 한다. 통합 인증이나 프로그램 간 DB 권한 공유는 자동으로 만들지 않는다.

## 프로그램별 서버 구조

| 항목 | 교사광장 준비 값 |
| --- | --- |
| 전용 계정 | `app-teachersquare`, 직접 로그인/관리 권한 없음 |
| 작업 폴더 | `/srv/scj/apps/teachersquare`, 계정 소유·권한 700 |
| 환경 설정 | `config/runtime.env`, 권한 600 |
| 소스 | `releases/<준비 후보>`에 고정 사본과 파일 해시 보관 |
| 실행 설정 | 계정의 `.config/containers/systemd/teachersquare.container` |
| 내부 앱 포트 | `127.0.0.1:18001` → 컨테이너 3000 |
| 데이터/백업 | 프로그램의 `data/`, `backups/`와 명명된 볼륨. 다른 프로그램과 공유하지 않음 |
| 재시작/로그 | 계정별 systemd 사용자 서비스와 저널, 실패 후 재시작 |
| 자원 | 앱 컨테이너 메모리 2GiB·CPU 2개분, 프로세스 제한. 계정 전체는 빌드를 포함해 메모리 8GiB·CPU 4개분 제한 |

새 프로그램을 추가할 때 이름·계정·내부 포트·경로가 겹치지 않는지 확인한다. 새 전용 계정과 700 폴더, 하위 UID/GID 범위, 로그인 없이 부팅하는 linger를 준비한다. 기존 계정/디렉터리가 있으면 소유자를 먼저 확인하며 덮어쓰지 않는다. 실행은 해당 계정으로만 수행하고 관리자의 홈을 작업 디렉터리로 넘기지 않는다.

서버 패키지는 Podman, uidmap, passt, slirp4netns, fuse-overlayfs, dbus-user-session, Git, curl, Caddy를 사용한다. 실제 버전과 설치 기록은 서버의 준비 증적에 보관한다. rootful Docker나 호스트 네트워크를 사용하지 않아 기존 nftables/VPN 규칙을 바꾸지 않는다.

## 빌드와 준비 모드

`Containerfile`은 Node 24 이미지 digest와 잠금 파일을 사용한다. `npm start`는 기존 격리 로컬 DB 도구이므로 실제 서버 실행에 사용하지 않는다. 자체 호스팅 진입점은 `server.mjs`다.

1. 소스를 검증하고 변경 파일을 스테이징한 뒤 `node tools/create-self-hosting-context.mjs <저장소 밖 새 폴더>`로 컨텍스트를 만든다. Git 소스와 해시가 일치하는 공개 자료 58개만 복사하며 키·덤프·생성물·심볼릭 링크를 제외한다.
2. 컨텍스트의 모든 파일 해시를 대상 서버에서 다시 확인한다. 준비 사본은 기존 후보를 덮지 않는 새 폴더에 둔다.
3. 전용 계정으로 `podman build --layers --memory=6g --build-arg APP_BASE_PATH=/teachers -f ops/self-hosting/Containerfile -t localhost/teachersquare:prepared .`를 실행한다. 호스트 계정의 CPU/메모리 제한도 적용한다.
4. `runtime.env.example`에서 준비 설정만 만든다. `SCJ_PREPARATION_MODE=1`은 운영 DB/서명/봇/저장소 비밀값을 거절하며 모든 API·웹훅·저장 요청을 503으로 차단한다. 이 상태의 로그인/저장 실패는 의도된 차단이며 실제 기능 장애로 판정하지 않는다.
5. `healthcheck.mjs`를 전용 계정의 `deploy/`에 복사하고 권한 600으로 읽기 전용 마운트한다. 템플릿의 이미지 태그를 검증한 로컬 이미지 ID로 고정해 Quadlet을 등록한다. `Pull=never`이며 자동 갱신하지 않는다. `systemctl --user daemon-reload` 후 준비 서비스를 시작한다. 생성된 서비스에 enable을 실행하지 않고 Quadlet의 `[Install]`을 사용한다.
6. 내부 `/teachers/_scj/health`, 화면·정적 파일·경로·설치 manifest, API 차단, 컨테이너 읽기 전용/권한 제한, 재시작을 검증한다. 공개 포트가 닫혀 있고 VPN·방화벽 설정이 전후 일치하는지 확인한다.

Vercel 빌드의 `NEXT_PUBLIC_APP_BASE_PATH` 기본값은 빈 문자열이며 기존 동작을 유지한다. 새 경로는 빌드에 포함되므로 실행 시 경로만 바꾸면 중단된다. API와 Native URL/정적 파일은 `shared/app-path.mjs`를 통하고 기기 저장소는 그 모듈의 프로그램별 저장소를 사용한다. Next Link/Router는 프레임워크가 경로를 붙인다.

`server.mjs`는 종료 신호가 오면 새 요청을 받지 않고 진행 중 요청·응답 후 작업을 기다린다. 앱 대기 120초, 컨테이너 150초, systemd 180초 순서다. 이 대기는 정전/강제 종료 시 실행 보장을 대신하지 않는다. 실제 보고의 전송 원장·미확정 처리는 계속 보존해야 한다.

## DB와 다른 프로그램

앱 준비 후보에는 현재 DB·R2 키를 넣지 않는다. 사용자 승인으로 진행하는 별도의 [PostgreSQL 격리 복원 시험](postgres/README.md)은 전용 DB 계정·영속 볼륨·비공개 백업 폴더에서 수행한다. 원본 운영 연결을 바꾸거나 계정·기록·첨부를 초기화하지 않는다. 다른 프로그램도 자기 계정 아래 전용 DB/역할·영속 볼륨·비밀 파일·백업/복원 절차를 마련한다. DB 포트를 인터넷에 공개하거나 여러 프로그램이 한 슈퍼유저를 공유하지 않는다. 사용할 PostgreSQL 버전과 확장, 복원·권한 검증은 그 프로그램의 이전 작업에서 결정한다.

## 현재 단계 이후

2026년 12월 11일 별도 앱·PostgREST·복원 DB를 연결해 로그인·권한·저장·교육·출석·엑셀과 실패 후 복구를 확인했다. [격리 실행 구성](review/README.md), [결과 기록](../../docs/handoff/changes/20261211-server-app-restored-db-verification.md)을 읽는다. 기존 준비 앱에는 계속 운영 키를 넣지 않는다.

R2 허용 출처와 첨부, 실제 AI/Telegram·예약 주소·중복 방지, TLS 인증서와 공개 ingress, 최종 DB 동기화, 기존 설치 앱/초안/로그인의 주소 이전과 자동 배포가 남아 있다. 운영 키와 준비 모드를 바꾸기 전에 별도로 검토한다. 보안 업데이트/커널 재부팅과 RAID 건강·서버 외부 백업도 공개 전 확인한다.

12월 11일 [시험 DB의 자동 암호화 백업·R2 외부 보관·복원](backup/README.md)을 구성하고 실패 후 마지막 성공 보존까지 확인했다. 이후 [실제 R2 저장·GitHub 외부 조회·실패 이메일 수신](../../docs/handoff/changes/20261211-server-external-integrations.md)도 확인했다. 기존 클라우드 운영 백업은 유지한다. 시간별 외부 감시 활성화와 RAID 상세 점검, 기존 봇/AI/서명 설정 확보는 남아 있다. 사진·첨부는 사용자 결정에 따라 R2 무료 티어 내에서 계속 사용하며 서버로 이동하지 않는다. [사용량·초기 검증 기록](../../docs/handoff/changes/20261211-server-backup-r2.md)을 따른다.

후보에 문제가 있으면 그 프로그램 서비스만 중지하고 해당 Caddy 조각을 비활성화한다. 데이터·볼륨·운영 DB는 삭제하지 않는다. 기존 Vercel 운영은 이 준비와 독립되어 계속 동작한다. 상세 변경·검증과 남은 항목은 해당 변경 기록을 따른다.

DB 우선 이전은 [접속 분리와 보호된 API 준비](database-api/README.md)를 따른다. API 후보는 교육부 공통 호스트의 `/teachers/_db`이며 현재 운영 URL/DB는 유지한다. 접속 분리와 [HTTPS·Vercel 시험 후보](database-api/HTTPS_REVIEW.md)의 44개 완료 체크를 확인했다. 공개 DB API는 시험 복원본만 연결하며 운영 DB 적용은 아직이다.

현재 이미지의 Next 빌드 캐시는 약 254MB다. 시험 실행에서도 `.next/cache`는 위 Quadlet처럼 별도 캐시 볼륨/폴더로 연결한다. 128MiB tmpfs에 기존 캐시가 복사되면 OCI 생성 중 공간 부족 오류가 발생한다. 서버 디스크 부족으로 오인하거나 전역 정리를 하지 않는다.
