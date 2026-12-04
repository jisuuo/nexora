import { expect, test } from '@playwright/test'
import { seedProject, unique } from './helpers'

test('E5 새 작업 타입: 화면에서 추가하고 그 타입으로 이력을 쓴다', async ({ page, request }) => {
  const project = await seedProject(request, unique('E5'))
  const typeName = unique('E5-타입') // 작업 타입도 앱 계정이 지울 수 없고 이름이 겹치면 안 된다
  const recordTitle = `${project.name}-새 타입 이력`
  const workTypeSelect = page.getByLabel('작업 타입')

  await test.step('이력 작성 폼을 연다', async () => {
    await page.goto(`/projects/${project.id}`)
    await page.getByRole('button', { name: '+ 이력 작성', exact: true }).click()
    await expect(workTypeSelect).toBeVisible()
  })

  await test.step('새 타입을 추가한다', async () => {
    await page.getByRole('button', { name: '새 타입 추가', exact: true }).click()
    await page.getByLabel('새 타입 이름').fill(typeName)
    await page.getByRole('button', { name: '추가', exact: true }).click()
  })

  await test.step('선택지에 나타나고, 방금 만든 타입이 골라져 있다', async () => {
    await expect(workTypeSelect.locator('option', { hasText: typeName })).toHaveCount(1)
    await expect(workTypeSelect.locator('option:checked')).toHaveText(typeName)
  })

  await test.step('그 타입으로 이력을 저장한다', async () => {
    await page.getByLabel('제목').fill(recordTitle)
    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByLabel('제목')).toBeHidden()
  })

  await test.step('이력 표에 그 타입 이름이 나온다', async () => {
    const row = page.getByRole('table', { name: '유지보수 이력' }).getByRole('row').filter({ hasText: recordTitle })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText(typeName)
  })
})
