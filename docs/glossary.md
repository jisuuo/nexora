# 업무 용어 ↔ 코드 이름 대응표

업무 흐름을 코드에서 바로 찾기 위한 표다. 코드에서 모르는 이름이 나오면 여기서 찾고, 업무 용어로 코드를 찾을 때도 여기서 시작한다.

## 코드 이름 규칙 (지수 결정 2026-12-04)
코드 이름의 끝을 보면 그 class가 무슨 일을 하는지 알 수 있다.

| 이름 끝 / 표시 | 무엇 | Java 형태 | 예 |
|---|---|---|---|
| `@Entity`가 붙음 | DB 테이블과 매핑하는 데이터. JPA가 저장 후 id를 채워서 record로 못 만든다 | class | `Project`, `MaintenanceRequest` |
| `…Command` | **들어오는 값**(봉투). 화면이 보낸 JSON을 담는다 | record | `RegisterProjectCommand`, `ReceiveManualCommand` |
| `…Response` | **나가는 값**(봉투). 화면에 보낼 JSON을 담는다 | record | `ProjectResponse`, `RequestResponse` |
| `…Controller` | HTTP를 받아 Service에 넘긴다 | class | `ProjectController` |
| `…Service` | 업무 규칙을 확인하고 저장을 시킨다. **규칙은 여기에 있다** | class | `ProjectService` |
| `…Repository` | DB에서 찾고 저장한다 | interface | `ProjectRepository` |

- **"Request"는 업무 용어 "유지보수 요청"만 뜻한다.** HTTP로 들어오는 값에는 `Request`를 붙이지 않고 `Command`를 붙인다.
  - 이유(지수): 봉투 `ReceiveManualRequest`와 요청 그 자체 `MaintenanceRequest`의 이름이 비슷해서 코드를 읽을 때 헷갈렸다.
- 업무상 바뀌면 안 되는 값은 형태(record/class)가 아니라 **바꾸는 메서드를 만들지 않는 것**으로 막는다. 예: `MaintenanceRequest`에는 원문을 바꾸는 메서드가 없다.

## 개체 (명사)
| 업무 용어 | 코드 (Java 클래스 / TS 타입) | DB 테이블 | 근거 |
|---|---|---|---|
| 프로젝트 | `Project` | `project` | ADR-0003 |
| 요청 (원문) | `MaintenanceRequest` | `maintenance_request` | ADR-0003 |
| 입구 | `RequestChannel` (MANUAL, EMAIL, MESSENGER) | `maintenance_request.channel` | ADR-0002 |
| 유지보수 이력 | `WorkRecord` | `work_record` | ADR-0003 |
| 작업 타입 | `WorkType` (화면에서 추가) | `work_type`, `work_record.work_type_id` | ADR-0003, ADR-0013 |
| 요청–이력 연결 | `RequestRecordLink` | `request_record_link` | ADR-0003 |
| 상태 변경 (한 줄) | `StatusChange` | `status_change` | ADR-0004 |
| 현재 상태 | `WorkRecord.currentStatus` | `work_record.current_status` | ADR-0004 (비정규화) |
| 버전 | `WorkRecord.version` | `work_record.version` | ADR-0005 |
| 변경 주체 | `StatusChange.changedBy` | `status_change.changed_by` | ADR-0005 |

## 상태 (`WorkStatus`)
| 업무 용어 | 코드 |
|---|---|
| 분석 | `ANALYSIS` |
| 개발 | `DEVELOPMENT` |
| 개발서버 반영 | `DEV_SERVER_DEPLOYED` |
| 고객 검수 | `CUSTOMER_REVIEW` |
| 운영 배포 | `PRODUCTION_DEPLOYED` |
| 보류 | `ON_HOLD` |

## 작업 타입 (`work_type` 테이블) — ADR-0013
코드에 고정된 목록이 아니다. 화면에서 추가하고, 이름 바꾸기·삭제는 하지 않는다.
기본 값(넣은 순서 = 화면 순서): 버그 수정, 신규 개발, 리팩터링, 데이터 수정, 문의 응대, 설정 변경, 배포, 기타

## 행동 (동사) → 어디에 있나
| 업무 행동 | API | 코드 위치 |
|---|---|---|
| 프로젝트 등록 (이름 중복 → 409) | `POST /api/projects` | `project/ProjectService.register` |
| 프로젝트 목록 | `GET /api/projects` | `project/ProjectService.list` |
| 요청 접수 (수동 입력, 같은 키 다시 → 200 기존 요청) | `POST /api/projects/{id}/requests` | `request/MaintenanceRequestService.receive` |
| 프로젝트별 요청 목록 (최신순) | `GET /api/projects/{id}/requests` | `request/MaintenanceRequestService.listByProject` |
| 작업 타입 목록 | `GET /api/work-types` | `record/WorkTypeService.list` |
| 작업 타입 추가 (이름 중복 → 409) | `POST /api/work-types` | `record/WorkTypeService.add` |
| 이력 작성 (요청 연결 포함, 항상 분석에서 시작) | `POST /api/projects/{id}/records` | `record/WorkRecordService.create` |
| 프로젝트별 이력 목록 (최근 변경 순) | `GET /api/projects/{id}/records` | `record/WorkRecordService.listByProject` |
| 이력 상세 (연결된 요청 + 상태 변경 기록) | `GET /api/records/{id}` | `record/WorkRecordService.detail` |
| 상태 변경 (반려, 배포, 보류 포함) | `POST /api/records/{id}/status-changes` | `record/WorkRecordService.changeStatus` |
| 상태 전이 규칙, 필수 메모 (규칙 위반 → 422) | — | `record/WorkStatus.canChangeTo`, `requiresMemoTo` |
| 동시 변경 충돌 → 409 | — | `record/WorkRecordRepository.changeStatusIfVersionMatches` + `common/ApiExceptionHandler` |
