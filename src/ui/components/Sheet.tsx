import { useEffect, useId, useRef, type ReactNode } from 'react'
import { IconButton } from './Button'

export function Sheet({ title, description, children, footer, close, dismissDisabled = false }: {
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  close: () => void
  dismissDisabled?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const current = dialog.current!
    current.showModal()
    current.querySelector<HTMLElement>('[data-sheet-focus]')?.focus()
    return () => current.close()
  }, [])
  return <dialog ref={dialog} className="sheet" aria-labelledby={id} aria-describedby={description ? `${id}-description` : undefined}
    onCancel={(event) => { event.preventDefault(); if (!dismissDisabled) close() }}
    onClick={(event) => { if (!dismissDisabled && event.target === event.currentTarget) close() }}>
    <div className="sheet-content">
      <div className="sheet-header">
        <h2 id={id}>{title}</h2>
        {!footer && <IconButton icon="close" label="닫기" onClick={close} disabled={dismissDisabled} />}
      </div>
      <div className="sheet-body">
        {description && <p id={`${id}-description`} className="muted">{description}</p>}
        {children}
      </div>
      {footer && <div className="sheet-footer">{footer}</div>}
    </div>
  </dialog>
}
