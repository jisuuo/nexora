import type { ReactNode } from 'react'
import { Link, NavLink, useMatch } from 'react-router'
import { useProjects } from '../features/projects/api'
import { formatClock } from '../shared/format'

interface Props {
  /** 지금 화면의 이름. 위쪽 경로 줄 맨 끝에 보인다 */
  screen: string
  /**
   * 프로젝트 안의 화면이면 그 프로젝트. 이름은 조회가 끝나기 전엔 없다(없으면 "—").
   * 생략하면 프로젝트에 속하지 않은 화면(/)이라 범위가 "전체 프로젝트"다.
   */
  project?: { id?: number; name?: string }
  /** 이 화면 주 조회가 마지막으로 성공한 시각(TanStack Query의 dataUpdatedAt). 아직 없으면 0 */
  updatedAt: number
  children: ReactNode
}

/**
 * 모든 화면의 공통 틀: 위쪽 경로 줄, 왼쪽 프로젝트 사이드바, 공통 표시 줄(범위·출처·갱신·미연동).
 * "프로젝트를 왼쪽에 고정하고, 모든 화면에서 범위·출처·갱신 시각·미연동을 확인한다"는 디자인 원칙이다.
 */
export default function AppShell({ screen, project, updatedAt, children }: Props) {
  const crumbs = ['Engineering OS', ...(project ? [project.name ?? '—'] : []), screen]

  return (
    <div className="shell">
      <header className="topbar">
        <span className="dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <nav aria-label="현재 위치" className="crumbs">
          <ol>
            {crumbs.map((crumb, i) => (
              <li key={i} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>
                {i > 0 && <span className="sep" aria-hidden="true">{' / '}</span>}
                {crumb}
              </li>
            ))}
          </ol>
        </nav>
        <span className="topbar-tag">1주차 · 수동 입력</span>
      </header>

      <div className="shell-body">
        <Sidebar currentProjectId={project?.id} />
        <div className="content">
          <section aria-label="화면 정보" className="infoline">
            <span>
              <b>범위</b> {project ? (project.name ?? '—') : '전체 프로젝트'}
            </span>{' '}
            <span>
              <b>출처</b> 유지보수 이력
            </span>{' '}
            <span>
              <b>갱신</b> <span className="mono">{updatedAt > 0 ? formatClock(updatedAt) : '—'}</span>
            </span>{' '}
            {/* 연결되지 않은 것은 정상으로 보이지 않게 따로, 눈에 띄게 둔다 */}
            <span className="unlinked">
              <b>미연동</b> 메일·메신저 (1주차는 수동 입력만)
            </span>
          </section>
          <main className="page">{children}</main>
        </div>
      </div>
    </div>
  )
}

/** 왼쪽 사이드바: "+ 프로젝트 등록"과 프로젝트 목록. 지금 프로젝트는 펼쳐서 하위 화면을 보인다 */
function Sidebar({ currentProjectId }: { currentProjectId?: number }) {
  const projects = useProjects()
  const record = useMatch('/records/:id')

  return (
    <nav aria-label="프로젝트" className="sidebar">
      <p className="side-title">PROJECTS</p>
      <NavLink to="/" end className="side-link">
        + 프로젝트 등록
      </NavLink>

      {projects.isPending && <p className="side-note">불러오는 중…</p>}
      {projects.error && <p className="side-note">프로젝트 목록을 불러오지 못했습니다</p>}
      <ul className="side-list">
        {projects.data?.map((p) =>
          p.id === currentProjectId ? (
            <li key={p.id}>
              <span className="side-project" aria-current="true">
                <span className="caret" aria-hidden="true">▾</span>
                {p.name}
              </span>
              <ul className="side-sub">
                <li>
                  <NavLink to={`/projects/${p.id}`} end className="side-link">
                    요청·이력
                  </NavLink>
                </li>
                {record && (
                  <li>
                    <NavLink to={`/records/${record.params.id}`} className="side-link">
                      이력 상세
                    </NavLink>
                  </li>
                )}
              </ul>
            </li>
          ) : (
            <li key={p.id}>
              <Link to={`/projects/${p.id}`} className="side-link side-project">
                <span className="caret" aria-hidden="true">▸</span>
                {p.name}
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  )
}
