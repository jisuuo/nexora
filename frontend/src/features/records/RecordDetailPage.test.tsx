import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiError } from '../../test/fakeApi'
import { fixtures, recordDetail } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import type { ChangeStatusCommand, RecordDetail, RecordResponse } from './api'

/**
 * 이력 7번의 가짜 서버. 조회(GET)는 state.detail을 돌려주고, 상태 변경(POST)은 onStatusChange가 답한다.
 * 기본 답은 "성공": 상태·버전·기록을 바꿔 저장하므로 다시 조회하면 바뀐 모습이 온다.
 */
function fakeRecordApi(detail: RecordDetail = recordDetail()) {
  const api = {
    state: { detail },
    gets: 0,
    posts: [] as ChangeStatusCommand[],
    onStatusChange: (body: ChangeStatusCommand): Response => applyChange(body),
  }

  function applyChange(body: ChangeStatusCommand) {
    const before = api.state.detail
    const record: RecordResponse = { ...before.record, currentStatus: body.toStatus, version: body.version + 1, updatedAt: '2026-12-04T06:00:00Z' }
    api.state.detail = {
      ...before,
      record,
      statusChanges: [
        ...before.statusChanges,
        {
          id: before.statusChanges.length + 1,
          fromStatus: before.record.currentStatus,
          toStatus: body.toStatus,
          memo: body.memo,
          changedBy: 'jisu',
          changedAt: '2026-12-04T06:00:00Z',
        },
      ],
      // 보류에서는 분석으로 돌아갈 수 있다(ADR-0014). 그 밖에는 끝이라고 단순화했다
      allowedNextStatuses: body.toStatus === 'ON_HOLD' ? [{ status: 'ANALYSIS', memoRequired: false }] : [],
    }
    return HttpResponse.json(record)
  }

  server.use(
    http.get('/api/records/7', () => {
      api.gets++
      return HttpResponse.json(api.state.detail)
    }),
    http.post('/api/records/7/status-changes', async ({ request }) => {
      const body = (await request.json()) as ChangeStatusCommand
      api.posts.push(body)
      return api.onStatusChange(body)
    }),
  )
  return api
}

/**
 * 이력 머리 줄("REC-7 버그 수정 [상태 알약] v3")에 현재 상태와 버전이 보이는지 본다.
 * 예전에는 "현재: 고객 검수 (v3)" 한 문장이었고, 디자인 반영(T6d)으로 알약 + 고정폭 버전으로 나뉘었다. 확인하는 뜻은 같다.
 */
async function expectCurrent(statusName: string, version: number) {
  await waitFor(() =>
    expect(screen.getByRole('group', { name: '이력 요약' })).toHaveTextContent(`${statusName} v${version}`),
  )
}

describe('이력 상세: 갈 수 있는 상태만 버튼으로 (테스트 4)', () => {
  it('서버가 준 다음 상태만 버튼으로 보인다', async () => {
    // Given: 고객 검수 상태의 이력. 서버가 운영 배포·개발·보류만 갈 수 있다고 알려 준다
    fakeRecordApi()

    // When: 이력 상세를 연다
    renderApp('/records/7')

    // Then: 이력 내용과 현재 상태(버전 포함)가 보이고, 허용된 세 버튼만 있다
    expect(await screen.findByRole('heading', { name: '로그인 오류 수정' })).toBeInTheDocument()
    await expectCurrent('고객 검수', 3)
    expect(screen.getByText(/김과장/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '운영 배포' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '개발' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '보류' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '분석' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '개발서버 반영' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '고객 검수' })).not.toBeInTheDocument()
  })

  it('상태 변경 기록을 한글 상태 이름으로 보여 준다', async () => {
    // Given: 분석 → 개발 → 고객 검수까지 간 이력
    fakeRecordApi()

    // When: 이력 상세를 연다
    renderApp('/records/7')

    // Then: 첫 줄은 "없음 → 분석"
    expect(await screen.findByText('없음 → 분석')).toBeInTheDocument()
    expect(screen.getByText('분석 → 개발')).toBeInTheDocument()
    expect(screen.getByText('개발 → 고객 검수')).toBeInTheDocument()
  })

  it('갈 수 있는 상태가 없으면(운영 배포) 상태 버튼이 없다', async () => {
    // Given: 끝 상태인 운영 배포 이력
    fakeRecordApi(
      recordDetail({
        record: { ...fixtures.record, currentStatus: 'PRODUCTION_DEPLOYED', version: 5 },
        allowedNextStatuses: [],
      }),
    )

    // When: 이력 상세를 연다
    renderApp('/records/7')

    // Then: 버튼 대신 안내가 나온다
    await expectCurrent('운영 배포', 5)
    expect(screen.getByText('더 이상 바꿀 수 있는 상태가 없습니다')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '보류' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/메모/)).not.toBeInTheDocument()
  })
})

describe('이력 상세: 반려·보류는 메모 필수 (테스트 5)', () => {
  it('보류 버튼은 메모가 비어 있으면(공백만 있어도) 서버로 보내지 않는다', async () => {
    // Given: 보류가 메모 필수인 이력
    const api = fakeRecordApi()
    const { user } = renderApp('/records/7')

    // When: 메모 없이 [보류]를 누른다. 공백만 넣어도 같다
    await user.click(await screen.findByRole('button', { name: '보류' }))
    await user.type(screen.getByLabelText(/메모/), '   ')
    await user.click(screen.getByRole('button', { name: '보류' }))

    // Then: 메모를 입력하라는 안내가 나오고 요청은 가지 않는다
    expect(await screen.findByRole('alert')).toHaveTextContent('메모를 입력하세요')
    expect(api.posts).toHaveLength(0)
  })

  it('메모를 쓰면 보류로 바꿀 수 있고, 조회 때 받은 버전을 함께 보낸다', async () => {
    // Given: 버전 3인 이력
    const api = fakeRecordApi()
    const { user } = renderApp('/records/7')

    // When: 메모를 쓰고 [보류]
    await user.type(await screen.findByLabelText(/메모/), ' 고객 답변 대기 ')
    await user.click(screen.getByRole('button', { name: '보류' }))

    // Then: 앞뒤 공백을 뗀 메모와 버전 3이 간다
    await waitFor(() => expect(api.posts).toEqual([{ toStatus: 'ON_HOLD', version: 3, memo: '고객 답변 대기' }]))
  })

  it('메모가 필수가 아닌 운영 배포는 메모 없이 바꿀 수 있다(메모는 null로 보낸다)', async () => {
    // Given: 운영 배포가 메모 필수가 아닌 이력
    const api = fakeRecordApi()
    const { user } = renderApp('/records/7')

    // When: 메모 없이 [운영 배포]
    await user.click(await screen.findByRole('button', { name: '운영 배포' }))

    // Then: 막히지 않고 memo: null로 간다
    await waitFor(() => expect(api.posts).toEqual([{ toStatus: 'PRODUCTION_DEPLOYED', version: 3, memo: null }]))
  })
})

describe('이력 상세: 상태 변경 성공 (테스트 6)', () => {
  it('성공하면 상세를 다시 조회해 새 상태와 기록 한 줄이 보이고, 이력·목록 캐시를 무효화한다', async () => {
    // Given: 고객 검수 이력 (서버는 변경을 저장한다)
    const api = fakeRecordApi()
    const { user, queryClient } = renderApp('/records/7')
    await expectCurrent('고객 검수', 3)
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    // When: [운영 배포]
    await user.click(screen.getByRole('button', { name: '운영 배포' }))

    // Then: 다시 조회한 새 상태·버전과 기록 한 줄이 보이고, 더 갈 곳이 없다
    await expectCurrent('운영 배포', 4)
    expect(screen.getByText('고객 검수 → 운영 배포')).toBeInTheDocument()
    expect(screen.getByText('더 이상 바꿀 수 있는 상태가 없습니다')).toBeInTheDocument()
    expect(api.gets).toBe(2)
    // 이 이력의 상세와, 이 프로젝트의 이력 목록 이름(key)을 무효화했다 (ADR-0007)
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['record', 7] }))
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['records', 1] }))
  })

  it('성공하면 메모는 기록 한 줄에 남고 메모 입력칸은 비워진다', async () => {
    // Given: 메모를 쓴 채로
    fakeRecordApi()
    const { user } = renderApp('/records/7')
    await user.type(await screen.findByLabelText(/메모/), '고객 답변 대기')

    // When: 보류로 바꾼다
    await user.click(screen.getByRole('button', { name: '보류' }))

    // Then: 메모는 기록에 남고, 다음 변경을 위한 입력칸은 비어 있다
    await expectCurrent('보류', 4)
    expect(screen.getByText('"고객 답변 대기"')).toBeInTheDocument()
    expect(screen.getByLabelText(/메모/)).toHaveValue('')
  })
})

describe('이력 상세: 409 VERSION_CONFLICT (테스트 7)', () => {
  it('다른 곳에서 먼저 바뀌었으면 팝업에 현재 상태·시각·주체를 보이고, [새로고침]을 누르면 새 상태로 다시 그린다', async () => {
    // Given: 내가 연 뒤 다른 탭이 먼저 운영 배포로 바꿨다 (서버는 409와 현재 상태를 준다)
    const api = fakeRecordApi()
    api.onStatusChange = () => {
      const record: RecordResponse = { ...fixtures.record, currentStatus: 'PRODUCTION_DEPLOYED', version: 4, updatedAt: '2026-12-04T06:02:00Z' }
      api.state.detail = recordDetail({
        record,
        statusChanges: [
          ...fixtures.statusChanges,
          { id: 4, fromStatus: 'CUSTOMER_REVIEW', toStatus: 'PRODUCTION_DEPLOYED', memo: null, changedBy: 'jisu', changedAt: '2026-12-04T06:02:00Z' },
        ],
        allowedNextStatuses: [],
      })
      return apiError(409, 'VERSION_CONFLICT', '이미 다른 곳에서 변경되었습니다', {
        currentStatus: 'PRODUCTION_DEPLOYED',
        version: 4,
        changedAt: '2026-12-04T06:02:00Z',
        changedBy: 'jisu',
      })
    }
    const { user } = renderApp('/records/7')

    // When: 낡은 화면(버전 3)에서 [개발(반려)]를 메모와 함께 누른다
    await user.type(await screen.findByLabelText(/메모/), '에러 문구 변경 요청')
    await user.click(screen.getByRole('button', { name: '개발' }))

    // Then: 팝업이 뜨고 현재 상태·시각·주체가 보인다. 화면은 아직 옛 상태다
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('다른 곳에서 먼저 변경되었습니다')).toBeInTheDocument()
    expect(dialog).toHaveTextContent('지금 상태 운영 배포 12/4 15:02 · jisu')
    await expectCurrent('고객 검수', 3)

    // When: [새로고침]
    await user.click(within(dialog).getByRole('button', { name: '새로고침' }))

    // Then: 팝업이 닫히고 새 상태·버전으로 다시 그린다
    await expectCurrent('운영 배포', 4)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.gets).toBe(2)
  })
})

describe('이력 상세: 끝 상태 안내 (T6d)', () => {
  it('운영 배포 이력은 버튼 대신 "새 요청과 새 이력으로 남깁니다" 안내를 보여 준다', async () => {
    // Given: 끝 상태인 운영 배포 이력 (ADR-0004: 이후 문제는 새 요청과 새 이력)
    fakeRecordApi(
      recordDetail({
        record: { ...fixtures.record, currentStatus: 'PRODUCTION_DEPLOYED', version: 5 },
        allowedNextStatuses: [],
      }),
    )

    // When: 이력 상세를 연다
    renderApp('/records/7')

    // Then: 끝 상태 안내가 나오고, 화면에 버튼이 하나도 없다
    expect(await screen.findByText('운영 배포 완료 — 이후 문제는 새 요청과 새 이력으로 남깁니다')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('이력 상세: 오류는 code별로 안내 (테스트 8)', () => {
  it.each([
    {
      name: '422 INVALID_TRANSITION은 서버가 준 문구를 보여 준다',
      status: 422,
      code: 'INVALID_TRANSITION',
      message: '고객 검수에서 분석으로는 바꿀 수 없습니다',
      shown: '고객 검수에서 분석으로는 바꿀 수 없습니다',
    },
    {
      name: '502 WAS_UNAVAILABLE은 서버에 연결할 수 없다고 안내한다',
      status: 502,
      code: 'WAS_UNAVAILABLE',
      message: 'upstream connect error',
      shown: '서버에 연결할 수 없습니다',
    },
    {
      name: '504 WAS_TIMEOUT은 처리됐을 수 있으니 새로고침해서 확인하라고 안내한다',
      status: 504,
      code: 'WAS_TIMEOUT',
      message: 'upstream timed out',
      shown: '처리됐을 수 있으니 새로고침해서 확인하세요',
    },
    {
      name: '429 TOO_MANY_REQUESTS는 서버가 준 문구를 보여 준다',
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      message: '요청이 너무 많습니다. 잠시 후 다시 시도하세요',
      shown: '요청이 너무 많습니다. 잠시 후 다시 시도하세요',
    },
    {
      name: '400 BAD_REQUEST는 서버가 준 문구를 보여 준다',
      status: 400,
      code: 'BAD_REQUEST',
      message: '반려·보류는 메모가 필요합니다',
      shown: '반려·보류는 메모가 필요합니다',
    },
  ])('$name', async ({ status, code, message, shown }) => {
    // Given: 상태 변경이 오류로 끝나는 서버
    const api = fakeRecordApi()
    api.onStatusChange = () => apiError(status, code, message)
    const { user } = renderApp('/records/7')

    // When: [운영 배포]
    await user.click(await screen.findByRole('button', { name: '운영 배포' }))

    // Then: code에 맞는 안내가 보이고, 409 팝업은 뜨지 않는다. 화면은 그대로다
    expect(await screen.findByRole('alert')).toHaveTextContent(shown)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await expectCurrent('고객 검수', 3)
  })
})

describe('이력 상세: 없는 주소 (테스트 9)', () => {
  it('없는 이력 번호로 들어오면 "없는 이력입니다"를 보여 준다', async () => {
    // Given: 404 NOT_FOUND로 답하는 서버
    server.use(http.get('/api/records/999', () => apiError(404, 'NOT_FOUND', '이력을 찾을 수 없습니다: 999')))

    // When: /records/999를 연다
    renderApp('/records/999')

    // Then: 안내가 나온다
    expect(await screen.findByText('없는 이력입니다')).toBeInTheDocument()
  })
})
