import type { ComponentPropsWithoutRef } from 'react'
import { Icon } from './Icon'

type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'icon' | 'row'
type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: ButtonVariant
  tone?: 'danger'
}

export function Button({ variant = 'secondary', tone, type = 'button', className, ...props }: ButtonProps) {
  const classes = ['button', `button--${variant}`, tone && `button--${tone}`, className].filter(Boolean).join(' ')
  return <button {...props} type={type} className={classes} />
}

export function IconButton({ icon, label, title = label, ...props }: Omit<ButtonProps, 'variant' | 'children' | 'aria-label'> & {
  icon: ComponentPropsWithoutRef<typeof Icon>['name']
  label: string
}) {
  return <Button {...props} variant="icon" aria-label={label} title={title}><Icon name={icon} /></Button>
}
