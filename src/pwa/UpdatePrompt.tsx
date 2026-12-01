import { useRegisterSW } from 'virtual:pwa-register/react'
import { useRef, useState } from 'react'
import type { BrewEngine } from '../core/brew/engine'

export function UpdatePrompt({ engine, brewing, finished }: { engine: BrewEngine; brewing: boolean; finished: boolean }) {
  const [activated, setActivated] = useState(false)
  const [applying, setApplying] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [error, setError] = useState('')
  const requested = useRef(false)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onNeedReload() {
      if (requested.current && engine.snapshot().stage !== 'brewing') location.reload()
      else {
        setActivated(true)
        setApplying(false)
      }
    },
  })
  if ((!needRefresh && !activated) || brewing || dismissed) return null
  return <div className="update-prompt">
    <span role="status">{error || 'rill 업데이트 가능'}</span>
    <button className="text-button" disabled={applying} onClick={() => {
      if (engine.snapshot().stage === 'brewing') return
      if (finished && !window.confirm('업데이트하면 완료한 추출이 지워집니다. 적용할까요?')) return
      if (activated) { location.reload(); return }
      setApplying(true)
      requested.current = true
      void updateServiceWorker(true).catch(() => {
        requested.current = false
        setApplying(false)
        setError('업데이트를 적용할 수 없습니다.')
      })
    }}>적용</button>
    <button className="text-button" disabled={applying} onClick={() => setDismissed(true)}>나중에</button>
  </div>
}
