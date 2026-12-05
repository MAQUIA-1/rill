import type { ComponentPropsWithoutRef } from 'react'

export function Notice({ tone = 'neutral', className, ...props }: Omit<ComponentPropsWithoutRef<'p'>, 'role'> & {
  tone?: 'neutral' | 'warning' | 'error'
}) {
  const classes = ['notice', tone !== 'neutral' && `notice--${tone}`, className].filter(Boolean).join(' ')
  return <p {...props} role={tone === 'error' ? 'alert' : 'status'} className={classes} />
}
