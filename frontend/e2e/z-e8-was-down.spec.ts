import { expect, test } from '@playwright/test'
import { docker, seedProject, startApp, unique } from './helpers'

// 파일 이름이 z로 시작하는 이유: 이 테스트는 app을 멈추므로 맨 마지막에 돌아야 한다(파일은 이름순으로 실행된다).
// 중간에 실패하거나 끊겨도 app은 반드시 다시 켠다: 다음 실행과 다른 사람의 화면이 죽은 채로 남지 않게.
test.afterAll(async () => {
  test.setTimeout(180_000) // 이 훅의 제한 시간. app이 다시 뜨는 데 수십 초 걸린다
  await startApp() // 이미 켜져 있으면 곧바로 끝난다
})

test('E8 WAS가 멈췄을 때: 화면 틀은 나오고 연결 불가를 알리며, 켜면 정상으로 돌아온다', async ({ page, request }) => {
  test.setTimeout(180_000) // 멈추기, 기다리기, 다시 켜기(스프링 부팅 수십 초)까지 한 테스트에서 한다

  const project = await seedProject(request, unique('E8')) // 멈추기 전에 만들어 둔다

  await test.step('WAS(app)를 멈춘다', async () => {
    docker('compose stop app')
    // Nginx는 app의 옛 주소를 2초 동안 기억한다. 그 기억이 지워진 뒤(즉시 502)의 모습을 본다 (scripts/test-web.sh 9번과 같다)
    await page.waitForTimeout(3_000)
  })

  await test.step('화면 틀은 나오고 "서버에 연결할 수 없습니다"가 보인다', async () => {
    await page.goto('/')
    // 화면 파일은 Nginx가 주므로 app이 없어도 나온다
    await expect(page.getByRole('navigation', { name: '현재 위치' })).toContainText('Engineering OS')
    await expect(page.getByRole('heading', { level: 1, name: '프로젝트 등록' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('서버에 연결할 수 없습니다')
  })

  await test.step('WAS(app)를 다시 켜고 /api가 될 때까지 기다린다', async () => {
    await startApp()
  })

  await test.step('새로고침하면 정상으로 돌아온다', async () => {
    await page.reload()
    await expect(page.getByRole('main').getByRole('alert')).toBeHidden()
    await expect(page.getByRole('table', { name: '프로젝트 목록' }).getByRole('link', { name: project.name, exact: true })).toBeVisible()
  })
})
