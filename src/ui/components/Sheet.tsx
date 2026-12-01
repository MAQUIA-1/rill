import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

export function Sheet({ title, description, children, close }: {
  title: string
  description?: string
  children: ReactNode
  close: () => void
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
    onCancel={(event) => { event.preventDefault(); close() }}
    onClick={(event) => { if (event.target === event.currentTarget) close() }}>
    <div className="sheet-content">
      <div className="between"><h2 id={id}>{title}</h2>
        <button type="button" className="icon-button" aria-label="닫기" onClick={close}><Icon name="close" /></button>
      </div>
      {description && <p id={`${id}-description`} className="notice">{description}</p>}
      {children}
    </div>
  </dialog>
}
