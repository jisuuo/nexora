import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, postJson } from '../../shared/api'

/** 백엔드 `ProjectController.ProjectResponse` */
export interface Project {
  id: number
  name: string
  createdAt: string
}

export function useProjects() {
  return useQuery({ queryKey: ['projects'], queryFn: () => api<Project[]>('/api/projects') })
}

/** id가 아직 없으면(이력 상세가 이력을 받기 전) 조회하지 않는다 */
export function useProject(id: number | undefined) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: id === undefined ? skipToken : () => api<Project>(`/api/projects/${id}`),
  })
}

export function useRegisterProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => postJson<Project>('/api/projects', { name }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  })
}
