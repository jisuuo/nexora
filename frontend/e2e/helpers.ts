import { expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test'
import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 저장소 루트(frontend/e2e/의 두 단계 위). docker compose는 compose.yaml이 있는 여기서 실행해야 한다 */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/**
 * 이 실행에서만 쓰는 이름. 앱 계정에는 DELETE가 없어 만든 데이터를 지울 수 없으므로,
 * 테스트마다 이름에 고유 값을 섞어 서로, 그리고 이전 실행과 부딪치지 않게 한다.
 */
export function unique(prefix: string): string {
  return `${prefix}-${Date.now()}`
}

// ---- 데이터 준비(API) ---------------------------------------------------------
// 테스트가 보려는 화면 밖의 준비는 API로 빠르게 만든다. 보려는 동작은 항상 화면으로 한다.

async function json<T>(res: APIResponse): Promise<T> {
  if (!res.ok()) throw new Error(`${res.url()} → ${res.status()} ${await res.text()}`)
  return (await res.json()) as T
}

export interface SeedProject {
  id: number
  name: string
}

export interface SeedRecord {
  id: number
  title: string
}

export async function seedProject(request: APIRequestContext, name: string): Promise<SeedProject> {
  return json(await request.post('/api/projects', { data: { name } }))
}

/** 분석 상태의 이력을 하나 만든다. 작업 타입은 목록의 첫 번째를 쓴다 */
export async function seedRecord(request: APIRequestContext, projectId: number, title: string): Promise<SeedRecord> {
  const workTypes = await json<{ id: number }[]>(await request.get('/api/work-types'))
  return json(
    await request.post(`/api/projects/${projectId}/records`, {
      data: { workTypeId: workTypes[0].id, title, reason: '테스트 준비 데이터', approach: '테스트 준비 데이터', requestIds: [] },
    }),
  )
}

// ---- 화면 위치 ----------------------------------------------------------------
// 접근성 이름(역할 + 이름)으로 찾는다. 기존 Vitest 테스트와 같은 이름이다.

/** 왼쪽 프로젝트 사이드바 */
export const sidebar = (page: Page) => page.getByRole('navigation', { name: '프로젝트', exact: true })

/** 이력 상세의 "상태 바꾸기" 패널 */
export const statusPanel = (page: Page) => page.getByRole('region', { name: '상태 바꾸기' })

/** 이력 상세의 "상태 타임라인" 줄들 */
export const timelineRows = (page: Page) => page.getByRole('region', { name: '상태 타임라인' }).getByRole('listitem')

/** 프로젝트 화면의 "요청 받은편지함" */
export const inbox = (page: Page) => page.getByRole('region', { name: '요청 받은편지함' })

// ---- 화면 동작 ----------------------------------------------------------------

/** 프로젝트 등록 화면(/)에서 이름을 넣고 [등록]을 누른다 */
export async function registerProject(page: Page, name: string) {
  await page.getByLabel('프로젝트 이름').fill(name)
  await page.getByRole('button', { name: '등록', exact: true }).click()
}

/** 프로젝트 화면에서 요청 접수 폼을 채우고 [접수]를 누른다 */
export async function receiveRequest(page: Page, sender: string, rawContent: string) {
  await page.getByLabel('보낸 사람').fill(sender)
  await page.getByLabel('원문').fill(rawContent)
  await page.getByRole('button', { name: '접수', exact: true }).click()
}

/** 이력 상세에서 (메모가 있으면 적고) 다음 행동 버튼을 누른다. 버튼 이름은 "개발"과 "개발서버 반영"이 겹치므로 정확히 맞춘다 */
export async function changeStatus(page: Page, to: string, memo?: string) {
  if (memo !== undefined) await statusPanel(page).getByLabel(/메모/).fill(memo)
  await statusPanel(page).getByRole('button', { name: to, exact: true }).click()
}

/** "현재 상태 ○○" 줄이 이 상태가 될 때까지 기다린다 */
export async function expectStatus(page: Page, label: string) {
  await expect(statusPanel(page).getByText(/^현재 상태/)).toHaveText(`현재 상태 ${label}`)
}

// ---- docker (E8) ---------------------------------------------------------------

/** 저장소 루트에서 docker 명령을 실행한다. 실패하면 docker의 오류 출력과 함께 던진다 */
export function docker(args: string) {
  execSync(`docker ${args}`, { cwd: REPO_ROOT, stdio: 'pipe', timeout: 60_000 })
}

/** /api/work-types가 200이 될 때까지 기다린다(Nginx를 거친다). 시간 안에 안 되면 던진다 */
export async function waitForApi(maxMs = 120_000) {
  const deadline = Date.now() + maxMs
  let last = '응답 없음'
  while (Date.now() < deadline) {
    try {
      const res = await fetch('http://localhost:8080/api/work-types', { signal: AbortSignal.timeout(5_000) })
      if (res.ok) return
      last = `상태 ${res.status}`
    } catch (e) {
      last = String(e)
    }
    await new Promise((r) => setTimeout(r, 2_000))
  }
  throw new Error(`app을 켠 뒤 ${maxMs / 1000}초 안에 /api가 200이 되지 않음 (마지막: ${last})`)
}

/** 멈춘 app을 켜고 /api가 다시 될 때까지 기다린다 */
export async function startApp() {
  docker('compose start app')
  await waitForApi()
}
