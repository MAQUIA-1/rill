import { useId, type AriaAttributes, type ReactNode } from 'react'

type FieldAttributes = Pick<AriaAttributes, 'aria-labelledby' | 'aria-invalid' | 'aria-describedby'>

export function Field({ label, hiddenLabel, error, className, children }: {
  label: string
  hiddenLabel?: boolean
  error?: string
  className?: string
  children: (attributes: FieldAttributes) => ReactNode
}) {
  const id = useId()
  return <label className={className ? `field ${className}` : 'field'}>
    <span id={id} className={hiddenLabel ? 'sr-only' : undefined}>{label}</span>
    {children({ 'aria-labelledby': id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined })}
    {error && <small className="field-error" id={`${id}-error`}>{error}</small>}
  </label>
}
