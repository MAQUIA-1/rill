export function ConfirmActions({ label, pending = false, cancel, confirm }: {
  label: string
  pending?: boolean
  cancel: () => void
  confirm: () => void
}) {
  return <div className="sheet-actions">
    <button type="button" className="secondary" data-sheet-focus="" autoFocus disabled={pending} onClick={cancel}>취소</button>
    <button type="button" className="primary" disabled={pending} onClick={confirm}>{label}</button>
  </div>
}
