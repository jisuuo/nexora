import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import AppShell from '../../layout/AppShell'
import { errorMessage } from '../../shared/errorMessage'
import { formatDateTime } from '../../shared/format'
import { useProjects, useRegisterProject } from './api'

/** ① 프로젝트 등록: 왼쪽 프로젝트 목록 표, 오른쪽 등록 카드 */
export default function ProjectListPage() {
  const projects = useProjects()
  const register = useRegisterProject()
  const [name, setName] = useState('')

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    register.mutate(name.trim(), { onSuccess: () => setName('') })
  }

  return (
    <AppShell screen="프로젝트 등록" updatedAt={projects.dataUpdatedAt}>
      <h1>프로젝트 등록</h1>

      <div className="split">
        <div>
          {projects.isPending && <p className="muted">불러오는 중…</p>}
          {projects.error && <p role="alert" className="error">{errorMessage(projects.error)}</p>}
          {projects.data?.length === 0 && <p className="muted">아직 프로젝트가 없습니다. 이름을 입력해 등록하세요.</p>}
          {projects.data && projects.data.length > 0 && (
            <div className="table-wrap">
              <table aria-label="프로젝트 목록">
                <thead>
                  <tr>
                    <th scope="col">프로젝트</th>
                    <th scope="col">등록 시각</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.data.map((p) => (
                    <tr key={p.id} className="row-link">
                      <td>
                        <Link to={`/projects/${p.id}`}>{p.name}</Link>
                      </td>
                      <td className="mono">{formatDateTime(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <form className="card stack" onSubmit={submit}>
          <label>
            프로젝트 이름
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </label>
          <button type="submit" className="primary" disabled={register.isPending}>
            등록
          </button>
          {register.error && <p role="alert" className="error">{errorMessage(register.error)}</p>}
        </form>
      </div>
    </AppShell>
  )
}
