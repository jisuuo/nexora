import type { Project } from '../features/projects/api'
import type { AllowedNextStatus, RecordDetail, RecordResponse, StatusChange, WorkType } from '../features/records/api'
import type { MaintenanceRequest } from '../features/requests/api'

/**
 * 가짜 응답 재료. 타입은 화면이 쓰는 API 타입(각 feature의 api.ts)이다.
 * 백엔드 응답 record(WorkRecordController 등)와 필드가 어긋나면 여기서 컴파일 오류가 난다(ADR-0016 결과).
 */
const project: Project = { id: 1, name: 'A사 그룹웨어', createdAt: '2026-12-01T00:00:00Z' }

const request: MaintenanceRequest = {
  id: 10,
  projectId: 1,
  channel: 'MANUAL',
  sender: '김과장',
  rawContent: '로그인이 안 돼요',
  receivedAt: '2026-12-04T01:00:00Z',
}

const workTypes: WorkType[] = [
  { id: 1, name: '버그 수정' },
  { id: 2, name: '신규 개발' },
]

/** 고객 검수 상태, 버전 3 */
const record: RecordResponse = {
  id: 7,
  projectId: 1,
  workTypeId: 1,
  workTypeName: '버그 수정',
  title: '로그인 오류 수정',
  reason: '고객이 로그인하지 못한다',
  approach: '세션 만료 처리를 고친다',
  currentStatus: 'CUSTOMER_REVIEW',
  version: 3,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-04T00:00:00Z',
}

/** 고객 검수에서 갈 수 있는 상태 (ADR-0014 전이 표). 개발(반려)·보류는 메모 필수 */
const allowedFromCustomerReview: AllowedNextStatus[] = [
  { status: 'PRODUCTION_DEPLOYED', memoRequired: false },
  { status: 'DEVELOPMENT', memoRequired: true },
  { status: 'ON_HOLD', memoRequired: true },
]

const statusChanges: StatusChange[] = [
  { id: 1, fromStatus: null, toStatus: 'ANALYSIS', memo: null, changedBy: 'jisu', changedAt: '2026-12-01T00:00:00Z' },
  { id: 2, fromStatus: 'ANALYSIS', toStatus: 'DEVELOPMENT', memo: null, changedBy: 'jisu', changedAt: '2026-12-02T00:00:00Z' },
  { id: 3, fromStatus: 'DEVELOPMENT', toStatus: 'CUSTOMER_REVIEW', memo: null, changedBy: 'jisu', changedAt: '2026-12-03T00:00:00Z' },
]

export const fixtures = { project, request, workTypes, record, allowedFromCustomerReview, statusChanges }

/** 이력 상세 응답(GET /api/records/7)을 만든다. 필요한 칸만 바꿔 쓴다. */
export function recordDetail(overrides: Partial<RecordDetail> = {}): RecordDetail {
  return {
    record,
    requests: [request],
    statusChanges,
    allowedNextStatuses: allowedFromCustomerReview,
    ...overrides,
  }
}
