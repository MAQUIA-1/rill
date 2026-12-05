import { en } from './en'
import { ko } from './ko'

export const locale = typeof navigator !== 'undefined' && /^ko(?:-|$)/i.test(navigator.language) ? 'ko' : 'en'
export const text = locale === 'ko' ? ko : en
