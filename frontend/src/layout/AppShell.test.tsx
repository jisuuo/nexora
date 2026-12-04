import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { projectPageHandlers } from '../test/fakeApi'
import { fixtures, recordDetail } from '../test/fixtures'
import { renderApp } from '../test/render'
import { server } from '../test/server'

const otherProject = { id: 2, name: 'B사 ERP', createdAt: '2026-12-02T00:00:00Z' }

/** 공통 틀이 부르는 API의 가짜 서버: 프로젝트 2건(A사 그룹웨어=1번, B사 ERP=2번), 프로젝트 1번 화면, 이력 7번(프로젝트 1번 소속) */
function fakeShellApi() {
  server.use(
    http.get('/api/projects', () => HttpResponse.json([fixtures.project, otherProject])),
    ...projectPageHandlers(),
    http.get('/api/records/7', () => HttpResponse.json(recordDetail())),
  )
}

describe('공통 틀: 왼쪽 사이드바 (T6d)', () => {
  it('프로젝트 화면에서는 API의 프로젝트를 나열하고, 지금 프로젝트를 펼쳐 "요청·이력"을 현재 화면으로 표시한다', async () => {
    // Given: 프로젝트가 2건 있는 서버
    fakeShellApi()

    // When: A사 그룹웨어(1번)의 프로젝트 화면을 연다
    renderApp('/projects/1')

    // Then: 다른 프로젝트는 그 화면으로 가는 링크, 지금 프로젝트는 펼친 이름이고 하위의 "요청·이력"이 현재 화면이다
    const nav = await screen.findByRole('navigation', { name: '프로젝트' })
    const other = await within(nav).findByRole('link', { name: 'B사 ERP' })
    expect(other).toHaveAttribute('href', '/projects/2')
    expect(other).not.toHaveAttribute('aria-current')
    expect(within(nav).getByText('A사 그룹웨어')).toHaveAttribute('aria-current', 'true')
    const here = within(nav).getByRole('link', { name: '요청·이력' })
    expect(here).toHaveAttribute('href', '/projects/1')
    expect(here).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: '+ 프로젝트 등록' })).not.toHaveAttribute('aria-current')
  })

  it('프로젝트 목록 화면에서는 "+ 프로젝트 등록"이 현재 화면이고 프로젝트는 모두 링크다', async () => {
    // Given: 프로젝트가 2건 있는 서버
    fakeShellApi()

    // When: 처음 화면(/)을 연다
    renderApp('/')

    // Then: "+ 프로젝트 등록"(/)이 현재 화면이고, 어느 프로젝트도 펼쳐지지 않는다
    const nav = await screen.findByRole('navigation', { name: '프로젝트' })
    const register = within(nav).getByRole('link', { name: '+ 프로젝트 등록' })
    expect(register).toHaveAttribute('href', '/')
    expect(register).toHaveAttribute('aria-current', 'page')
    for (const name of ['A사 그룹웨어', 'B사 ERP']) {
      expect(await within(nav).findByRole('link', { name })).not.toHaveAttribute('aria-current')
    }
    expect(within(nav).queryByRole('link', { name: '요청·이력' })).not.toBeInTheDocument()
  })

  it('이력 화면에서는 이력이 속한 프로젝트를 펼치고 "이력 상세"가 현재 화면이다', async () => {
    // Given: 프로젝트 1번 소속의 이력 7번
    fakeShellApi()

    // When: 이력 상세를 연다
    renderApp('/records/7')

    // Then: A사 그룹웨어가 펼쳐지고, "요청·이력"은 돌아갈 링크, "이력 상세"가 현재 화면이다
    const nav = await screen.findByRole('navigation', { name: '프로젝트' })
    const here = await within(nav).findByRole('link', { name: '이력 상세' })
    expect(here).toHaveAttribute('href', '/records/7')
    expect(here).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByText('A사 그룹웨어')).toHaveAttribute('aria-current', 'true')
    const back = within(nav).getByRole('link', { name: '요청·이력' })
    expect(back).toHaveAttribute('href', '/projects/1')
    expect(back).not.toHaveAttribute('aria-current')
  })
})

describe('공통 틀: 공통 표시 줄 (T6d)', () => {
  // 갱신 시각이 "그 화면 주 조회가 성공한 때(dataUpdatedAt)"인지 정확히 보려고 현재 시각만 고정한다(타이머는 그대로)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-04T13:45:30+09:00'))
  })
  afterEach(() => vi.useRealTimers())

  it.each([
    { route: '/', scope: '전체 프로젝트' },
    { route: '/projects/1', scope: 'A사 그룹웨어' },
    { route: '/records/7', scope: 'A사 그룹웨어' },
  ])('$route 화면: 범위 "$scope", 출처, 갱신 시각(HH:mm), 미연동을 한 줄로 보여 준다', async ({ route, scope }) => {
    // Given: 13:45에 조회가 성공하는 서버
    fakeShellApi()

    // When: 화면을 연다
    renderApp(route)

    // Then: 범위(프로젝트 화면은 프로젝트 이름, /는 전체 프로젝트) · 출처 · 갱신 13:45 · 미연동 메일·메신저
    const info = await screen.findByRole('region', { name: '화면 정보' })
    await waitFor(() =>
      expect(info).toHaveTextContent(`범위 ${scope} 출처 유지보수 이력 갱신 13:45 미연동 메일·메신저`),
    )
  })
})

describe('공통 틀: 위쪽 경로 줄 (T6d)', () => {
  it.each([
    { route: '/', crumb: 'Engineering OS / 프로젝트 등록' },
    { route: '/projects/1', crumb: 'Engineering OS / A사 그룹웨어 / 요청·이력' },
    { route: '/records/7', crumb: 'Engineering OS / A사 그룹웨어 / 이력 상세' },
  ])('$route 화면: "$crumb"', async ({ route, crumb }) => {
    // Given: 프로젝트와 이력이 있는 서버
    fakeShellApi()

    // When: 화면을 연다
    renderApp(route)

    // Then: 위쪽 줄에 "Engineering OS / 프로젝트 이름 / 화면 이름"이 보인다 (/는 프로젝트가 없어 이름이 빠진다)
    const bar = await screen.findByRole('navigation', { name: '현재 위치' })
    await waitFor(() => expect(bar).toHaveTextContent(crumb))
  })
})
