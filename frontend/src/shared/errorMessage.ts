import { ApiError } from './api'

/** 오류를 `code`로 나눠 사용자에게 보여 줄 문구로 바꾼다 (ADR-0015 결정 2). 나머지는 서버가 준 message를 그대로 쓴다. */
export function errorMessage(error: unknown): string {
  // fetch 자체가 실패(네트워크 끊김, Nginx까지 꺼짐)하면 TypeError가 온다
  if (error instanceof TypeError) return '서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요'
  if (!(error instanceof ApiError)) return '알 수 없는 오류가 발생했습니다'

  switch (error.code) {
    case 'DUPLICATE_NAME':
      return '이미 있는 이름입니다'
    case 'WAS_UNAVAILABLE':
      return '서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요'
    case 'WAS_TIMEOUT':
      // 요청이 WAS에 닿아 처리된 뒤 응답만 늦었을 수 있다(ADR-0010)
      return '서버 응답이 늦습니다. 처리됐을 수 있으니 새로고침해서 확인하세요'
    default:
      // INVALID_TRANSITION(422), BAD_REQUEST, VALIDATION_FAILED, TOO_MANY_REQUESTS 등
      return error.message
  }
}

/** 조회한 대상이 없어서(404 NOT_FOUND) 난 오류인가 */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
}
