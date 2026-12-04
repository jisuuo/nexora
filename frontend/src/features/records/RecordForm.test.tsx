import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { projectPageHandlers } from '../../test/fakeApi'
import { fixtures } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

interface CreateBody {
  workTypeId: number
  title: string
  reason: string
  approach: string
  requestIds: number[]
}

const secondRequest = { ...fixtures.request, id: 11, sender: '이대리', rawContent: '엑셀이 안 받아져요' }

/** 프로젝트 화면의 가짜 서버: 요청 2건, 작업 타입 2개, 이력 작성 API(저장하면 목록에 반영) */
function fakeProjectWithRequests(waitBeforeCreate?: () => Promise<void>) {
  const records: unknown[] = []
  const workTypes = [...fixtures.workTypes]
  const created: CreateBody[] = []
  server.use(
    ...projectPageHandlers({
      requests: [fixtures.request, secondRequest],
      records,
      workTypes,
    }),
    http.post('/api/projects/1/records', async ({ request }) => {
      const body = (await request.json()) as CreateBody
      created.push(body)
      if (waitBeforeCreate) await waitBeforeCreate()
      const record = {
        ...fixtures.record,
        id: 7,
        title: body.title,
        workTypeId: body.workTypeId,
        workTypeName: workTypes.find((t) => t.id === body.workTypeId)?.name,
        currentStatus: 'ANALYSIS',
        version: 0,
      }
      records.unshift(record)
      return HttpResponse.json(record, { status: 201 })
    }),
  )
  return { records, created, workTypes }
}

describe('이력 작성 (테스트 3)', () => {
  it('요청을 골라 저장하면 이력 목록에 나온다', async () => {
    // Given: 요청 2건이 있는 프로젝트
    const { created } = fakeProjectWithRequests()
    const { user } = renderApp('/projects/1')

    // When: [+ 이력 작성] → 타입·제목·왜·어떻게 입력, 요청 하나 체크 → [저장]
    await user.click(await screen.findByRole('button', { name: '+ 이력 작성' }))
    await user.selectOptions(await screen.findByLabelText('작업 타입'), '버그 수정')
    await user.type(screen.getByLabelText('제목'), '로그인 오류 수정')
    await user.type(screen.getByLabelText('왜'), '고객이 로그인하지 못한다')
    await user.type(screen.getByLabelText('어떻게'), '세션 만료 처리를 고친다')
    await user.click(await screen.findByRole('checkbox', { name: /김과장/ }))
    await user.click(screen.getByRole('button', { name: '저장' }))

    // Then: 고른 요청 번호가 함께 가고, 이력 목록에 나온다. 폼은 닫힌다
    const item = await screen.findByRole('link', { name: /로그인 오류 수정/ })
    expect(item).toHaveAttribute('href', '/records/7')
    expect(created).toEqual([
      {
        workTypeId: 1,
        title: '로그인 오류 수정',
        reason: '고객이 로그인하지 못한다',
        approach: '세션 만료 처리를 고친다',
        requestIds: [10],
      },
    ])
    expect(screen.queryByLabelText('제목')).not.toBeInTheDocument()
  })

  it('저장 중에는 저장 버튼이 잠긴다', async () => {
    // Given: 응답을 우리가 풀어 줄 때까지 저장 중인 서버
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    const { created } = fakeProjectWithRequests(() => gate)
    const { user } = renderApp('/projects/1')

    // When: 저장을 누른다
    await user.click(await screen.findByRole('button', { name: '+ 이력 작성' }))
    await user.selectOptions(await screen.findByLabelText('작업 타입'), '신규 개발')
    await user.type(screen.getByLabelText('제목'), '엑셀 다운로드')
    const save = screen.getByRole('button', { name: '저장' })
    await user.click(save)

    // Then: 저장 중엔 잠기고(두 번째 저장 불가), 끝나면 목록에 나온다
    await waitFor(() => expect(save).toBeDisabled())
    await user.click(save)
    release()
    expect(await screen.findByRole('link', { name: /엑셀 다운로드/ })).toBeInTheDocument()
    expect(created).toHaveLength(1)
  })

  it('제목이 비어 있으면 저장하지 않는다', async () => {
    // Given: 이력 작성 폼
    const { created } = fakeProjectWithRequests()
    const { user } = renderApp('/projects/1')
    await user.click(await screen.findByRole('button', { name: '+ 이력 작성' }))
    await user.selectOptions(await screen.findByLabelText('작업 타입'), '버그 수정')

    // When: 제목 없이 저장
    await user.click(screen.getByRole('button', { name: '저장' }))

    // Then: 제목칸이 잘못됨으로 표시되고(브라우저 기본 검사) 서버에는 가지 않는다
    expect(screen.getByLabelText('제목')).toBeInvalid()
    expect(created).toHaveLength(0)
  })

  it('"새 타입 추가"로 작업 타입을 만들면 선택 상자에 생기고 골라진다', async () => {
    // Given: 작업 타입 2개가 있고, 추가 API가 있는 서버
    const { workTypes } = fakeProjectWithRequests()
    server.use(
      http.post('/api/work-types', async ({ request }) => {
        const { name } = (await request.json()) as { name: string }
        const created = { id: 9, name }
        workTypes.push(created)
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    const { user } = renderApp('/projects/1')
    await user.click(await screen.findByRole('button', { name: '+ 이력 작성' }))

    // When: 새 타입을 추가한다
    await user.click(await screen.findByRole('button', { name: '새 타입 추가' }))
    await user.type(screen.getByLabelText('새 타입 이름'), '마이그레이션')
    await user.click(screen.getByRole('button', { name: '추가' }))

    // Then: 선택 상자에 생기고 이미 골라진 상태다
    await waitFor(() => expect(screen.getByLabelText('작업 타입')).toHaveDisplayValue('마이그레이션'))
  })
})
