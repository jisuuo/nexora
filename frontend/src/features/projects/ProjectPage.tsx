import { useParams } from 'react-router'
import AppShell from '../../layout/AppShell'
import { errorMessage, isNotFound } from '../../shared/errorMessage'
import RecordPanel from '../records/RecordPanel'
import RequestPanel from '../requests/RequestPanel'
import { useProject } from './api'

/** ② 프로젝트 화면(요청·이력): 위쪽에 요청 받은편지함과 요청 접수, 아래에 유지보수 이력 */
export default function ProjectPage() {
  const projectId = Number(useParams().id)
  const project = useProject(projectId)

  return (
    <AppShell
      screen="요청·이력"
      project={{ id: projectId, name: project.data?.name }}
      updatedAt={project.dataUpdatedAt}
    >
      {project.isPending && <p className="muted">불러오는 중…</p>}
      {project.error &&
        (isNotFound(project.error) ? (
          <p role="alert" className="error">없는 프로젝트입니다</p>
        ) : (
          <p role="alert" className="error">{errorMessage(project.error)}</p>
        ))}

      {project.data && (
        <>
          <h1>{project.data.name}</h1>
          <RequestPanel projectId={projectId} />
          <RecordPanel projectId={projectId} />
        </>
      )}
    </AppShell>
  )
}
