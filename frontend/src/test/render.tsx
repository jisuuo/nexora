import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../App'

/**
 * 주소(route)에서 시작한 앱을 그린다. main.tsx와 같은 모양(QueryClientProvider > Router > App)이다.
 * queryClient를 돌려주므로 테스트가 캐시 무효화를 확인할 수 있다.
 */
export function renderApp(route: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user, queryClient }
}
