import { expect, test } from '@playwright/test'
import { registerProject, unique } from './helpers'

test('E4 프로젝트 이름 중복: 같은 이름은 "이미 있는 이름입니다"로 막힌다', async ({ page }) => {
  const name = unique('E4')
  const projectList = page.getByRole('table', { name: '프로젝트 목록' })

  await test.step('프로젝트를 등록한다', async () => {
    await page.goto('/')
    await registerProject(page, name)
    await expect(projectList.getByRole('link', { name, exact: true })).toHaveCount(1)
  })

  await test.step('같은 이름으로 다시 등록하면 안내가 나온다', async () => {
    await registerProject(page, name)
    await expect(page.getByRole('alert')).toHaveText('이미 있는 이름입니다')
  })

  await test.step('목록에는 그 프로젝트가 한 개뿐이다', async () => {
    await expect(projectList.getByRole('link', { name, exact: true })).toHaveCount(1)
    // 서버에도 한 개뿐인지 새로 열어 확인한다
    await page.reload()
    await expect(projectList.getByRole('link', { name, exact: true })).toHaveCount(1)
  })
})
