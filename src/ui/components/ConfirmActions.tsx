import { text } from '../../i18n'
import { Button } from './Button'

export function ConfirmActions({ label, pending = false, tone, cancelLabel = text.cancel, cancel, confirm }: {
  label: string
  pending?: boolean
  tone?: 'danger'
  cancelLabel?: string
  cancel: () => void
  confirm: () => void
}) {
  return <div className="confirm-actions">
    <Button data-sheet-focus="" autoFocus disabled={pending} onClick={cancel}>{cancelLabel}</Button>
    <Button variant="primary" tone={tone} busy={pending} onClick={confirm}>{label}</Button>
  </div>
}
