import { iconPaths } from './iconPaths'

export function Icon({ name }: { name: keyof typeof iconPaths }) {
  return <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d={iconPaths[name]} />
  </svg>
}
