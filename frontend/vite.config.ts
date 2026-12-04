import { defineConfig } from 'vite'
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
})
