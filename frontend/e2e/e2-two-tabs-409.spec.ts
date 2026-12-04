import { expect, test } from '@playwright/test'
import { changeStatus, expectStatus, seedProject, seedRecord, statusPanel, timelineRows, unique } from './helpers'

test('E2 두 탭 409: 다른 탭이 먼저 바꾼 이력은 낡은 화면에서 바꿀 수 없다', async ({ browser, request }) => {
  const project = await seedProject(request, unique('E2'))
  const record = await seedRecord(request, project.id, `${project.name}-이력`)
  const recordUrl = `/records/${record.id}`

  // 같은 사람이 탭 두 개로 같은 이력을 여는 상황. 서로의 변경을 모르도록 별도 컨텍스트로 만든다
  const pageA = await (await browser.newContext()).newPage()
  const pageB = await (await browser.newContext()).newPage()

  await test.step('A와 B가 같은 이력을 연다 (둘 다 분석, 타임라인 1줄)', async () => {
    for (const page of [pageA, pageB]) {
      await page.goto(recordUrl)
      await expect(page.getByRole('heading', { level: 1, name: record.title })).toBeVisible()
      await expectStatus(page, '분석')
      await expect(timelineRows(page)).toHaveCount(1)
    }
  })

  await test.step('A가 운영 배포로 바꾼다', async () => {
    await changeStatus(pageA, '운영 배포')
    await expectStatus(pageA, '운영 배포')
    await expect(timelineRows(pageA)).toHaveCount(2)
  })

  await test.step('B(새로고침 안 한 낡은 화면)가 보류로 바꾸려 하면 409 팝업이 뜬다', async () => {
    // B는 아직 분석으로 보고 있어서 [보류]가 있다
    await expectStatus(pageB, '분석')
    await changeStatus(pageB, '보류', '고객 답변 대기')

    const dialog = pageB.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('다른 곳에서 먼저 변경되었습니다')
    await expect(dialog).toContainText('운영 배포') // 지금 서버의 상태
    await expect(dialog).toContainText('jisu') // 바꾼 주체
  })

  await test.step('B가 [새로고침]을 누르면 운영 배포로 다시 그려진다', async () => {
    await pageB.getByRole('dialog').getByRole('button', { name: '새로고침', exact: true }).click()
    await expect(pageB.getByRole('dialog')).toBeHidden()
    await expectStatus(pageB, '운영 배포')
    // 끝 상태라 바꿀 버튼이 없다
    await expect(statusPanel(pageB)).toContainText('더 이상 바꿀 수 있는 상태가 없습니다')
    await expect(pageB.getByRole('main').getByRole('button')).toHaveCount(0)
    // B의 [보류]는 저장되지 않았다: 타임라인은 A가 바꾼 1줄만 늘었다
    await expect(timelineRows(pageB)).toHaveCount(2)
  })
})
