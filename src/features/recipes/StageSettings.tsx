import { useId, useLayoutEffect, useState } from 'react'
import { formatNumber, MIN_QUANTITY, STAGE_NAME_LIMIT } from '../../core/recipe/recipe'
import { Button } from '../../ui/components/Button'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Sheet } from '../../ui/components/Sheet'
import { numberIssue, numeric, NUMERIC_INPUT_LIMIT, type StepDraft } from './recipeDraft'

export type StageChanges = { name: string; pourSec?: string }

export function StageSettings({ step, fallbackName, canRemove, apply, remove, close, onDirtyChange }: {
  step: StepDraft
  fallbackName: string
  canRemove: boolean
  apply: (changes: StageChanges) => void
  remove: () => void
  close: () => void
  onDirtyChange: (dirty: boolean) => void
}) {
  const water = numeric(step.waterG)
  const canEditFlow = !numberIssue(step.waterG, MIN_QUANTITY, 2000)
  const speed = water / numeric(step.pourSec)
  const initialFlow = Number.isFinite(speed) && speed > 0 ? formatNumber(speed, 6) : ''
  const [name, setName] = useState(step.name)
  const [flow, setFlow] = useState(initialFlow)
  const [deleting, setDeleting] = useState(false)
  const [flowError, setFlowError] = useState('')
  const formId = useId()
  const dirty = name !== step.name || flow !== initialFlow
  useLayoutEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useLayoutEffect(() => () => onDirtyChange(false), [onDirtyChange])

  if (deleting) {
    const cancelDelete = () => setDeleting(false)
    return <Sheet key="delete" title="단계 삭제" description="편집 중인 레시피에서 이 단계를 삭제합니다." close={cancelDelete}
      footer={<ConfirmActions label="삭제" tone="danger" cancel={cancelDelete} confirm={remove} />} />
  }

  return <Sheet key="edit" title="단계 설정" close={close}
    footer={<div className="actions sheet-edit-actions">
      <Button variant="quiet" tone="danger" disabled={!canRemove} onClick={() => setDeleting(true)}>단계 삭제</Button>
      <div className="actions">
        <Button data-sheet-focus="" autoFocus onClick={close}>취소</Button>
        <Button variant="primary" type="submit" form={formId}>적용</Button>
      </div>
    </div>}>
    <form id={formId} className="stage-options" onSubmit={(event) => {
      event.preventDefault()
      let pourSec: string | undefined
      if (canEditFlow && flow !== initialFlow) {
        pourSec = String(Number((water / numeric(flow)).toFixed(6)))
        if (numberIssue(pourSec, MIN_QUANTITY, 600)) {
          setFlowError('붓는 시간이 0.001–600초가 되는 유량을 입력하세요.')
          return
        }
      }
      apply({ name, pourSec })
    }}>
      <label className="field"><span>단계 이름</span>
        <input value={name} placeholder={fallbackName} maxLength={STAGE_NAME_LIMIT}
          onChange={(event) => setName(event.target.value)} />
      </label>
      {canEditFlow && <label className="field"><span>참고 유량 · g/s</span>
        <input inputMode="decimal" maxLength={NUMERIC_INPUT_LIMIT} value={flow}
          aria-invalid={!!flowError} aria-describedby={flowError ? `${formId}-flow-error` : undefined}
          onChange={(event) => { setFlow(event.target.value); setFlowError('') }} />
        {flowError && <small id={`${formId}-flow-error`} className="field-error" role="alert">{flowError}</small>}
      </label>}
    </form>
  </Sheet>
}
