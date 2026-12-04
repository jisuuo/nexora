# 업무 용어 ↔ 코드 이름 대응표

업무 흐름을 코드에서 바로 찾기 위한 표다. 코드에서 모르는 이름이 나오면 여기서 찾고, 업무 용어로 코드를 찾을 때도 여기서 시작한다.

## 개체 (명사)
| 업무 용어 | 코드 (Java 클래스 / TS 타입) | DB 테이블 | 근거 |
|---|---|---|---|
| 프로젝트 | `Project` | `project` | ADR-0003 |
| 요청 (원문) | `MaintenanceRequest` | `maintenance_request` | ADR-0003 |
| 입구 | `RequestChannel` (MANUAL, EMAIL, MESSENGER) | `maintenance_request.channel` | ADR-0002 |
| 유지보수 이력 | `WorkRecord` | `work_record` | ADR-0003 |
| 작업 타입 | `WorkType` | `work_record.work_type` | ADR-0003 |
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

## 작업 타입 (`WorkType`) — 초기값, 지수 확인 필요
| 업무 용어 | 코드 |
|---|---|
| 버그 수정 | `BUG_FIX` |
| 신규 개발 | `NEW_FEATURE` |
| 리팩터링 | `REFACTORING` |
| 데이터 수정 | `DATA_FIX` |
| 기타 | `OTHER` |

## 행동 (동사) → 어디에 있나
| 업무 행동 | API | 코드 위치 |
|---|---|---|
| 프로젝트 등록 | `POST /api/projects` | `project/ProjectService.register` |
| 요청 접수 (수동 입력) | `POST /api/projects/{id}/requests` | `request/MaintenanceRequestService.receive` |
| 이력 작성 (요청 연결 포함) | `POST /api/projects/{id}/records` | `record/WorkRecordService.create` |
| 상태 변경 (반려, 배포, 보류 포함) | `POST /api/records/{id}/status-changes` | `record/StatusChangeService.changeStatus` |
| 상태 전이 규칙 | — | `record/StatusTransitionPolicy` |
| 동시 변경 충돌 → 409 | — | `record/StatusChangeService` + `common/ApiExceptionHandler` |
