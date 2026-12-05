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
    const field = target.closest('.field') ?? target
    field.scrollIntoView({ block: 'nearest' })
    target.focus({ preventScroll: true })
  })

  return (form: HTMLFormElement) => { pending.current = form }
}
