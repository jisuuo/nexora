import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiError, projectPageHandlers } from '../../test/fakeApi'
import { fixtures } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

interface ReceivedBody {
  idempotencyKey: string
  sender: string
  rawContent: string
}

/** 접수 API의 가짜 서버. 받은 본문을 모아 두고, 응답은 respond가 정한다. */
function fakeReceiveApi(respond: (call: number) => Promise<Response> | Response) {
  const requests: unknown[] = []
  const received: ReceivedBody[] = []
  server.use(
    ...projectPageHandlers({ requests }),
    http.post('/api/projects/1/requests', async ({ request }) => {
      received.push((await request.json()) as ReceivedBody)
      return respond(received.length)
    }),
  )
  return { requests, received }
}

async function fillAndSubmit(user: ReturnType<typeof renderApp>['user'], sender: string, rawContent: string) {
  await user.clear(await screen.findByLabelText('보낸 사람'))
  await user.type(screen.getByLabelText('보낸 사람'), sender)
  await user.type(screen.getByLabelText('원문'), rawContent)
  await user.click(screen.getByRole('button', { name: '접수' }))
}

describe('요청 접수 (테스트 2: 두 번 눌러도 같은 멱등 키)', () => {
  it('접수 버튼을 두 번 눌러도 같은 멱등 키로만 보내고, 저장 중엔 버튼이 잠긴다', async () => {
    // Given: 응답을 우리가 풀어 줄 때까지 저장 중인 서버
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    const api = fakeReceiveApi(async () => {
      await gate
      api.requests.unshift(fixtures.request)
      return HttpResponse.json(fixtures.request, { status: 201 })
    })
    const { user } = renderApp('/projects/1')

    // When: 두 번 누른다
    await user.type(await screen.findByLabelText('보낸 사람'), '김과장')
    await user.type(screen.getByLabelText('원문'), '로그인이 안 돼요')
    const submit = screen.getByRole('button', { name: '접수' })
    await user.dblClick(submit)

    // Then: 저장 중엔 버튼이 잠기고, 서버에 간 키는 모두 같다
    await waitFor(() => expect(submit).toBeDisabled())
    expect(api.received.length).toBeGreaterThanOrEqual(1)
    expect(new Set(api.received.map((r) => r.idempotencyKey)).size).toBe(1)
    expect(api.received[0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)

    // 저장이 끝나면 목록에 나오고 버튼이 풀린다
    release()
    expect(await screen.findByText('로그인이 안 돼요')).toBeInTheDocument()
    await waitFor(() => expect(submit).toBeEnabled())
  })

  it('저장이 실패해 다시 눌러도 같은 멱등 키로 보낸다(처리됐을 수 있는 504 뒤의 재시도)', async () => {
    // Given: 첫 번째는 504, 두 번째는 201로 답하는 서버
    const api = fakeReceiveApi((call) =>
      call === 1
        ? apiError(504, 'WAS_TIMEOUT', '서버 응답이 늦습니다')
        : HttpResponse.json(fixtures.request, { status: 201 }),
    )
    const { user } = renderApp('/projects/1')

    // When: 접수 → 504 안내 → 같은 폼에서 다시 [접수]
    await fillAndSubmit(user, '김과장', '로그인이 안 돼요')
    expect(await screen.findByRole('alert')).toHaveTextContent('처리됐을 수 있으니 새로고침해서 확인하세요')
    await user.click(screen.getByRole('button', { name: '접수' }))

    // Then: 두 번 모두 같은 키다
    await waitFor(() => expect(api.received).toHaveLength(2))
    expect(api.received[1].idempotencyKey).toBe(api.received[0].idempotencyKey)
  })

  it('접수에 성공하면 폼을 비우고, 다음 접수는 새 멱등 키를 쓴다', async () => {
    // Given: 항상 201로 답하는 서버
    const api = fakeReceiveApi(() => HttpResponse.json(fixtures.request, { status: 201 }))
    const { user } = renderApp('/projects/1')

    // When: 한 건 접수한 뒤, 이어서 다른 내용을 접수한다
    await fillAndSubmit(user, '김과장', '로그인이 안 돼요')
    await waitFor(() => expect(screen.getByLabelText('원문')).toHaveValue(''))
    await fillAndSubmit(user, '이대리', '엑셀이 안 받아져요')

    // Then: 서로 다른 키로 두 건이 갔다
    await waitFor(() => expect(api.received).toHaveLength(2))
    expect(api.received[1].idempotencyKey).not.toBe(api.received[0].idempotencyKey)
  })
})
