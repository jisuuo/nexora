import { useState } from 'react'
import { errorMessage } from '../../shared/errorMessage'
import { statusLabel } from '../../shared/status'
import StatusPill from '../../shared/StatusPill'
import { conflictOf, useChangeStatus, type AllowedNextStatus, type RecordResponse } from './api'
import VersionConflictDialog from './VersionConflictDialog'

interface Props {
  record: RecordResponse
  /** 서버가 준 "지금 갈 수 있는 상태". 이 목록에 있는 버튼만 보인다(ADR-0016 결정 2) */
  allowedNextStatuses: AllowedNextStatus[]
  /** 409 팝업의 [새로고침]: 이력을 다시 조회한다 */
  onReload: () => Promise<unknown>
}

/** 상태 바꾸기("선택 항목" 모양의 패널): 현재 상태, 메모, 다음 행동(갈 수 있는 상태 버튼). 409면 팝업을 띄운다. */
export default function StatusChangeForm({ record, allowedNextStatuses, onReload }: Props) {
  const change = useChangeStatus(record.id)
  const [memo, setMemo] = useState('')
  const [memoMissing, setMemoMissing] = useState(false)
  const conflict = conflictOf(change.error)

  const memoRequiredLabels = allowedNextStatuses.filter((a) => a.memoRequired).map((a) => statusLabel(a.status))

  function choose(next: AllowedNextStatus) {
    const trimmed = memo.trim()
    change.reset() // 이전 오류 안내를 지운다
    // 버튼 숨김과 같은 편의 검사다. 규칙은 WAS가 지킨다(ADR-0006): 이 검사를 우회해도 서버가 400으로 막는다
    if (next.memoRequired && trimmed === '') {
      setMemoMissing(true)
      return
    }
    setMemoMissing(false)
    change.mutate(
      // version은 이 화면이 조회 때 받아 둔 값이다. 그사이 누가 바꿨다면 서버가 409로 알려 준다(ADR-0005)
      { toStatus: next.status, version: record.version, memo: trimmed === '' ? null : trimmed },
      { onSuccess: () => setMemo('') },
    )
  }

  async function reload() {
    await onReload()
    change.reset() // 새로 조회한 뒤 팝업을 닫는다
  }

  return (
    <section aria-labelledby="status-heading" className="card select-panel">
      <h2 id="status-heading">상태 바꾸기</h2>
      <p className="current-status">
        현재 상태 <StatusPill status={record.currentStatus} />
      </p>

      {allowedNextStatuses.length === 0 ? (
        <div className="end-note">
          <p>더 이상 바꿀 수 있는 상태가 없습니다</p>
          {/* 운영 배포가 끝 상태다(ADR-0004). 이후 문제는 새 요청과 새 이력으로 남긴다 */}
          {record.currentStatus === 'PRODUCTION_DEPLOYED' && (
            <p className="muted">운영 배포 완료 — 이후 문제는 새 요청과 새 이력으로 남깁니다</p>
          )}
        </div>
      ) : (
        <div className="stack">
          <label>
            {memoRequiredLabels.length > 0
              ? `메모 (${memoRequiredLabels.join(', ')}(으)로 바꿀 때는 필수)`
              : '메모 (선택)'}
            <textarea
              value={memo}
              onChange={(e) => {
                setMemo(e.target.value)
                setMemoMissing(false)
              }}
              rows={2}
            />
          </label>
          <p className="field-label">다음 행동</p>
          <div className="row">
            {allowedNextStatuses.map((next) => (
              <button
                key={next.status}
                type="button"
                // 앞으로 나아가는 운영 배포만 주 버튼, 나머지(반려·보류 등)는 보조 버튼이다
                className={next.status === 'PRODUCTION_DEPLOYED' ? 'primary' : undefined}
                disabled={change.isPending}
                onClick={() => choose(next)}
              >
                {statusLabel(next.status)}
              </button>
            ))}
          </div>
        </div>
      )}

      {memoMissing && <p role="alert" className="error">메모를 입력하세요</p>}
      {change.error && !conflict && <p role="alert" className="error">{errorMessage(change.error)}</p>}
      {conflict && <VersionConflictDialog detail={conflict} onRefresh={reload} />}
    </section>
  )
}
