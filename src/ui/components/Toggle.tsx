import { useId } from 'react'

export function Toggle({ label, description, checked, disabled, change }: {
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  change: (checked: boolean) => void
}) {
  const id = useId()
  return <label className="toggle-row">
    <span className="row-copy">
      <span id={id}>{label}</span>
      {description && <small id={`${id}-description`} className="row-detail">{description}</small>}
    </span>
    <input className="toggle-input" type="checkbox" checked={checked} disabled={disabled}
      aria-labelledby={id} aria-describedby={description ? `${id}-description` : undefined}
      onChange={(event) => change(event.currentTarget.checked)} />
  </label>
}
