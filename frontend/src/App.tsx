import { useEffect, useState } from 'react'
import { api, ApiError } from './shared/api'

interface WorkType {
  id: number
  name: string
}

type Status = { kind: 'loading' } | { kind: 'ok'; count: number } | { kind: 'error'; text: string }

/** 연결 확인 화면: 브라우저 → Nginx → WAS → DB가 이어졌는지 작업 타입 개수로 보여 준다. 업무 화면은 T6. */
export default function App() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' })

  useEffect(() => {
    api<WorkType[]>('/api/work-types')
      .then((types) => setStatus({ kind: 'ok', count: types.length }))
      .catch((e: unknown) =>
        setStatus({
          kind: 'error',
          text: e instanceof ApiError ? `${e.code}: ${e.message}` : String(e),
        }),
      )
  }, [])

  return (
    <main>
      <h1>nexora</h1>
      {status.kind === 'loading' && <p>연결 확인 중…</p>}
      {status.kind === 'ok' && <p>WAS 연결됨 · 작업 타입 {status.count}개</p>}
      {status.kind === 'error' && <p>연결 실패 · {status.text}</p>}
    </main>
  )
}
