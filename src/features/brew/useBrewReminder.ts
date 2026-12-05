import { useEffect, useState } from 'react'
import type { BrewEngine } from '../../core/brew/engine'
import { reminderWindow, type GuideReminder } from '../../core/recipe/recipe'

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
      const { active, nextUpdate } = reminderWindow(scheduled, elapsed)
      setMessage(active ? scheduled.filter((note) => note.sec === active.sec).map((note) => note.text).join(' · ') : '')
      if (Number.isFinite(nextUpdate)) timer = setTimeout(update, Math.max(1, Math.ceil((nextUpdate - elapsed) * 1000)))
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
