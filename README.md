# 교사광장 Next.js

현재 사용자 화면은 Next.js 한 사이트입니다. 개발 전 [AGENTS.md](AGENTS.md), [시작 문서](docs/handoff/START_HERE.md), [전환 기록](docs/handoff/changes/20261210-next-only-cutover.md)을 읽으세요.

Node 24.x에서 루트와 next-app의 npm 의존성을 설치한 뒤 `node tools/fetch-operating-assets.mjs`, `npm run check:handoff`, `npm run test:handoff`, `npm run build:handoff` 순서로 검증합니다. 비밀 설정과 운영 DB 자료는 저장소에 없습니다. 기존 업무·권한·기기 저장 계약을 유지하며 문제는 Next.js에서 수정합니다.
