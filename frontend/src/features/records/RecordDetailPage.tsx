import { useParams } from 'react-router'
import AppShell from '../../layout/AppShell'
import { errorMessage, isNotFound } from '../../shared/errorMessage'
import { formatDateTime } from '../../shared/format'
import { statusLabel } from '../../shared/status'
import StatusPill from '../../shared/StatusPill'
import { useProject } from '../projects/api'
import RequestList from '../requests/RequestList'
import { useRecordDetail, type RecordDetail } from './api'
import StatusChangeForm from './StatusChangeForm'

/** ③ 이력 상세: 머리, 왜·어떻게, 상태 타임라인과 상태 바꾸기, 근거(연결된 요청) */
export default function RecordDetailPage() {
  const recordId = Number(useParams().id)
  const detail = useRecordDetail(recordId)
  // 범위에 보일 프로젝트 이름. 이력을 받은 뒤에야 어느 프로젝트인지 안다
  const projectId = detail.data?.record.projectId
  const project = useProject(projectId)

  return (
    <AppShell
      screen="이력 상세"
      project={{ id: projectId, name: project.data?.name }}
      updatedAt={detail.dataUpdatedAt}
    >
      {detail.isPending && <p className="muted">불러오는 중…</p>}
      {!detail.data &&
        detail.error &&
        (isNotFound(detail.error) ? (
          <p role="alert" className="error">없는 이력입니다</p>
        ) : (
          <p role="alert" className="error">{errorMessage(detail.error)}</p>
        ))}
      {detail.data && <RecordBody data={detail.data} onReload={detail.refetch} />}
    </AppShell>
  )
}

function RecordBody({ data, onReload }: { data: RecordDetail; onReload: () => Promise<unknown> }) {
  const { record, requests, statusChanges, allowedNextStatuses } = data

  return (
    <>
      <h1>{record.title}</h1>
      <div className="rec-meta" role="group" aria-label="이력 요약">
        <span className="mono">REC-{record.id}</span> <span className="pill pill-neutral">{record.workTypeName}</span>{' '}
        <StatusPill status={record.currentStatus} /> <span className="mono">v{record.version}</span>
      </div>

      <dl className="facts">
        <div>
          <dt>왜</dt>
          <dd className="raw">{record.reason || '-'}</dd>
        </div>
        <div>
          <dt>어떻게</dt>
          <dd className="raw">{record.approach || '-'}</dd>
        </div>
      </dl>

      <div className="detail-grid">
        <section aria-labelledby="history-heading">
          <h2 id="history-heading">상태 타임라인</h2>
          <ol className="timeline">
            {statusChanges.map((c) => (
              <li key={c.id} className={c.toStatus === 'PRODUCTION_DEPLOYED' ? 'done' : undefined}>
                <time>{formatDateTime(c.changedAt)}</time>
                <div>
                  <strong>{`${c.fromStatus ? statusLabel(c.fromStatus) : '없음'} → ${statusLabel(c.toStatus)}`}</strong>{' '}
                  <span className="muted">{c.changedBy}</span>
                  {c.memo && <blockquote>{`"${c.memo}"`}</blockquote>}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <StatusChangeForm record={record} allowedNextStatuses={allowedNextStatuses} onReload={onReload} />
      </div>

      <section aria-labelledby="linked-heading" className="evidence">
        <h2 id="linked-heading">근거 · 연결된 요청</h2>
        {requests.length === 0 && <p className="muted">연결된 요청이 없습니다.</p>}
        <RequestList requests={requests} />
      </section>
    </>
  )
}
