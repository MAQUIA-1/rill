import { useEffect, useState } from 'react'
import type { BrewEngine } from '../../core/brew/engine'
import type { GuideReminder } from '../../core/recipe/recipe'

const DISPLAY_SECONDS = 10

export function useBrewReminder(engine: BrewEngine, reminders?: GuideReminder[]) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!reminders?.length) {
      setMessage('')
      return
    }
    const scheduled = reminders
    let timer: ReturnType<typeof setTimeout> | undefined
    function update() {
      clearTimeout(timer)
      const elapsed = engine.elapsed()
      const index = scheduled.findLastIndex((reminder) => reminder.sec <= elapsed)
      const current = scheduled[index]
      const next = scheduled[index + 1]
      const expires = current ? current.sec + DISPLAY_SECONDS : 0
      const active = current !== undefined && elapsed < expires
      setMessage(active ? scheduled.filter((note) => note.sec === current.sec).map((note) => note.text).join(' · ') : '')
      const updateAt = Math.min(next?.sec ?? Infinity, active ? expires : Infinity)
      if (Number.isFinite(updateAt)) timer = setTimeout(update, Math.max(1, Math.ceil((updateAt - elapsed) * 1000)))
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [engine, reminders])

  return reminders?.length ? message : ''
}
