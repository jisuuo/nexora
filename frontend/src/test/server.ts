import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { fixtures } from './fixtures'

/**
 * 화면 테스트가 쓰는 가짜 API 서버. 핸들러는 각 테스트가 server.use(...)로 붙인다.
 * 처음부터 있는 것은 모든 화면의 공통 틀(사이드바의 프로젝트 목록, 범위에 보일 프로젝트 이름)이 부르는 조회뿐이다.
 */
export const server = setupServer(
  http.get('/api/projects', () => HttpResponse.json([fixtures.project])),
  http.get('/api/projects/1', () => HttpResponse.json(fixtures.project)),
)
