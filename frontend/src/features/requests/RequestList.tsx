import { formatDateTime } from '../../shared/format'
import type { MaintenanceRequest } from './api'

/** 요청 카드 목록. 프로젝트 화면의 받은편지함과 이력 상세의 근거 요청이 같은 모양을 쓴다 */
export default function RequestList({ requests }: { requests: MaintenanceRequest[] }) {
  return (
    <ul className="req-list">
      {requests.map((r) => {
        // 원문 첫 줄은 제목처럼 굵게, 나머지는 그 아래에 그대로
        const [first, ...rest] = r.rawContent.trimStart().split('\n')
        return (
          <li key={r.id}>
            <span className="req-sender">{r.sender}</span>
            <strong>{first}</strong>
            {rest.length > 0 && <p className="raw">{rest.join('\n')}</p>}
            <time>{formatDateTime(r.receivedAt)}</time>
          </li>
        )
      })}
    </ul>
  )
}
