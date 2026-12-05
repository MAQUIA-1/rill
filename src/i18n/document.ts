import { locale, text } from './index'

export function localizeDocument() {
  document.documentElement.lang = locale
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const value = text[element.dataset.i18n as keyof typeof text]
    if (typeof value !== 'string') continue
    const attribute = element.dataset.i18nAttribute
    if (attribute) element.setAttribute(attribute, value)
    else element.textContent = value
  }
}
