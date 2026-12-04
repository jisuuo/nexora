import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, postJson } from '../../shared/api'

/** 백엔드 `MaintenanceRequestController.RequestResponse`. HTTP의 Request와 헷갈리지 않게 업무 용어를 쓴다(glossary). */
export interface MaintenanceRequest {
  id: number
  projectId: number
  channel: 'MANUAL' | 'EMAIL' | 'MESSENGER'
  sender: string
  rawContent: string
  receivedAt: string
}

/** 백엔드 `ReceiveManualCommand`. idempotencyKey는 폼을 열 때 만든 UUID다(ADR-0012) */
export interface ReceiveRequestCommand {
  idempotencyKey: string
  sender: string
  rawContent: string
}

export function useRequests(projectId: number) {
  return useQuery({
    queryKey: ['requests', projectId],
    queryFn: () => api<MaintenanceRequest[]>(`/api/projects/${projectId}/requests`),
  })
}

export function useReceiveRequest(projectId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (command: ReceiveRequestCommand) =>
      postJson<MaintenanceRequest>(`/api/projects/${projectId}/requests`, command),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests', projectId] }),
  })
}
