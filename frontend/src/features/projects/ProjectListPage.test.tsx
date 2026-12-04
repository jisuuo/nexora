import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiError } from '../../test/fakeApi'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

describe('프로젝트 목록 화면 (테스트 1)', () => {
  it('프로젝트를 등록하면 목록에 나오고 입력칸이 비워진다', async () => {
    // Given: 프로젝트가 하나도 없는 서버
    const projects: unknown[] = []
    server.use(
      http.get('/api/projects', () => HttpResponse.json(projects)),
      http.post('/api/projects', async ({ request }) => {
        const { name } = (await request.json()) as { name: string }
        const created = { id: 1, name, createdAt: '2026-12-04T00:00:00Z' }
        projects.push(created)
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    const { user } = renderApp('/')

    // When: 이름을 입력하고 [등록]을 누른다
    await user.type(await screen.findByLabelText('프로젝트 이름'), 'A사 그룹웨어')
    await user.click(screen.getByRole('button', { name: '등록' }))

    // Then: 목록에 프로젝트가 나오고, 프로젝트 화면으로 가는 링크다 (사이드바에도 같은 링크가 있어 본문 안에서 찾는다)
    const link = await within(screen.getByRole('main')).findByRole('link', { name: 'A사 그룹웨어' })
    expect(link).toHaveAttribute('href', '/projects/1')
    expect(screen.getByLabelText('프로젝트 이름')).toHaveValue('')
  })

  it('이름이 이미 있으면 "이미 있는 이름입니다"를 보여 준다', async () => {
    // Given: 같은 이름이 있어 409 DUPLICATE_NAME으로 답하는 서버
    server.use(
      http.get('/api/projects', () => HttpResponse.json([{ id: 1, name: 'A사 그룹웨어', createdAt: '2026-12-01T00:00:00Z' }])),
      http.post('/api/projects', () => apiError(409, 'DUPLICATE_NAME', '이미 등록된 프로젝트 이름입니다')),
    )
    const { user } = renderApp('/')

    // When: 같은 이름으로 등록한다
    await user.type(await screen.findByLabelText('프로젝트 이름'), 'A사 그룹웨어')
    await user.click(screen.getByRole('button', { name: '등록' }))

    // Then: 안내가 나오고, 목록은 그대로 한 건이다 (본문 안의 링크만 센다. 사이드바는 따로 있다)
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 있는 이름입니다')
    expect(within(screen.getByRole('main')).getAllByRole('link')).toHaveLength(1)
  })
})
