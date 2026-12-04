import { expect, test } from '@playwright/test'
import { inbox, seedProject, unique } from './helpers'

test('E3 접수 두 번 클릭: 같은 요청은 받은편지함에 한 건만 쌓인다', async ({ page, request }) => {
  const project = await seedProject(request, unique('E3'))
  const content = `${project.name}-요청 로그인이 안 돼요`

  // 접수 요청(POST)이 실제로 몇 번 나갔는지 센다. 아래 두 번 클릭이 정말 두 번 보냈는지 지켜보기 위한 기록이다(통과 조건은 아니다)
  let posts = 0
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith(`/api/projects/${project.id}/requests`)) posts++
  })

  await test.step('프로젝트 화면을 연다', async () => {
    await page.goto(`/projects/${project.id}`)
    await expect(page.getByRole('heading', { level: 1, name: project.name })).toBeVisible()
  })

  await test.step('요청을 적고 [접수]를 두 번 연달아 누른다', async () => {
    await page.getByLabel('보낸 사람').fill('김과장')
    await page.getByLabel('원문').fill(content)
    // 사람이 눌러서는 버튼이 잠기는 틈이 있어 재현하기 어렵다. 같은 순간에 두 번 눌러 가장 나쁜 경우를 만든다.
    // 두 번 다 같은 멱등 키로 나가므로 서버가 같은 요청으로 본다(ADR-0012).
    await page.getByRole('button', { name: '접수', exact: true }).evaluate((button: HTMLButtonElement) => {
      button.click()
      button.click()
    })
  })

  await test.step('받은편지함에 그 요청이 한 건이다', async () => {
    await expect(inbox(page).getByText(content)).toBeVisible()
    // 화면의 낡은 캐시가 아니라 서버에 쌓인 것을 보려고 새로 연다
    await page.reload()
    await expect(inbox(page).getByText(content)).toBeVisible()
    await expect(inbox(page).getByRole('listitem')).toHaveCount(1)
  })

  test.info().annotations.push({ type: '접수 요청 횟수', description: String(posts) })
})
