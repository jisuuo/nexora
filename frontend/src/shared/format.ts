/** ISO 시각을 "12/4 15:02" 모양으로 (보는 사람의 시간대 기준) */
export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

/** 시각(밀리초)을 "13:45"로. 화면 맨 위 "갱신" 칸이 쓴다 (보는 사람의 시간대 기준) */
export function formatClock(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
