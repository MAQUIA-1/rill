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
      setError('업데이트를 적용할 수 없습니다.')
    })
  }

  if ((!needRefresh && !activated) || active || editing || dismissed) return null
  return <div className="actions update-prompt">
    <Notice tone={error ? 'error' : 'neutral'}>{error || 'rill 업데이트 가능'}</Notice>
    <Button busy={applying} onClick={() => {
      if (finished) setConfirming(true)
      else applyUpdate()
    }}>{applying ? '적용 중' : '적용'}</Button>
    <Button variant="quiet" disabled={applying} onClick={() => setDismissed(true)}>나중에</Button>
    {finished && confirming && <Sheet title="업데이트 적용" description="업데이트하면 완료한 추출이 지워집니다." close={() => setConfirming(false)}
      footer={<ConfirmActions label="적용" tone="danger" cancel={() => setConfirming(false)} confirm={applyUpdate} />} />}
  </div>
}
