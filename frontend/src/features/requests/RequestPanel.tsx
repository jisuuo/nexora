import { useState, type SubmitEvent } from 'react'
import { errorMessage } from '../../shared/errorMessage'
import { useReceiveRequest, useRequests } from './api'
import RequestList from './RequestList'

/** 프로젝트 화면의 요청 패널: 왼쪽 요청 받은편지함(최신순), 오른쪽 요청 접수 폼 */
export default function RequestPanel({ projectId }: { projectId: number }) {
  const requests = useRequests(projectId)
  const receive = useReceiveRequest(projectId)
  const [sender, setSender] = useState('')
  const [rawContent, setRawContent] = useState('')
  // 폼을 열 때(처음 그릴 때) 멱등 키를 만든다. 접수가 실패해 다시 눌러도 같은 키를 쓰고,
  // 성공해서 폼을 비울 때만 새로 만든다. 같은 키는 서버가 같은 요청으로 본다(ADR-0012).
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    receive.mutate(
      { idempotencyKey, sender: sender.trim(), rawContent },
      {
        onSuccess: () => {
          setSender('')
          setRawContent('')
          setIdempotencyKey(crypto.randomUUID())
        },
      },
    )
  }

  return (
    <div className="split">
      <section aria-labelledby="inbox-heading" className="card">
        <h2 id="inbox-heading">요청 받은편지함</h2>
        {requests.isPending && <p className="muted">불러오는 중…</p>}
        {requests.error && <p role="alert" className="error">{errorMessage(requests.error)}</p>}
        {requests.data?.length === 0 && <p className="muted">접수된 요청이 없습니다.</p>}
        {requests.data && <RequestList requests={requests.data} />}
      </section>

      <section aria-labelledby="request-heading" className="card">
        <h2 id="request-heading">요청 접수</h2>
        <form className="stack" onSubmit={submit}>
          <label>
            보낸 사람
            <input value={sender} onChange={(e) => setSender(e.target.value)} maxLength={100} required />
          </label>
          <label>
            원문
            <textarea value={rawContent} onChange={(e) => setRawContent(e.target.value)} rows={3} required />
          </label>
          <button type="submit" className="primary" disabled={receive.isPending}>
            접수
          </button>
          {receive.error && <p role="alert" className="error">{errorMessage(receive.error)}</p>}
        </form>
      </section>
    </div>
  )
}
