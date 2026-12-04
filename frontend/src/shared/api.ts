/** WAS와 Nginx 관문이 돌려주는 오류 응답의 공통 모양 (ADR-0015 결정 2) */
export interface ApiErrorBody {
  code: string
  message: string
  detail: unknown
}

/** 오류 응답을 그대로 담아 던진다. 화면은 status가 아니라 code로 오류를 나눈다. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly detail: unknown

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.detail = body.detail
  }
}

function isApiErrorBody(body: unknown): body is ApiErrorBody {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as ApiErrorBody).code === 'string' &&
    typeof (body as ApiErrorBody).message === 'string'
  )
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body: unknown = await res.json()
    if (isApiErrorBody(body)) return new ApiError(res.status, body)
  } catch {
    // JSON이 아니면 아래 대체 오류로 넘어간다
  }
  // ApiError 모양이 아닌 응답(예: Spring 기본 404 본문)도 같은 방식으로 다룰 수 있게 code를 만든다
  return new ApiError(res.status, { code: `HTTP_${res.status}`, message: res.statusText || '알 수 없는 오류', detail: null })
}

/** `/api` 호출 도우미. 성공이면 JSON을 돌려주고, 아니면 ApiError를 던진다. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  if (!res.ok) throw await toApiError(res)
  return (await res.json()) as T
}

/** JSON 본문을 POST로 보내는 도우미. 성공이면 응답 JSON, 아니면 ApiError를 던진다. */
export function postJson<T>(path: string, body: unknown): Promise<T> {
  return api<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
