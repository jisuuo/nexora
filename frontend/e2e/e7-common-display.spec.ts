import { expect, test } from '@playwright/test'
import { seedProject, seedRecord, unique } from './helpers'

test('E7 공통 표시: 이력 화면의 경로 줄, 범위, 미연동', async ({ page, request }) => {
  const project = await seedProject(request, unique('E7'))
  const record = await seedRecord(request, project.id, `${project.name}-이력`)

  await page.goto(`/records/${record.id}`)
  await expect(page.getByRole('heading', { level: 1, name: record.title })).toBeVisible()

  await test.step('위쪽 경로 줄은 Engineering OS / 프로젝트 / 이력 상세다', async () => {
    // 프로젝트 이름은 이력을 받은 뒤에 채워지므로 기다리며 확인한다
    await expect(page.getByRole('navigation', { name: '현재 위치' })).toHaveText(
      `Engineering OS / ${project.name} / 이력 상세`,
    )
  })

  await test.step('공통 표시 줄의 범위는 그 프로젝트 이름이다', async () => {
    await expect(page.getByRole('region', { name: '화면 정보' })).toContainText(`범위 ${project.name}`)
  })

  await test.step('연결되지 않은 것은 미연동으로 따로 보인다', async () => {
    const unlinked = page.getByRole('region', { name: '화면 정보' }).getByText('미연동')
    await expect(unlinked).toBeVisible()
    await expect(page.getByRole('region', { name: '화면 정보' })).toContainText('메일·메신저')
  })
})
