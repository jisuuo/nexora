import { http, HttpResponse } from 'msw'
import { fixtures } from './fixtures'

/** 오류 응답. 모양은 백엔드·Nginx와 같다: {code, message, detail} (ADR-0015 결정 2) */
export function apiError(status: number, code: string, message: string, detail: unknown = null) {
  return HttpResponse.json({ code, message, detail }, { status })
}

/**
 * 프로젝트 화면(/projects/1)이 부르는 조회 API의 가짜 응답.
 * 배열을 그대로 돌려주므로, 테스트가 POST 핸들러에서 배열을 바꾸면 다음 조회에 반영된다(서버가 저장하는 것처럼).
 */
export function projectPageHandlers(
  state: {
    requests?: unknown[]
    records?: unknown[]
    workTypes?: unknown[]
  } = {},
) {
  const { requests = [], records = [], workTypes = [] } = state
  return [
    http.get('/api/projects/1', () => HttpResponse.json(fixtures.project)),
    http.get('/api/projects/1/requests', () => HttpResponse.json(requests)),
    http.get('/api/projects/1/records', () => HttpResponse.json(records)),
    http.get('/api/work-types', () => HttpResponse.json(workTypes)),
  ]
}
