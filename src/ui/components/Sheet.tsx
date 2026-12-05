import { text } from '../../i18n'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { IconButton } from './Button'

export function Sheet({ title, description, children, footer, close, back, dismissDisabled = false }: {
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  close: () => void
  back?: { label: string; action: () => void }
  dismissDisabled?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const current = dialog.current!
    current.showModal()
    return () => current.close()
  }, [])
  const hasFooter = Boolean(footer)
  useLayoutEffect(() => {
    const current = dialog.current!
    const body = current.querySelector('.sheet-body')
    if (body) body.scrollTop = 0
    const target = current.querySelector<HTMLElement>('[data-sheet-focus]') ?? current.querySelector('.sheet-header button')
    target?.focus({ preventScroll: true })
  }, [title, hasFooter])
  return <dialog ref={dialog} className="sheet" aria-labelledby={id} aria-describedby={description ? `${id}-description` : undefined}
    onCancel={(event) => { event.preventDefault(); if (!dismissDisabled) close() }}
    onClick={(event) => { if (!dismissDisabled && event.target === event.currentTarget) close() }}>
    <div className="sheet-content">
      <div className="sheet-header">
        <div className="header-title">
          {back && <IconButton icon="back" label={back.label} data-sheet-focus="" onClick={back.action} disabled={dismissDisabled} />}
          <h2 id={id}>{title}</h2>
        </div>
        {!footer && <IconButton icon="close" label={text.close} onClick={close} disabled={dismissDisabled} />}
      </div>
      {(description || children) && <div className="sheet-body">
        {description && <p id={`${id}-description`} className="sheet-description">{description}</p>}
        {children}
      </div>}
      {footer && <div className="sheet-footer">{footer}</div>}
    </div>
  </dialog>
}
