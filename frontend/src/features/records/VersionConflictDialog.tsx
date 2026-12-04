import { formatDateTime } from '../../shared/format'
import StatusPill from '../../shared/StatusPill'
import type { ConflictDetail } from './api'

/** 409 VERSION_CONFLICT 팝업: 다른 곳에서 먼저 바뀌었다는 것과 지금 서버의 상태를 알린다 (ADR-0005) */
export default function VersionConflictDialog({ detail, onRefresh }: { detail: ConflictDetail; onRefresh: () => void }) {
  return (
    <div className="overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="conflict-title" className="dialog">
        <h2 id="conflict-title">다른 곳에서 먼저 변경되었습니다</h2>
        <p className="conflict-now">
          지금 상태 <StatusPill status={detail.currentStatus} /> <time>{formatDateTime(detail.changedAt)}</time> ·{' '}
          {detail.changedBy}
        </p>
        <button type="button" className="primary" autoFocus onClick={onRefresh}>
          새로고침
        </button>
      </div>
    </div>
  )
}
