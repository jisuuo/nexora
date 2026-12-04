import { useState } from 'react'
import { Link } from 'react-router'
import { errorMessage } from '../../shared/errorMessage'
import StatusPill from '../../shared/StatusPill'
import { useRecords } from './api'
import RecordForm from './RecordForm'

/** 프로젝트 화면의 유지보수 이력: [+ 이력 작성] 폼과 이력 표(최근 변경 순) */
export default function RecordPanel({ projectId }: { projectId: number }) {
  const records = useRecords(projectId)
  const [formOpen, setFormOpen] = useState(false)

  return (
    <section aria-labelledby="record-heading">
      <div className="section-head">
        <h2 id="record-heading">유지보수 이력</h2>
        {!formOpen && (
          <button type="button" className="primary" onClick={() => setFormOpen(true)}>
            + 이력 작성
          </button>
        )}
      </div>

      {formOpen && <RecordForm projectId={projectId} onClose={() => setFormOpen(false)} />}

      {records.isPending && <p className="muted">불러오는 중…</p>}
      {records.error && <p role="alert" className="error">{errorMessage(records.error)}</p>}
      {records.data?.length === 0 && <p className="muted">작성된 이력이 없습니다.</p>}
      {records.data && records.data.length > 0 && (
        <div className="table-wrap">
          <table aria-label="유지보수 이력">
            <thead>
              <tr>
                <th scope="col">항목</th>
                <th scope="col">내용</th>
                <th scope="col">상태</th>
              </tr>
            </thead>
            <tbody>
              {records.data.map((r) => (
                <tr key={r.id} className="row-link">
                  <td className="mono">REC-{r.id}</td>
                  <td>
                    <Link to={`/records/${r.id}`}>{r.title}</Link>
                    <span className="cell-sub">{r.workTypeName}</span>
                  </td>
                  <td>
                    <StatusPill status={r.currentStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
