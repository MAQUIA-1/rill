import { useId, type AriaAttributes, type ReactNode } from 'react'

type FieldAttributes = Pick<AriaAttributes, 'aria-labelledby' | 'aria-invalid' | 'aria-describedby'>

export function Field({ label, hiddenLabel, error, errorId, className, children }: {
  label: string
  hiddenLabel?: boolean
  error?: string
  errorId?: string
  className?: string
  children: (attributes: FieldAttributes) => ReactNode
}) {
  const id = useId()
  return <label className={className ? `field ${className}` : 'field'}>
    <span id={id} className={hiddenLabel ? 'sr-only' : undefined}>{label}</span>
    {children({ 'aria-labelledby': id, 'aria-invalid': !!error, 'aria-describedby': error ? errorId ?? `${id}-error` : undefined })}
    {error && !errorId && <small className="field-error" id={`${id}-error`}>{error}</small>}
  </label>
}

export function FieldGroupErrors({ fields }: { fields: { id: string; label: string; error?: string }[] }) {
  const invalid = fields.filter(({ error }) => error)
  if (!invalid.length) return null
  return <div className="field-group-errors">
    {invalid.map(({ id, label, error }) =>
      <p className="field-error" id={id} key={id}><strong>{label}</strong> <span>{error}</span></p>)}
  </div>
}
