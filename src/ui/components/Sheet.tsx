import { useEffect, useId, useRef, type ReactNode } from 'react'
import { IconButton } from './Button'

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
      <div className="sheet-header">
        <h2 id={id}>{title}</h2>
        <IconButton icon="close" label="닫기" onClick={close} />
      </div>
      <div className="sheet-body">
        {description && <p id={`${id}-description`} className="muted">{description}</p>}
        {children}
      </div>
    </div>
  </dialog>
}
