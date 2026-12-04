import { statusLabel, statusTone, type WorkStatus } from './status'

/** 상태를 알약 모양으로 보여 준다. 색은 상태가 정한다(statusTone) */
export default function StatusPill({ status }: { status: WorkStatus }) {
  return <span className={`pill pill-${statusTone(status)}`}>{statusLabel(status)}</span>
}
