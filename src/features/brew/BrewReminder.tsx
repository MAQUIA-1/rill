import { useEffect, useState } from 'react'
import type { BrewEngine } from '../../core/brew/engine'
import type { GuideReminder } from '../../core/recipe/recipe'

const DISPLAY_SECONDS = 10

export function BrewReminder({ engine, reminders, meta }: { engine: BrewEngine; reminders: GuideReminder[]; meta?: string }) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    function update() {
      clearTimeout(timer)
      const elapsed = engine.elapsed()
      const index = reminders.findLastIndex((reminder) => reminder.sec <= elapsed)
      const current = reminders[index]
      const next = reminders[index + 1]
      const expires = current ? current.sec + DISPLAY_SECONDS : 0
      const active = current !== undefined && elapsed < expires
      setMessage(active ? reminders.filter((note) => note.sec === current.sec).map((note) => note.text).join(' · ') : '')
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

  return <div className="brew-meta">
    <span className="brew-reminder" aria-live="polite" aria-atomic="true">{message}</span>
    {!message && meta}
  </div>
}
