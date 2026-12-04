import { Link, Route, Routes } from 'react-router'
import ProjectListPage from './features/projects/ProjectListPage'
import ProjectPage from './features/projects/ProjectPage'
import RecordDetailPage from './features/records/RecordDetailPage'
import AppShell from './layout/AppShell'

/** 화면 3장의 주소 (Nginx가 모르는 주소도 index.html을 주므로, 없는 주소는 여기서 안내한다) */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<ProjectListPage />} />
      <Route path="/projects/:id" element={<ProjectPage />} />
      <Route path="/records/:id" element={<RecordDetailPage />} />
      <Route
        path="*"
        element={
          <AppShell screen="없는 화면" updatedAt={0}>
            <p>없는 화면입니다</p>
            <Link to="/">프로젝트 목록</Link>
          </AppShell>
        }
      />
    </Routes>
  )
}
