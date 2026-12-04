import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // 개발 서버(npm run dev)의 /api는 compose의 Nginx로 넘긴다. app 포트는 열지 않는다(ADR-0006).
      // 개발 중에도 실제와 같은 길(횟수 제한, 오류 JSON)을 지나고, 같은 출처라 CORS가 필요 없다(ADR-0015 결정 3).
      '/api': 'http://localhost:8080',
    },
  },
  // 화면 테스트(Vitest): 브라우저 대신 jsdom, API는 MSW 가짜 응답(ADR-0016 결정 4)
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // 시각 표시(12/4 15:02)가 실행하는 컴퓨터의 시간대에 따라 달라지지 않게 고정한다
    env: { TZ: 'Asia/Seoul' },
    // e2e/는 Playwright가 실제 서버로 돌리는 테스트라 Vitest가 집지 않게 한다
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
