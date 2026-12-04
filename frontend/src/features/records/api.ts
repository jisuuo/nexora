import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, postJson } from '../../shared/api'
import type { WorkStatus } from '../../shared/status'
import type { MaintenanceRequest } from '../requests/api'

/** 백엔드 `WorkRecordController.RecordResponse` */
export interface RecordResponse {
  id: number
  projectId: number
  workTypeId: number
  workTypeName: string
  title: string
  reason: string | null
  approach: string | null
  currentStatus: WorkStatus
  version: number
  createdAt: string
  updatedAt: string
}

/** 상태 변경 한 줄. fromStatus가 null이면 이력을 처음 만든 줄이다 */
export interface StatusChange {
  id: number
  fromStatus: WorkStatus | null
  toStatus: WorkStatus
  memo: string | null
  changedBy: string
  changedAt: string
}

/** 지금 상태에서 갈 수 있는 상태. 규칙은 WAS가 정해 준다(ADR-0016 결정 2) */
export interface AllowedNextStatus {
  status: WorkStatus
  memoRequired: boolean
}

export interface RecordDetail {
  record: RecordResponse
  requests: MaintenanceRequest[]
  statusChanges: StatusChange[]
  allowedNextStatuses: AllowedNextStatus[]
}

export interface WorkType {
  id: number
  name: string
}

/** 백엔드 `CreateRecordCommand` */
export interface CreateRecordCommand {
  workTypeId: number
  title: string
  reason: string
  approach: string
  requestIds: number[]
}

/** 백엔드 `ChangeStatusCommand`. version은 조회 때 받아 둔 값이다(ADR-0005) */
export interface ChangeStatusCommand {
  toStatus: WorkStatus
  version: number
  memo: string | null
}

/** 409 VERSION_CONFLICT의 detail: 지금 서버에 있는 상태 */
export interface ConflictDetail {
  currentStatus: WorkStatus
  version: number
  changedAt: string
  changedBy: string
}

/** 오류가 409 VERSION_CONFLICT(낡은 화면에서 저장)이면 detail을 꺼낸다. 아니면 null */
export function conflictOf(error: unknown): ConflictDetail | null {
  if (error instanceof ApiError && error.code === 'VERSION_CONFLICT' && error.detail) {
    return error.detail as ConflictDetail
  }
  return null
}

export function useRecords(projectId: number) {
  return useQuery({
    queryKey: ['records', projectId],
    queryFn: () => api<RecordResponse[]>(`/api/projects/${projectId}/records`),
  })
}

export function useRecordDetail(recordId: number) {
  return useQuery({
    queryKey: ['record', recordId],
    queryFn: () => api<RecordDetail>(`/api/records/${recordId}`),
  })
}

export function useCreateRecord(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (command: CreateRecordCommand) =>
      postJson<RecordResponse>(`/api/projects/${projectId}/records`, command),
    // 목록이 다시 조회될 때까지 저장 중으로 둔다(저장 버튼이 그동안 잠겨 있고, 폼은 목록이 바뀐 뒤 닫힌다)
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['records', projectId] }),
  })
}

export function useWorkTypes() {
  return useQuery({ queryKey: ['workTypes'], queryFn: () => api<WorkType[]>('/api/work-types') })
}

export function useAddWorkType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => postJson<WorkType>('/api/work-types', { name }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workTypes'] }),
  })
}

/**
 * 상태 변경. 성공하면 이 이력의 상세와 이 프로젝트의 이력 목록을 다시 조회한다 (ADR-0007 캐시 무효화).
 * 다시 조회가 끝날 때까지 저장 중으로 두어, 낡은 버전으로 또 누르는 일을 막는다.
 */
export function useChangeStatus(recordId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (command: ChangeStatusCommand) =>
      postJson<RecordResponse>(`/api/records/${recordId}/status-changes`, command),
    onSuccess: (changed) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['record', recordId] }),
        queryClient.invalidateQueries({ queryKey: ['records', changed.projectId] }),
      ]),
  })
}
