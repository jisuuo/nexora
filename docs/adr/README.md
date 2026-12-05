# Architecture Decision Records

설계 결정마다 한 파일씩 남긴다. 결정은 사람(지수)이 내리고, 근거도 결정한 사람의 말로 적는다.

| 번호 | 제목 | 상태 |
|---|---|---|
| [0001](0001-record-decisions-as-adr.md) | 설계 결정을 ADR로 남긴다 | 승인됨 |
| [0002](0002-week1-scope.md) | 1주차 범위: 프로젝트별 유지보수 이력 관리 | 승인됨 |
| [0003](0003-request-record-separation.md) | 요청과 이력을 분리하고 N:M으로 연결한다 | 승인됨 |
| [0004](0004-status-history-and-transaction.md) | 상태 변경은 추가만 하는 이력으로 남기고, 현재 상태와 한 트랜잭션으로 바꾼다 | 승인됨 |
| [0005](0005-optimistic-lock.md) | 이력의 동시 변경은 낙관적 락(버전 번호)으로 막는다 | 승인됨 |
| [0006](0006-three-tier-responsibilities.md) | 3-Tier(Web / WAS / DB)로 나누고 티어별 책임을 정한다 | 승인됨 |
| [0007](0007-tech-stack.md) | 프론트는 React+TS+Vite, WAS는 Spring Boot, DB는 PostgreSQL로 한다 | 승인됨 |
| [0008](0008-local-infrastructure.md) | 로컬 인프라는 Docker Compose, 외부 진입점은 Nginx 하나 | 승인됨 |
| [0009](0009-project-structure.md) | 모노레포로 관리하고, 코드는 업무 기준으로 나눈다 | 승인됨 |
| [0010](0010-timeout-ordering.md) | 타임아웃은 안쪽 티어부터 짧게 둔다 | 승인됨 |
| [0011](0011-db-accounts.md) | DB 계정을 관리자와 앱으로 나누고, 앱에는 필요한 권한만 준다 | 승인됨 |
| [0012](0012-request-idempotency.md) | 수동 입력 요청은 화면이 만든 키로 중복을 막고, 중복 제출에는 기존 요청을 돌려준다 | 승인됨 |
| [0013](0013-transitions-work-types-tests.md) | 바로 운영 반영의 출발 단계, 작업 타입 관리 방식, 테스트 실행 장소 | 승인됨 |
| [0014](0014-record-status-details.md) | 이력의 첫 상태, 필수 메모, 보류 복귀, 변경 주체, 상태 변경 검사 순서 | 승인됨 |
| [0015](0015-web-gateway-details.md) | Nginx 요청 횟수 제한, 관문 오류의 JSON 모양, 화면 개발 방식, app 주소 찾기, 실제 IP 전달 | 승인됨 |
| [0016](0016-web-screens.md) | 화면이 전이 규칙을 아는 방법, 데이터 조회·무효화, 화면 테스트, 백엔드 보완 분리 | 승인됨 (결정 4 일부 → 0017) |
| [0017](0017-e2e-playwright.md) | 화면 E2E 테스트를 Playwright로 실제 서버에 돌린다 | 제안됨 |

상태 값: 제안됨 → 승인됨 → (대체됨: ADR-xxxx). 승인은 ADR을 담은 PR의 merge로 한다.
