import { useLayoutEffect, useRef } from 'react'

export function useValidationFocus() {
  const pending = useRef<HTMLFormElement | undefined>(undefined)

  useLayoutEffect(() => {
    const form = pending.current
    if (!form) return
    pending.current = undefined
    const target = form.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?? form.querySelector<HTMLElement>('[data-form-error]')
    if (!target) return
    const field = target.closest('.field-group') ?? target.closest('.field') ?? target
    target.focus({ preventScroll: true })
    field.scrollIntoView({ block: 'nearest' })
  })

  return (form: HTMLFormElement) => { pending.current = form }
}
