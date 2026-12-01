import { Button } from './Button'

export function ConfirmActions({ label, pending = false, tone, cancel, confirm }: {
  label: string
  pending?: boolean
  tone?: 'danger'
  cancel: () => void
  confirm: () => void
}) {
  return <div className="actions actions--end">
    <Button data-sheet-focus="" autoFocus disabled={pending} onClick={cancel}>취소</Button>
    <Button variant="primary" tone={tone} disabled={pending} onClick={confirm}>{label}</Button>
  </div>
}
