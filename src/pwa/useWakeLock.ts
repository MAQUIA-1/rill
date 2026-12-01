import { useEffect } from 'react'

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let closed = false
    let requesting = false
    let current: WakeLockSentinel | undefined
    async function acquire() {
      if (closed || requesting || document.hidden || (current && !current.released)) return
      requesting = true
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (closed || document.hidden) await lock.release()
        else {
          current = lock
          lock.addEventListener('release', () => {
            if (current === lock) current = undefined
          }, { once: true })
        }
      } catch {
        // Screen wake lock can be denied or released by the OS.
      } finally {
        requesting = false
      }
    }
    function visibility() {
      if (document.hidden) {
        const lock = current
        current = undefined
        void lock?.release().catch(() => {})
      } else void acquire()
    }
    document.addEventListener('visibilitychange', visibility)
    void acquire()
    return () => {
      closed = true
      document.removeEventListener('visibilitychange', visibility)
      void current?.release().catch(() => {})
    }
  }, [active])
}
