import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { server } from './server'

// Node의 fetch는 상대 경로(/api/...)를 읽지 못한다. 브라우저처럼 현재 주소를 기준으로 절대 주소로 바꿔 준다.
const nativeFetch = globalThis.fetch
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
  typeof input === 'string' ? nativeFetch(new URL(input, location.href), init) : nativeFetch(input, init),
)

// 핸들러가 없는 요청은 조용히 넘기지 않고 오류로 만든다(가짜 API가 빠진 곳을 바로 알 수 있게)
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
