import { useState, type SubmitEvent } from 'react'
import { errorMessage } from '../../shared/errorMessage'
import { formatDateTime } from '../../shared/format'
import { useRequests } from '../requests/api'
import { useAddWorkType, useCreateRecord, useWorkTypes } from './api'

/** 이력 작성 폼: 작업 타입(+ 새 타입 추가), 제목·왜·어떻게, 이 프로젝트의 요청 체크박스 */
export default function RecordForm({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const workTypes = useWorkTypes()
  const requests = useRequests(projectId) // 요청 패널과 같은 이름(key)이라 캐시를 같이 쓴다
  const create = useCreateRecord(projectId)
  const addWorkType = useAddWorkType()

  const [workTypeId, setWorkTypeId] = useState('')
  const [title, setTitle] = useState('')
  const [reason, setReason] = useState('')
  const [approach, setApproach] = useState('')
  const [requestIds, setRequestIds] = useState<number[]>([])
  const [newTypeName, setNewTypeName] = useState<string | null>(null) // null이면 "새 타입 추가" 입력칸을 접어 둔 상태

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    create.mutate(
      { workTypeId: Number(workTypeId), title: title.trim(), reason, approach, requestIds },
      { onSuccess: onClose },
    )
  }

  function toggleRequest(id: number) {
    setRequestIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  function addType() {
    addWorkType.mutate((newTypeName ?? '').trim(), {
      onSuccess: (created) => {
        setWorkTypeId(String(created.id)) // 방금 만든 타입을 고른다
        setNewTypeName(null)
      },
    })
  }

  return (
    <form className="stack card" onSubmit={submit}>
      <label>
        작업 타입
        <select value={workTypeId} onChange={(e) => setWorkTypeId(e.target.value)} required>
          <option value="">선택하세요</option>
          {workTypes.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>

      {newTypeName === null ? (
        <button type="button" className="link" onClick={() => setNewTypeName('')}>
          새 타입 추가
        </button>
      ) : (
        <div className="row">
          <label>
            새 타입 이름
            <input value={newTypeName} onChange={(e) => setNewTypeName(e.target.value)} maxLength={50} />
          </label>
          <button type="button" onClick={addType} disabled={addWorkType.isPending}>
            추가
          </button>
        </div>
      )}
      {addWorkType.error && <p role="alert" className="error">{errorMessage(addWorkType.error)}</p>}

      <label>
        제목
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
      </label>
      <label>
        왜
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
      </label>
      <label>
        어떻게
        <textarea value={approach} onChange={(e) => setApproach(e.target.value)} rows={2} />
      </label>

      <fieldset>
        <legend>연결할 요청</legend>
        {requests.data?.length === 0 && <p className="muted">이 프로젝트에 접수된 요청이 없습니다.</p>}
        {requests.data?.map((r) => (
          <label key={r.id} className="check">
            <input type="checkbox" checked={requestIds.includes(r.id)} onChange={() => toggleRequest(r.id)} />
            {`${r.sender} ${formatDateTime(r.receivedAt)} ${r.rawContent}`}
          </label>
        ))}
      </fieldset>

      {create.error && <p role="alert" className="error">{errorMessage(create.error)}</p>}
      <div className="row">
        <button type="submit" className="primary" disabled={create.isPending}>
          저장
        </button>
        <button type="button" onClick={onClose} disabled={create.isPending}>
          취소
        </button>
      </div>
    </form>
  )
}
