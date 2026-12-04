import { expect, test } from '@playwright/test'
import { seedProject, seedRecord, statusPanel, unique } from './helpers'

test('E9 모바일(390px): 이력 화면이 가로로 넘치지 않고 상태 버튼이 보인다', async ({ page, request }) => {
  const project = await seedProject(request, unique('E9'))
  const record = await seedRecord(request, project.id, `${project.name}-이력`)

  await test.step('폭 390px 화면으로 이력 상세를 연다', async () => {
    await page.setViewportSize({ width: 390, height: 900 })
    await page.goto(`/records/${record.id}`)
    await expect(page.getByRole('heading', { level: 1, name: record.title })).toBeVisible()
  })

  await test.step('가로로 넘치지 않는다 (옆으로 밀리는 스크롤이 없다)', async () => {
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(390)
  })

  await test.step('상태 버튼이 보이고 화면 오른쪽 끝을 넘지 않는다', async () => {
    // 분석 상태의 다음 행동: 개발, 운영 배포, 보류
    for (const name of ['개발', '운영 배포', '보류']) {
      const button = statusPanel(page).getByRole('button', { name, exact: true })
      await expect(button).toBeVisible()
      const box = await button.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    }
  })
})
