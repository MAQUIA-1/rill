import { text } from '../i18n'
import { Notice } from '../ui/components/Notice'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useRef, useState } from 'react'
import { ConfirmActions } from '../ui/components/ConfirmActions'
import { Button } from '../ui/components/Button'
import { Sheet } from '../ui/components/Sheet'
import { sessionActive, type BrewEngine } from '../core/brew/engine'

export function UpdatePrompt({ engine, active, finished, editing }: { engine: BrewEngine; active: boolean; finished: boolean; editing: boolean }) {
  const [activated, setActivated] = useState(false)
  const [applying, setApplying] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const requested = useRef(false)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onNeedReload() {
      if (requested.current && !sessionActive(engine.snapshot().stage)) location.reload()
      else {
        setActivated(true)
        setApplying(false)
      }
    },
  })
  function applyUpdate() {
    if (sessionActive(engine.snapshot().stage)) return
    setConfirming(false)
    if (activated) { location.reload(); return }
    setApplying(true)
    requested.current = true
    void updateServiceWorker(true).catch(() => {
      requested.current = false
      setApplying(false)
      setError(text.updateFailed)
    })
  }

  if ((!needRefresh && !activated) || active || editing || dismissed) return null
  return <div className="actions update-prompt">
    <Notice tone={error ? 'error' : 'neutral'}>{error || text.updateAvailable}</Notice>
    <Button busy={applying} onClick={() => {
      if (finished) setConfirming(true)
      else applyUpdate()
    }}>{applying ? text.applying : text.apply}</Button>
    <Button variant="quiet" disabled={applying} onClick={() => setDismissed(true)}>{text.later}</Button>
    {finished && confirming && <Sheet title={text.applyUpdate} description={text.updateClearsBrew} close={() => setConfirming(false)}
      footer={<ConfirmActions label={text.apply} tone="danger" cancel={() => setConfirming(false)} confirm={applyUpdate} />} />}
  </div>
}
