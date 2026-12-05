import type { ReactNode } from 'react'
import { Button } from './Button'

export function ConfirmActions({ label, pending = false, tone, cancel, confirm, form, leading }: {
  label: string
  pending?: boolean
  tone?: 'danger'
  cancel: () => void
  leading?: ReactNode
} & ({ confirm: () => void; form?: never } | { form: string; confirm?: never })) {
  return <div className="actions confirm-actions">
    {leading}
    <div className="actions actions--end">
      <Button data-sheet-focus="" autoFocus disabled={pending} onClick={cancel}>취소</Button>
      <Button variant="primary" tone={tone} busy={pending} type={form ? 'submit' : 'button'} form={form} onClick={confirm}>{label}</Button>
    </div>
  </div>
}
