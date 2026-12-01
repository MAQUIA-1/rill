export function Toggle({ label, checked, disabled, change }: {
  label: string
  checked: boolean
  disabled?: boolean
  change: (checked: boolean) => void
}) {
  return <label className="toggle-row">
    <span>{label}</span>
    <input className="toggle-input" type="checkbox" checked={checked} disabled={disabled}
      onChange={(event) => change(event.currentTarget.checked)} />
  </label>
}
