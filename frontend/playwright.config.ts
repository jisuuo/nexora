import { defineConfig, devices } from '@playwright/test'

/**
 * E2E(Playwright): 실제로 떠 있는 compose 서버(http://localhost:8080)를 브라우저로 쓴다.
 * 화면 단위 테스트(Vitest + 가짜 API)와 달리 Nginx·WAS·DB까지 이어서 확인한다.
 *
 * - 맥의 Node로 실행한다. localhost는 안전한 출처라 crypto.randomUUID()가 있다(요청 접수 폼이 쓴다).
 * - workers 1, 순서대로: 보기 쉽고, E8이 app을 멈추므로 다른 테스트와 겹치면 안 된다.
 * - 실행: npm run e2e:ui (UI 모드로 지켜보기) / npm run e2e (한 번에)
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000, // 테스트 하나
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:8080',
    actionTimeout: 10_000, // 클릭·입력 하나
    navigationTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
