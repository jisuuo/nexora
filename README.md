# nexora — Engineering OS

혼자 여러 고객사 프로젝트의 신규 개발과 유지보수를 맡는 개발자를 위한 업무 운영 도구.

**1주차 범위: 프로젝트별 유지보수 이력 관리** ([ADR-0002](docs/adr/0002-week1-scope.md))
고객 요청 원문을 받아 두고, 그 요청에서 나온 작업(이력)이 분석부터 운영 배포까지 어떤 길을 지났는지, 특히 **왜 반려되고 왜 멈췄는지**를 남긴다.

```
[브라우저] ──▶ [Web: Nginx] ──/api──▶ [WAS: Spring Boot] ──SQL──▶ [DB: PostgreSQL]
 React 화면     입구·정적 파일·         업무 규칙·트랜잭션·          저장·최후 방어
 (편의)         요청 제한·타임아웃      낙관적 락                   (제약·권한·트리거)
```
원칙: **브라우저는 편의, WAS는 규칙, DB는 최후의 보장** ([ADR-0006](docs/adr/0006-three-tier-responsibilities.md))

---

## 실행하기

필요한 것: **Docker** 하나. 맥에 Java·Node·PostgreSQL이 없어도 된다(빌드도 Docker 안에서 한다, [ADR-0008](docs/adr/0008-local-infrastructure.md)).

```bash
cp .env.example .env          # DB 비밀번호 파일. git에 올라가지 않는다
docker compose up --build     # db → app → web 순서로 뜬다 (첫 빌드는 몇 분 걸림)
```

브라우저에서 **http://localhost:8080** 을 연다.

| 주소 | 화면 |
|---|---|
| `/` | 프로젝트 등록 |
| `/projects/:id` | 요청 받은편지함·요청 접수, 유지보수 이력 표·이력 작성 |
| `/records/:id` | 이력 상세: 상태 타임라인(반려 사유), 상태 바꾸기, 연결된 요청 |

모든 화면 위쪽에 **범위·출처·갱신 시각·미연동**을 표시한다(1주차는 수동 입력만, 메일·메신저는 미연동).

### 열려 있는 문
| 무엇 | 주소 | 비고 |
|---|---|---|
| 화면 + API (Nginx) | `127.0.0.1:8080` | 유일한 입구. 같은 Wi-Fi의 다른 기기에서는 접속할 수 없다 |
| DB | `127.0.0.1:5432` | 로컬 확인용(DBeaver 등). `compose.override.yaml`에만 있다 |
| WAS | 없음 | 밖에 열지 않는다. 항상 Nginx를 거친다 |

### 끄기와 주의
```bash
docker compose down       # 끄기. 데이터(볼륨)는 남는다
docker compose down -v    # ⚠️ 데이터까지 지운다
```
- **`.env`의 비밀번호를 바꿨거나 예전에 띄운 볼륨이 있으면** 앱 계정 생성 스크립트(`db/init/`)가 다시 돌지 않아 WAS가 DB에 접속하지 못한다. 로컬 데이터를 버려도 되면 `docker compose down -v` 후 다시 띄운다.
- 앱 계정에는 **삭제 권한이 없다**([ADR-0011](docs/adr/0011-db-accounts.md)). 요청 원문과 상태 변경 기록은 고치거나 지울 수 없다. 테스트 데이터도 쌓인다.
- 서버 배포(HTTPS, 접근 제한, 백업)는 1주차 범위가 아니다. 서버에서는 `.env`에 반드시 다른 비밀번호를 쓴다.

---

## 무엇을 지키나 (1주차 설계)

| 문제 | 어떻게 | 어디서 |
|---|---|---|
| 상태 칸 하나를 덮어쓰면 "왜"가 사라진다 | 상태가 바뀔 때마다 기록을 **추가만** 하고, 현재 상태와 **한 트랜잭션**으로 바꾼다 | WAS + DB 트리거 ([0004](docs/adr/0004-status-history-and-transaction.md)) |
| 두 탭이 동시에 바꾸면 한쪽이 사라진다 | **낙관적 락**: `UPDATE … WHERE version = ?`, 0행이면 409 + 지금 상태 | WAS + DB ([0005](docs/adr/0005-optimistic-lock.md), [0014](docs/adr/0014-record-status-details.md)) |
| 규칙에 없는 상태 이동 | 전이 표 한 곳(`WorkStatus`), 위반은 422. 화면은 서버가 준 "갈 수 있는 상태"만 버튼으로 | WAS ([0013](docs/adr/0013-transitions-work-types-tests.md), [0016](docs/adr/0016-web-screens.md)) |
| 저장 버튼 두 번 → 요청 두 건 | 폼을 열 때 만든 **멱등 키**, 같은 키는 기존 요청을 돌려준다 | 화면 + WAS + DB UNIQUE ([0012](docs/adr/0012-request-idempotency.md)) |
| 화면은 실패, DB는 성공 | 타임아웃을 안쪽부터 짧게: DB 3초 < WAS 10초 < Nginx 30초 | 전 티어 ([0010](docs/adr/0010-timeout-ordering.md)) |
| 과도한 요청, 위조한 IP | Nginx 요청 제한(초당 10), 오류도 같은 JSON 모양, 실제 IP는 Nginx가 직접 본 값 | Web ([0015](docs/adr/0015-web-gateway-details.md)) |

상태 흐름:
```
분석 → 개발 → 개발서버 반영 → 고객 검수 → 운영 배포(끝, 이후 문제는 새 요청·새 이력)
```
| 되돌아가기·건너뛰기 | 메모 |
|---|---|
| 고객 검수 → 개발 (반려) | 필수 |
| 개발서버 반영 → 개발 (고객 검수 전 내부에서 버그 발견) | 선택 |
| 분석·개발 → 운영 배포 (바로 반영) | 선택 |
| 운영 배포 외 모든 상태 → 보류 | 필수 |
| 보류 → 분석·개발·개발서버 반영·고객 검수 | 선택 |

---

## 테스트

| 무엇을 | 명령 | 어디서 돈다 |
|---|---|---|
| 백엔드 (업무 규칙, 트랜잭션, 락, 권한) | `./scripts/test-backend.sh` | Docker (Gradle + Testcontainers PostgreSQL) |
| Web 관문 (캐시, 라우팅, 제한, 오류 JSON, 장애) | `./scripts/test-web.sh` | compose를 띄우고 curl |
| 화면 단위 (409 팝업, 숨김 버튼, 멱등 키…) | `cd frontend && npm test` | 맥의 Node (Vitest, 가짜 API) |
| 화면 E2E (실제 서버로 한 바퀴, 두 탭 409, WAS 멈춤…) | `./scripts/test-e2e.sh` / **`--ui`로 지켜보기** | 맥의 Node (Playwright) → `localhost:8080` |

- 모든 구현은 **TDD**로 했다: 테스트를 먼저 쓰고 실패(Red)를 본 뒤 코드를 쓴다. 각 PR에 Red/Green 출력이 남아 있다.
- 화면 테스트와 E2E는 맥에 Node가 필요하다. 처음 한 번: `cd frontend && npm ci && npx playwright install chromium`

## 화면 개발

```bash
docker compose up -d                       # db·app·web
cd frontend && npm ci && npm run dev       # http://localhost:5173 (저장하면 바로 반영)
```
개발 서버의 `/api`는 compose의 Nginx(`localhost:8080`)로 넘어간다. 실제와 같은 길(요청 제한, 오류 JSON)을 지나고 CORS 설정이 필요 없다([ADR-0015](docs/adr/0015-web-gateway-details.md) 결정 3).

---

## 저장소 구조

```
nexora/
├── compose.yaml, compose.override.yaml, .env.example
├── backend/     WAS (Spring Boot 4, Java 25)
│   └── src/main/java/com/nexora/
│       ├── project/   프로젝트
│       ├── request/   요청 원문 (수정 불가)
│       ├── record/    이력, 작업 타입, 상태 전이(WorkStatus), 상태 변경
│       └── common/    오류 응답 모양
│   └── src/main/resources/db/migration/   Flyway V1, V2 (스키마, 권한, 트리거)
├── frontend/    브라우저 + Web 티어 (React 19 + Vite 8 빌드 결과를 Nginx 1.29 이미지에 담음)
│   ├── nginx/nginx.conf      관문 설정
│   ├── src/features/         업무 기준: projects/, requests/, records/
│   ├── src/layout/, shared/  공통 틀, API 호출, 상태 표시
│   └── e2e/                  Playwright
├── db/init/     앱 계정 생성 (처음 한 번)
├── scripts/     test-backend.sh, test-web.sh, test-e2e.sh
└── docs/
    ├── adr/                  설계 결정 기록 0001~0017
    ├── glossary.md           업무 용어 ↔ 코드 이름
    └── engineering_os_plan_design_v01.html   제품·UI 설계안
```
업무 하나를 고칠 때 한 폴더만 보면 되도록 **업무 기준**으로 나눴다. "상태 변경"은 백엔드 `record/`, 프론트 `features/records/`에 있다([ADR-0009](docs/adr/0009-project-structure.md)).

## 문서
- **구조와 요청 하나의 경로:** [docs/architecture.md](docs/architecture.md) — 누가 누구에게 닿는가, 상태 변경 요청이 어디서 무엇을 검사하는가
- **설계 결정(ADR):** [docs/adr](docs/adr/README.md) — 결정마다 맥락, 검토한 대안, 치르는 대가를 남긴다
- **용어 대응표:** [docs/glossary.md](docs/glossary.md) — 업무 용어로 코드를 찾을 때 여기서 시작한다
- **제품·UI 설계안:** [docs/engineering_os_plan_design_v01.html](docs/engineering_os_plan_design_v01.html) — 브라우저로 연다

## 기술 스택
| 티어 | 기술 |
|---|---|
| 브라우저 | React 19, TypeScript 7, Vite 8, React Router, TanStack Query |
| Web | Nginx 1.29 |
| WAS | Spring Boot 4.1, Java 25, Spring Data JPA, Flyway |
| DB | PostgreSQL 18 (pgvector 이미지 — 이후 RAG 검색용) |
| 테스트 | JUnit + Testcontainers, Vitest + Testing Library + MSW, Playwright |
| 실행 | Docker Compose |
