import type { ReactNode } from 'react'
import { IconButton } from './Button'

export function ScreenHeader({ title, backLabel, back, disabled, sticky = false, children }: {
  title: string
  backLabel: string
  back: () => void
  disabled?: boolean
  sticky?: boolean
  children?: ReactNode
}) {
  return <header className="screen-header" data-sticky={sticky || undefined}>
    <div className="header-title">
      <IconButton icon="back" label={backLabel} disabled={disabled} onClick={back} />
      <h1>{title}</h1>
    </div>
    {children}
  </header>
}
