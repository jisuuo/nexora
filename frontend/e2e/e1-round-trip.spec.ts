import { expect, test } from '@playwright/test'
import {
  changeStatus,
  expectStatus,
  inbox,
  receiveRequest,
  registerProject,
  sidebar,
  statusPanel,
  timelineRows,
  unique,
} from './helpers'

test('E1 한 바퀴: 프로젝트 등록부터 운영 배포까지', async ({ page }) => {
  test.setTimeout(120_000) // 단계가 많은 한 바퀴라 다른 테스트보다 넉넉히

  const projectName = unique('E1')
  const requestA = `${projectName}-요청A 로그인이 안 돼요`
  const requestB = `${projectName}-요청B 엑셀 다운로드가 느려요`
  const recordTitle = `${projectName}-로그인 오류 수정`
  const rejectMemo = '고객 확인 결과 에러 문구가 다르다고 합니다'

  await test.step('프로젝트를 등록한다', async () => {
    await page.goto('/')
    await registerProject(page, projectName)
    // 목록에 나오고(본문), 왼쪽 사이드바에도 나오고, 입력칸은 비워진다
    await expect(page.getByRole('main').getByRole('link', { name: projectName, exact: true })).toBeVisible()
    await expect(sidebar(page).getByRole('link', { name: projectName, exact: true })).toBeVisible()
    await expect(page.getByLabel('프로젝트 이름')).toHaveValue('')
  })

  await test.step('프로젝트 화면으로 들어간다', async () => {
    await page.getByRole('main').getByRole('link', { name: projectName, exact: true }).click()
    await expect(page).toHaveURL(/\/projects\/\d+$/)
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible()
  })

  await test.step('요청 2건을 접수한다', async () => {
    await receiveRequest(page, '김과장', requestA)
    await expect(inbox(page).getByText(requestA)).toBeVisible()
    // 성공하면 접수 폼이 비워진다
    await expect(page.getByLabel('원문')).toHaveValue('')

    await receiveRequest(page, '이대리', requestB)
    await expect(inbox(page).getByText(requestB)).toBeVisible()
    await expect(inbox(page).getByRole('listitem')).toHaveCount(2)
  })

  await test.step('이력을 작성한다 (두 요청을 연결)', async () => {
    await page.getByRole('button', { name: '+ 이력 작성', exact: true }).click()
    await page.getByLabel('작업 타입').selectOption({ index: 1 }) // 0번은 "선택하세요"
    await page.getByLabel('제목').fill(recordTitle)
    await page.getByLabel('왜').fill('고객이 로그인하지 못한다')
    await page.getByLabel('어떻게').fill('세션 만료 처리를 고친다')
    await page.getByLabel(requestA).check()
    await page.getByLabel(requestB).check()
    await page.getByRole('button', { name: '저장', exact: true }).click()

    // 저장되면 폼이 닫히고 이력 표에 REC 번호와 함께 나온다. 처음 상태는 분석이다
    await expect(page.getByLabel('제목')).toBeHidden()
    const row = page.getByRole('table', { name: '유지보수 이력' }).getByRole('row').filter({ hasText: recordTitle })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText(/REC-\d+/)
    await expect(row).toContainText('분석')
  })

  await test.step('이력 상세로 들어가 근거(연결된 요청)를 본다', async () => {
    await page.getByRole('table', { name: '유지보수 이력' }).getByRole('link', { name: recordTitle }).click()
    await expect(page).toHaveURL(/\/records\/\d+$/)
    await expect(page.getByRole('heading', { level: 1, name: recordTitle })).toBeVisible()
    const evidence = page.getByRole('region', { name: '근거 · 연결된 요청' })
    await expect(evidence.getByRole('listitem')).toHaveCount(2)
    await expect(evidence).toContainText(requestA)
    await expect(evidence).toContainText(requestB)
    await expectStatus(page, '분석')
    await expect(timelineRows(page)).toHaveCount(1) // 없음 → 분석
  })

  await test.step('분석 → 개발', async () => {
    await changeStatus(page, '개발')
    await expectStatus(page, '개발')
    await expect(timelineRows(page)).toHaveCount(2)
  })

  await test.step('개발 → 개발서버 반영', async () => {
    await changeStatus(page, '개발서버 반영')
    await expectStatus(page, '개발서버 반영')
    await expect(timelineRows(page)).toHaveCount(3)
  })

  await test.step('개발서버 반영 → 고객 검수', async () => {
    await changeStatus(page, '고객 검수')
    await expectStatus(page, '고객 검수')
    await expect(timelineRows(page)).toHaveCount(4)
  })

  await test.step('고객 검수 → 개발 (반려): 메모 없이 누르면 막힌다', async () => {
    await changeStatus(page, '개발')
    await expect(page.getByRole('alert')).toHaveText('메모를 입력하세요')
    // 서버에 가지 않았다: 상태도 타임라인도 그대로
    await expectStatus(page, '고객 검수')
    await expect(timelineRows(page)).toHaveCount(4)
  })

  await test.step('고객 검수 → 개발 (반려): 메모를 쓰고 누르면 된다', async () => {
    await changeStatus(page, '개발', rejectMemo)
    await expectStatus(page, '개발')
    await expect(timelineRows(page)).toHaveCount(5)
    await expect(timelineRows(page).nth(4)).toContainText(rejectMemo)
    await expect(page.getByRole('alert')).toBeHidden()
  })

  await test.step('개발 → 개발서버 반영 (다시)', async () => {
    await changeStatus(page, '개발서버 반영')
    await expectStatus(page, '개발서버 반영')
    await expect(timelineRows(page)).toHaveCount(6)
  })

  await test.step('개발서버 반영 → 고객 검수 (다시)', async () => {
    await changeStatus(page, '고객 검수')
    await expectStatus(page, '고객 검수')
    await expect(timelineRows(page)).toHaveCount(7)
  })

  await test.step('고객 검수 → 운영 배포', async () => {
    await changeStatus(page, '운영 배포')
    await expectStatus(page, '운영 배포')
    await expect(timelineRows(page)).toHaveCount(8)
  })

  await test.step('타임라인이 업무 순서 그대로 남았다', async () => {
    // 처음 만든 줄(없음 → 분석)부터 운영 배포까지 8줄. 반려는 메모와 함께 남는다
    const changes = [
      '없음 → 분석',
      '분석 → 개발',
      '개발 → 개발서버 반영',
      '개발서버 반영 → 고객 검수',
      '고객 검수 → 개발',
      '개발 → 개발서버 반영',
      '개발서버 반영 → 고객 검수',
      '고객 검수 → 운영 배포',
    ]
    await expect(timelineRows(page)).toHaveCount(changes.length)
    for (const [i, change] of changes.entries()) {
      await expect(timelineRows(page).nth(i).locator('strong')).toHaveText(change)
    }
    await expect(timelineRows(page).nth(4)).toContainText(`"${rejectMemo}"`)
  })

  await test.step('운영 배포가 끝 상태다: 안내가 나오고 버튼이 없다', async () => {
    await expect(statusPanel(page)).toContainText('더 이상 바꿀 수 있는 상태가 없습니다')
    await expect(statusPanel(page)).toContainText('운영 배포 완료 — 이후 문제는 새 요청과 새 이력으로 남깁니다')
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
  })

  await test.step('프로젝트 화면의 이력 표에서도 상태가 운영 배포다', async () => {
    await sidebar(page).getByRole('link', { name: '요청·이력' }).click()
    await expect(page).toHaveURL(/\/projects\/\d+$/)
    const row = page.getByRole('table', { name: '유지보수 이력' }).getByRole('row').filter({ hasText: recordTitle })
    await expect(row.getByText('운영 배포', { exact: true })).toBeVisible()
  })
})
