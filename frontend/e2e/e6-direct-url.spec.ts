import { expect, test } from '@playwright/test'
import { inbox, seedProject, seedRecord, unique } from './helpers'

test('E6 주소로 바로 들어오기: 새로 열어도 화면이 나오고, 없는 이력은 안내한다', async ({ page, request }) => {
  const project = await seedProject(request, unique('E6'))
  const record = await seedRecord(request, project.id, `${project.name}-이력`)

  await test.step('프로젝트 주소를 새로 열면 프로젝트 화면이 나온다', async () => {
    // 화면 주소를 Nginx는 모른다. 화면 파일(index.html)을 주는지(SPA fallback)를 응답 상태로도 본다
    const response = await page.goto(`/projects/${project.id}`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: project.name })).toBeVisible()
    await expect(inbox(page)).toBeVisible()
  })

  await test.step('이력 주소를 새로 열면 이력 상세가 나온다', async () => {
    const response = await page.goto(`/records/${record.id}`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: record.title })).toBeVisible()
  })

  await test.step('없는 이력 번호는 "없는 이력입니다"를 보여 준다', async () => {
    const response = await page.goto('/records/999999999')
    expect(response?.status()).toBe(200) // 화면 파일은 나가고, 없는 것은 화면이 알린다
    await expect(page.getByRole('alert')).toHaveText('없는 이력입니다')
  })
})
