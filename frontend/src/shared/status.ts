/** 이력의 상태. 백엔드 `WorkStatus`와 같은 이름이다(docs/glossary.md). */
export type WorkStatus =
  | 'ANALYSIS'
  | 'DEVELOPMENT'
  | 'DEV_SERVER_DEPLOYED'
  | 'CUSTOMER_REVIEW'
  | 'PRODUCTION_DEPLOYED'
  | 'ON_HOLD'

const STATUS_LABELS: Record<WorkStatus, string> = {
  ANALYSIS: '분석',
  DEVELOPMENT: '개발',
  DEV_SERVER_DEPLOYED: '개발서버 반영',
  CUSTOMER_REVIEW: '고객 검수',
  PRODUCTION_DEPLOYED: '운영 배포',
  ON_HOLD: '보류',
}

/** 상태를 화면에 보여 줄 한글 이름. 모르는 상태(서버에 새로 생김)는 코드 그대로 보여 준다. */
export function statusLabel(status: WorkStatus): string {
  return STATUS_LABELS[status] ?? status
}

/** 알약 색의 종류. 색의 뜻은 index.css의 .pill-* 에 있다 */
export type StatusTone = 'neutral' | 'info' | 'warn' | 'ok' | 'danger'

const STATUS_TONES: Record<WorkStatus, StatusTone> = {
  ANALYSIS: 'neutral', // 시작
  DEVELOPMENT: 'info', // 진행 중
  DEV_SERVER_DEPLOYED: 'info', // 진행 중
  CUSTOMER_REVIEW: 'warn', // 우리 손을 떠나 고객 답을 기다리는 중
  PRODUCTION_DEPLOYED: 'ok', // 완료
  ON_HOLD: 'danger', // 멈춤. 눈에 띄어야 한다
}

/** 상태의 알약 색. 모르는 상태(서버에 새로 생김)는 기본 색이다. */
export function statusTone(status: WorkStatus): StatusTone {
  return STATUS_TONES[status] ?? 'neutral'
}
