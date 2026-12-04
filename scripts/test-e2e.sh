#!/bin/sh
# 화면 E2E 테스트(Playwright)를 실제 compose 서버에 돌린다 (ADR-0016 결정 4, .agent/T6-e2e.md).
#
# - 먼저 compose로 전체(db·app·web)를 최신으로 띄우고 healthy까지 기다린다. 이미 떠 있으면 바뀐 것만 다시 만든다.
# - 테스트는 맥의 Node로 http://localhost:8080 을 연다(Docker 안이 아니다). localhost만 안전한 출처라
#   요청 접수 폼의 crypto.randomUUID()가 동작한다(ADR-0015 결정 3).
# - 테스트는 각자 이름에 고유 값을 섞은 데이터를 만든다. 앱 계정에 DELETE가 없어 지우지 않으므로 DB에 데이터가 쌓인다.
# - 마지막 E8은 app을 멈췄다 다시 켠다(실패해도 켠다). 끝나면 스택은 켜 둔 채로 둔다. 내리기: docker compose down
# - 처음 한 번은 의존성과 브라우저가 필요하다: cd frontend && npm ci && npx playwright install chromium
#
# 사용법: ./scripts/test-e2e.sh           (한 번에 실행하고 목록 보고서를 출력)
#        ./scripts/test-e2e.sh --ui      (Playwright UI 모드로 지켜보기)
#        ./scripts/test-e2e.sh -g E1     (이름에 E1이 든 테스트만. 그 밖의 playwright test 옵션도 그대로 넘어간다)
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

docker compose up --build -d --wait --wait-timeout 300

cd frontend
# "--"는 뒤의 옵션(--ui 등)을 npm이 아니라 playwright에 넘기려는 것이다
npm run e2e -- "$@"
