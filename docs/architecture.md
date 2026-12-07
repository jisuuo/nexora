# nexora 구조 — 1주차

이 문서는 두 가지에 답한다.
- **A. 누가 누구에게 닿는가** (전체 구조)
- **B. 요청 하나가 어디를 지나가는가** (이력 상태 변경 한 번)

그림의 각 칸에는 근거가 되는 파일과 ADR을 적었다. 줄 번호는 바뀌기 쉬우니 파일 안에서 이름(`location /api/`, `changeStatus` 등)으로 찾는다.

## 한눈에 보기

| 티어 | 기술 | 맡는 일 | 하지 않는 일 |
|---|---|---|---|
| 브라우저 | React | 화면 표시, 버튼 숨김, 409 팝업 (편의) | 규칙 판단. 우회할 수 있으므로 믿지 않는다 |
| Web | Nginx | 유일한 입구, 화면 파일, `/api` 라우팅, 크기·횟수 제한 | 업무 내용 판단 |
| WAS | Spring Boot | 상태 전이 규칙, 트랜잭션 경계, 버전 조건 UPDATE | 화면 그리기 |
| DB | PostgreSQL | 한 문장의 원자적 판정, 제약, 추가만 되는 기록 | 업무 흐름 결정 |

원칙: 브라우저는 편의, WAS는 규칙, DB는 최후의 보장. 중요한 규칙은 여러 티어에서 겹쳐 막는다([ADR-0006](adr/0006-three-tier-responsibilities.md)).

---

## A. 전체 구조

```mermaid
flowchart TB
    subgraph mac["내 맥북"]
        browser["브라우저 (React)"]
        compose[/"compose.yaml<br/>(설계도: docker compose up 때 한 번 읽음)"/]

        subgraph docker["Docker"]
            subgraph front["front 네트워크"]
                web["web: Nginx :80<br/>화면 파일 + /api 관문"]
            end
            app["app: Spring Boot :8080<br/>(front와 back 둘 다)"]
            subgraph back["back 네트워크"]
                db[("db: PostgreSQL :5432")]
            end
        end
    end

    browser -- "127.0.0.1:8080 → web:80<br/>(Docker 포트 연결)" --> web
    web -- "/api/* → app:8080" --> app
    app -- "db:5432" --> db
    web -. "닿지 못함 (네트워크가 다름)" .-x db
    compose -. "이대로 만든다" .-> docker
```

| 항목 | 값 | 근거 |
|---|---|---|
| 밖에서 들어오는 입구 | `127.0.0.1:8080` → web 컨테이너의 80, 하나뿐 | `compose.yaml` web `ports`, [ADR-0006](adr/0006-three-tier-responsibilities.md) |
| `127.0.0.1`인 이유 | 내 맥북에서만 접속. `8080:80`으로 쓰면 기본값 0.0.0.0이 되어 같은 와이파이의 누구나 들어온다 | [ADR-0008](adr/0008-local-infrastructure.md) |
| app, db의 포트 | 밖으로 열지 않음 (`ports` 없음) | `compose.yaml` |
| nginx → app | `proxy_pass http://app:8080`. `app`이라는 이름은 요청마다 Docker 내장 DNS(`127.0.0.11`)로 IP를 찾고 2초만 기억한다. app이 재시작해 IP가 바뀌어도 따라간다 | `frontend/nginx/nginx.conf` `resolver`, [ADR-0015](adr/0015-web-gateway-details.md) |
| app → db | `jdbc:postgresql://db:5432/nexora`, 앱 계정(`nexora_app`)으로 | `compose.yaml` app `DB_URL`, [ADR-0011](adr/0011-db-accounts.md) |

compose.yaml은 요청이 지나가는 길에 있지 않다. Docker가 시작할 때 읽고 컨테이너, 네트워크, 포트 연결을 만드는 설계도다. 요청이 실제로 지나는 것은 Docker가 만든 포트 연결이다.

### nginx는 왜 db에 닿지 못하나

막는 것은 nginx 설정이 아니라 **Docker 네트워크**다. 같은 네트워크에 붙은 컨테이너끼리만 서로 보인다. `compose.yaml`의 `networks:` 세 줄이 전부다.

```yaml
db:  networks: [back]
app: networks: [front, back]   # 둘 다 적었으므로 app만 양쪽에 붙는다
web: networks: [front]
```

| 위치 | 붙은 네트워크 | 이름으로 찾을 수 있는 상대 |
|---|---|---|
| web | front | app |
| app | front, back | web, db |
| db | back | app |

- nginx를 뚫고 들어온 사람이 그 안에서 `db:5432`로 연결해도 실패한다. web에서는 `db`라는 이름이 없고, IP를 알아내도 길이 없다.
- `networks:`를 지우면 compose는 모두를 `default` 네트워크 하나에 붙인다. 기능은 그대로 돌아가서 아무도 눈치채지 못한 채 이 방어가 사라진다. 그래서 결정으로 남겼다([ADR-0008](adr/0008-local-infrastructure.md) 7번).

직접 확인(서버가 켜져 있을 때):
```bash
docker compose exec web nslookup db 127.0.0.11   # 못 찾음
docker compose exec app getent hosts db          # IP가 나옴
```

---

## B. 요청 하나: 이력 상태 변경

장면: 이력 #7(현재 "개발", version 3) 상세 화면에서 **[개발서버 반영]** 을 누른다.

```
POST /api/records/7/status-changes
{ "toStatus": "DEV_SERVER_DEPLOYED", "version": 3, "memo": null }
```

`version: 3`은 이 화면이 이력을 조회할 때 받아 둔 값이다.

```mermaid
sequenceDiagram
    autonumber
    participant B as ① 브라우저 (React)
    participant N as ② Nginx
    participant C as ③ Controller
    participant S as ④ Service
    participant D as ⑤ DB

    B->>N: POST /api/records/7/status-changes {version: 3}
    Note over N: /api/ 인가? · 본문 1MB 이하? (413)<br/>IP당 초당 10건 이하? (429)
    N->>C: app:8080 으로 전달 (X-Forwarded-For 붙임)
    Note over C: JSON → ChangeStatusCommand<br/>@Valid: 값이 비었나? (400)
    C->>S: changeStatus(7, 개발서버 반영, 3, memo)
    rect rgba(120, 120, 120, 0.12)
        Note over S,D: @Transactional — 여기서 시작
        S->>D: 이력 #7 조회
        Note over S: 없나? (404) · 버전 3 == 3? (409)<br/>전이 규칙? (422) · 필수 메모? (400)
        S->>D: UPDATE work_record SET 상태, version+1<br/>WHERE id=7 AND version=3
        D-->>S: 바뀐 행 수 (0이면 409)
        S->>D: INSERT status_change (개발 → 개발서버 반영)
        Note over S,D: COMMIT — 예외가 나면 UPDATE와 INSERT 모두 ROLLBACK
    end
    S-->>B: 200 {currentStatus: 개발서버 반영, version: 4}
    Note over B: ⑥ 캐시 무효화 ['record', 7], ['records', 프로젝트]<br/>→ GET으로 다시 조회 → 새 상태·새 버튼으로 그림
```

| 칸 | 하는 일 | 근거 |
|---|---|---|
| ① 브라우저 | 조회 때 받은 version을 담아 보낸다 | `frontend/src/features/records/StatusChangeForm.tsx` |
| ② Nginx | 기계적 검사만 한다. 업무 내용은 모른다 | `frontend/nginx/nginx.conf` `location /api/` |
| ③ Controller | 요청 **모양**만 본다. 업무 규칙은 여기 두지 않는다. 다른 입구(배치, 에이전트)에서도 같은 규칙이 지켜져야 하기 때문이다 | `WorkRecordController` `changeStatus`, `ChangeStatusCommand` |
| ④ Service | 트랜잭션 경계. 검사 순서: 404 → 409 → 422 → 400 → 버전 조건 UPDATE → 기록 추가 | `WorkRecordService` `changeStatus`, [ADR-0014](adr/0014-record-status-details.md) |
| ⑤ DB | 확인과 변경을 한 문장으로 실행한다. `status_change`는 트리거로 수정·삭제가 막혀 추가만 된다 | `WorkRecordRepository` `changeStatusIfVersionMatches`, `V1__init_maintenance_schema.sql` |
| ⑥ 화면 | 상태를 스스로 바꾸지 않고 서버에 다시 묻는다. 정답은 서버에만 있다 | `frontend/src/features/records/api.ts` `useChangeStatus`, [ADR-0007](adr/0007-tech-stack.md) |

현재 상태 변경(UPDATE)과 기록 추가(INSERT)는 **한 트랜잭션**이다. 상태만 바뀌고 기록이 없는 경우는 생기지 않는다([ADR-0004](adr/0004-status-history-and-transaction.md)).

### 실패하면 어디서 무엇이 나가나

| 코드 | 상황 | 만드는 곳 |
|---|---|---|
| 413 | 본문이 1MB를 넘음 | ② Nginx |
| 429 | 연타 (IP당 초당 10건, 순간 20건 초과) | ② Nginx — WAS까지 가지 않는다 |
| 502 | WAS가 꺼져 있음 | ② Nginx — 넘길 곳이 없다 |
| 504 | WAS가 30초 동안 응답 없음 | ② Nginx — "처리됐을 수 있으니 새로고침" 안내 |
| 400 | 값이 비었음 / 반려·보류인데 메모 없음 | ③ Controller / ④ Service |
| 404 | 없는 이력 | ④ Service |
| 422 | 갈 수 없는 상태 | ④ Service (`WorkStatus` 전이 표) |
| 409 | 다른 곳에서 먼저 바뀜 | ④ 버전 비교(1차), ⑤ UPDATE 0행(2차) |

Nginx가 만드는 오류도 WAS의 오류와 같은 `{code, message, detail}` 모양이다([ADR-0015](adr/0015-web-gateway-details.md) 결정 2). 화면은 `code`로 안내를 고른다.

### 타임아웃 순서: 안쪽이 먼저 포기한다

```
DB 커넥션 대기 3초  <  WAS 트랜잭션 10초  <  Nginx 30초
```

DB가 느리면 WAS가 10초에 먼저 포기하고 롤백한 뒤 응답한다. Nginx가 먼저 포기하면 사용자는 실패를 받았는데 안쪽에서는 처리가 계속되다 COMMIT될 수 있다. "실패라더니 바뀌어 있는" 상태를 막으려고 안쪽을 짧게 잡았다([ADR-0010](adr/0010-timeout-ordering.md)). 그래서 504는 WAS가 트랜잭션 밖에서 멈춘 경우처럼 드물게만 나온다.

### 두 탭이 동시에 누르면

```
         탭 A                                탭 B
t1  ④ 버전 비교: 3 == 3 통과           ④ 버전 비교: 3 == 3 통과   ← 둘 다 통과
t2  UPDATE ... WHERE version=3
    → 행을 바꾸는 중                   UPDATE ... WHERE version=3
                                       → A가 끝날 때까지 이 행에서 대기
t3  INSERT status_change, COMMIT
    (version = 4)
t4                                     대기가 풀림 → 다시 확인: version=3인가?
                                       → 아니다 → 0행 → 409, ROLLBACK
```

- ④의 버전 비교는 읽은 뒤에 비교하므로 거의 동시에 온 요청을 막지 못한다. 이미 바뀐 뒤에 옛 화면으로 누른 경우에 "규칙 위반(422)"이 아니라 "먼저 바뀜(409)"이라는 맞는 안내를 주는 용도다.
- 진짜 방어선은 ⑤의 UPDATE 한 문장이다. 확인과 변경이 한 문장이라 DB가 한 건만 통과시킨다.
- 우리 코드는 락을 잡지 않는다. t2의 짧은 대기는 PostgreSQL이 UPDATE 한 문장 동안 스스로 하는 것이다. 사람이 화면을 보는 동안에는 아무것도 잠겨 있지 않다(낙관적 락, [ADR-0005](adr/0005-optimistic-lock.md)).
- 늦은 쪽이 "기다렸다가 그대로 진행"하면 A의 변경을 덮어쓴다. 이것이 막으려던 갱신 손실이다.

---

## 알려진 약점

| 약점 | 상태 |
|---|---|
| 트랜잭션 시간 초과(10초) 때의 응답 모양. `ApiExceptionHandler`에 처리가 없어 `{code, message, detail}`이 아닌 Spring 기본 500으로 나갈 것으로 **추정**한다. 실행으로 확인하지 않았다 | 다음 태스크에서 테스트로 확인 |
| 화면이 429를 받으면 다시 시도하지 않는다 | 후속 제안 (PR #9) |
