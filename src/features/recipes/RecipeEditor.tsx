import { useId, useMemo, useState, type FormEvent } from 'react'
import { defaultStageName, deriveGuide, emptyRecipe, formatNumber, MIN_QUANTITY, RECIPE_MAX_SECONDS, recipeSchema, REMINDER_LIMIT, REMINDER_TEXT_LIMIT, STAGE_NAME_LIMIT, STEP_LIMIT, stepIssue, type Recipe, type RecipeStage } from '../../core/recipe/recipe'
import { Icon } from '../../ui/components/Icon'
import { Sheet } from '../../ui/components/Sheet'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'

type StepDraft = { type: 'step'; key: number; name: string; waterG: string; pourSec: string; waitSec: string }
type ReminderDraft = { type: 'reminder'; key: number; text: string; atSec: string }
type Stage = StepDraft | ReminderDraft
type StageField = 'waterG' | 'pourSec' | 'waitSec'
const stageFields: { key: StageField; label: string; unit: string; min: number; max: number }[] = [
  { key: 'waterG', label: '물', unit: 'g', min: 0, max: 2000 },
  { key: 'pourSec', label: '붓기', unit: '초', min: 0, max: 600 },
  { key: 'waitSec', label: '대기', unit: '초', min: 0, max: 600 },
]
const numeric = (value: string) => /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(value.trim())
  ? Number(value.trim().replace(',', '.')) : NaN

function numberIssue(value: string, min: number, max: number, optional = false) {
  if (value.trim() === '') return optional ? '' : '값을 입력하세요.'
  const number = numeric(value)
  return Number.isFinite(number) && number >= min && number <= max ? '' : `${min}–${max} 범위로 입력하세요.`
}

function stageValue(stage: Stage): RecipeStage {
  if (stage.type === 'reminder') return {
    type: 'reminder', text: stage.text.trim(),
    ...(stage.atSec.trim() ? { atSec: numeric(stage.atSec) } : {}),
  }
  return {
    type: 'step', name: stage.name.trim() || undefined,
    waterG: numeric(stage.waterG), pourSec: numeric(stage.pourSec), waitSec: numeric(stage.waitSec),
  }
}

export function RecipeEditor({ source, save, close }: {
  source?: Recipe
  save: (recipe: Recipe) => Promise<void>
  close: () => void
}) {
  const initial = source ?? emptyRecipe
  const [name, setName] = useState(initial.name)
  const [dose, setDose] = useState(String(initial.doseG))
  const [temp, setTemp] = useState(initial.temperatureC?.toString() ?? '')
  const [grind, setGrind] = useState(initial.grind ?? '')
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [stages, setStages] = useState<Stage[]>(() => initial.stages.map((stage, key) =>
    stage.type === 'reminder' ? { ...stage, key, atSec: stage.atSec?.toString() ?? '' } : {
      type: 'step', key, name: stage.name ?? '', waterG: String(stage.waterG),
      pourSec: String(stage.pourSec), waitSec: String(stage.waitSec),
    }))
  const [nextKey, setNextKey] = useState(initial.stages.length)
  const [menu, setMenu] = useState<number>()
  const [flowDraft, setFlowDraft] = useState('')
  const [flowEdited, setFlowEdited] = useState(false)
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const formId = useId()
  const guide = useMemo(() => deriveGuide({
    stages: stages.filter((stage) => stage.type === 'reminder' ? !!stage.text.trim() && !numberIssue(stage.atSec, 0, RECIPE_MAX_SECONDS, true)
      : stageFields.every(({ key, min, max }) => !numberIssue(stage[key], min, max))
      && !stepIssue(numeric(stage.waterG), numeric(stage.pourSec))).map(stageValue),
  }), [stages])
  const ratio = !numberIssue(dose, MIN_QUANTITY, 500) && guide.totalG > 0 ? '1:' + formatNumber(guide.totalG / numeric(dose), 2) : '—'
  const stageIndex = stages.findIndex((stage) => stage.key === menu)
  const current = stages[stageIndex]
  const stepCount = stages.filter((stage) => stage.type === 'step').length
  const canAddReminder = stages.length - stepCount < REMINDER_LIMIT
  const fallbackName = (index: number) => defaultStageName(stages.slice(0, index + 1).filter((stage) => stage.type === 'step').length)
  const labelFor = (stage: StepDraft, index: number) => stage.name.trim() || fallbackName(index)
  const currentStep = current?.type === 'step' ? current : undefined
  const canEditFlow = currentStep && numeric(currentStep.waterG) >= MIN_QUANTITY

  function updateStep(key: number, changes: Partial<Pick<StepDraft, 'name' | StageField>>) {
    setStages((rows) => rows.map((row) => row.type === 'step' && row.key === key ? { ...row, ...changes } : row))
    setFormError('')
  }

  function openOptions(stage: Stage) {
    const speed = stage.type === 'step' ? numeric(stage.waterG) / numeric(stage.pourSec) : NaN
    setFlowDraft(Number.isFinite(speed) && speed > 0 ? formatNumber(speed, 3) : '')
    setFlowEdited(false)
    setMenu(stage.key)
  }

  function issue(key: string, value: string) {
    setIssues((previous) => ({ ...previous, [key]: value }))
  }

  function fieldProps(key: string, value: string, change: (value: string) => void, min: number, max: number, optional = false) {
    return {
      value, type: 'text', inputMode: 'decimal' as const,
      maxLength: 16,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => { change(event.target.value); if (issues[key]) issue(key, '') },
      onBlur: () => issue(key, numberIssue(value, min, max, optional)),
      'aria-invalid': !!issues[key],
      'aria-describedby': issues[key] ? `${formId}-${key}` : undefined,
    }
  }

  function message(key: string) {
    return issues[key] ? <small className="field-error" id={`${formId}-${key}`}>{issues[key]}</small> : null
  }

  function add(type: Stage['type'], index = stages.length) {
    const stage: Stage = type === 'reminder' ? { type, key: nextKey, text: '', atSec: '' }
      : { type, key: nextKey, name: '', waterG: '100', pourSec: '20', waitSec: '0' }
    setStages((rows) => rows.toSpliced(index, 0, stage))
    setNextKey(nextKey + 1)
    setMenu(undefined)
    setFormError('')
  }

  function shift(delta: -1 | 1) {
    const next = stages.slice()
    const index = stageIndex + delta
    ;[next[index], next[stageIndex]] = [next[stageIndex], next[index]]
    setStages(next)
    setMenu(undefined)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const errors: Record<string, string> = {
      name: name.trim() ? '' : '이름을 입력하세요.',
      dose: numberIssue(dose, MIN_QUANTITY, 500),
      temp: numberIssue(temp, 0, 100, true),
    }
    for (const stage of stages) {
      if (stage.type === 'reminder') {
        errors[`${stage.key}-text`] = stage.text.trim() ? '' : '리마인더 내용을 입력하세요.'
        errors[`${stage.key}-atSec`] = numberIssue(stage.atSec, 0, RECIPE_MAX_SECONDS, true)
        continue
      }
      for (const { key, min, max } of stageFields) errors[`${stage.key}-${key}`] = numberIssue(stage[key], min, max)
      if (!errors[`${stage.key}-waterG`] && !errors[`${stage.key}-pourSec`]) {
        errors[`${stage.key}-pourSec`] = stepIssue(numeric(stage.waterG), numeric(stage.pourSec))
      }
    }
    setIssues(errors)
    if (Object.values(errors).some(Boolean)) {
      setFormError('표시된 입력값을 확인하세요.')
      return
    }
    const result = recipeSchema.safeParse({
      ...initial, name, doseG: numeric(dose), temperatureC: temp.trim() ? numeric(temp) : undefined,
      grind: grind || undefined, notes: notes || undefined, stages: stages.map(stageValue),
    })
    if (!result.success) {
      setFormError(result.error.issues[0].message)
      return
    }
    setSaving(true)
    setFormError('')
    try { await save(result.data) }
    catch (error) { setFormError(error instanceof Error ? error.message : '레시피를 저장할 수 없습니다.') }
    finally { setSaving(false) }
  }

  return <section aria-label="레시피 편집">
    <header className="screen-header">
      <div className="header-title"><button className="icon-button" aria-label="레시피 목록으로 돌아가기" onClick={close} disabled={saving}><Icon name="back" /></button>
        <h1>{source ? '레시피 편집' : '새 레시피'}</h1></div>
      <button type="submit" form={formId} className="text-button" disabled={saving}>저장</button>
    </header>
    <form id={formId} noValidate onChange={() => { if (formError) setFormError('') }} onSubmit={(event) => void submit(event)}>
      <label className="field"><span className="sr-only">레시피 이름</span>
        <input className="name-input" placeholder="레시피 이름" value={name} maxLength={100}
          aria-invalid={!!issues.name} aria-describedby={issues.name ? `${formId}-name` : undefined}
          onBlur={() => issue('name', name.trim() ? '' : '이름을 입력하세요.')}
          onChange={(event) => { setName(event.target.value); issue('name', '') }} />
        {message('name')}
      </label>
      <div className="editor-fields">
        <label className="field"><span>원두 · g</span><input {...fieldProps('dose', dose, setDose, MIN_QUANTITY, 500)} />{message('dose')}</label>
        <label className="field"><span>온도 · °C</span><input {...fieldProps('temp', temp, setTemp, 0, 100, true)} />{message('temp')}</label>
        <div className="field"><span>비율</span><output className="ratio" aria-label="브루잉 비율">{ratio}</output></div>
      </div>
      <label className="field"><span>분쇄도</span><input value={grind} maxLength={120} placeholder="그라인더 설정" onChange={(event) => setGrind(event.target.value)} /></label>
      <ProfilePreview guide={guide} />
      <div className="between profile-heading"><h2>추출 프로파일</h2><output aria-label="총 물량">{formatNumber(guide.totalG)} g</output></div>
      <div className="stage-grid stage-head" aria-hidden="true"><span>단계</span>{stageFields.map((f) => <span key={f.key}>{f.label} · {f.unit}</span>)}</div>
      {stages.map((stage, index) => stage.type === 'reminder'
        ? <div className="stage-reminder" key={stage.key}>
          <button type="button" className="stage-name" aria-label={`리마인더 ${index + 1} 옵션`} onClick={() => openOptions(stage)}>리마인더</button>
          <label className="field reminder-time">
            <span aria-hidden="true">시각 · 초</span>
            <span className="sr-only">리마인더 시각 (추출 시작 기준 초)</span>
            <input placeholder="자동" {...fieldProps(`${stage.key}-atSec`, stage.atSec, (atSec) => {
              setStages((rows) => rows.map((row) => row.key === stage.key ? { ...stage, atSec } : row))
            }, 0, RECIPE_MAX_SECONDS, true)} />
            {message(`${stage.key}-atSec`)}
          </label>
          <label className="field reminder-text">
            <span className="sr-only">리마인더 내용</span>
            <textarea rows={2} value={stage.text} maxLength={REMINDER_TEXT_LIMIT} placeholder="예: 드리퍼를 가볍게 돌리세요"
              aria-invalid={!!issues[`${stage.key}-text`]}
              aria-describedby={issues[`${stage.key}-text`] ? `${formId}-${stage.key}-text` : undefined}
              onChange={(event) => {
                const text = event.target.value
                setStages((rows) => rows.map((row) => row.key === stage.key ? { ...stage, text } : row))
                issue(`${stage.key}-text`, '')
              }} />
            {message(`${stage.key}-text`)}
          </label>
        </div>
        : <div className="stage-grid" key={stage.key}>
          <button type="button" className="stage-name" aria-label={`${labelFor(stage, index)} 단계 옵션`} onClick={() => openOptions(stage)}>
            {labelFor(stage, index)}
          </button>
          {stageFields.map(({ key, min, max, label, unit }) => <label className="field" key={key}>
            <span className="sr-only">{labelFor(stage, index)} {label} ({unit})</span>
            <input {...fieldProps(`${stage.key}-${key}`, stage[key], (value) => {
              updateStep(stage.key, { [key]: value })
              if (key === 'waterG') issue(`${stage.key}-pourSec`, '')
            }, min, max)} />
            {message(`${stage.key}-${key}`)}
          </label>)}
        </div>)}
      <div className="inline-actions">
        <button type="button" className="secondary" disabled={stepCount >= STEP_LIMIT} onClick={() => add('step')}>+ 단계</button>
        <button type="button" className="secondary" disabled={!canAddReminder} onClick={() => add('reminder')}>+ 리마인더</button>
      </div>
      <div className="editor-extras">
        <label className="field"><span>메모</span><textarea value={notes} maxLength={4000} rows={3} onChange={(event) => setNotes(event.target.value)} /></label>
      </div>
      {formError && <p role="alert" className="notice">{formError}</p>}
    </form>
    {current && <Sheet title={currentStep ? labelFor(currentStep, stageIndex) : '리마인더'} close={() => setMenu(undefined)}>
      {current.type === 'reminder' && <p className="muted">시각은 추출 시작 기준입니다. 비워두면 앞 단계가 끝날 때 표시됩니다.</p>}
      {currentStep && <div className="stage-options">
        <label className="field"><span>단계 이름</span>
          <input value={currentStep.name} placeholder={fallbackName(stageIndex)} maxLength={STAGE_NAME_LIMIT}
            onChange={(event) => updateStep(currentStep.key, { name: event.target.value })} />
        </label>
        {canEditFlow && <label className="field"><span>참고 유량 · g/s</span>
          <input inputMode="decimal" value={flowDraft} onChange={(event) => {
            setFlowDraft(event.target.value)
            setFlowEdited(true)
          }} />
        </label>}
      </div>}
      <div className="sheet-actions">
        {currentStep && canEditFlow && <button className="primary" type="button"
          disabled={!flowEdited || !(numeric(flowDraft) > 0) || !!numberIssue(currentStep.waterG, MIN_QUANTITY, 2000) ||
            !!numberIssue(String(Number((numeric(currentStep.waterG) / numeric(flowDraft)).toFixed(6))), MIN_QUANTITY, 600)}
          onClick={() => {
            const pourSec = Number((numeric(currentStep.waterG) / numeric(flowDraft)).toFixed(6)).toString()
            updateStep(currentStep.key, { pourSec })
            issue(`${currentStep.key}-pourSec`, '')
            setMenu(undefined)
          }}>유량 적용</button>}
        <button className="secondary" disabled={stageIndex === 0} onClick={() => shift(-1)}>위로 이동</button>
        <button className="secondary" disabled={stageIndex === stages.length - 1} onClick={() => shift(1)}>아래로 이동</button>
        {currentStep && <button className="text-button" disabled={!canAddReminder} onClick={() => add('reminder', stageIndex + 1)}>아래에 리마인더 추가</button>}
        <button className="text-button" disabled={!!currentStep && stepCount === 1}
          onClick={() => { setStages(stages.filter((stage) => stage.key !== menu)); setMenu(undefined); setFormError('') }}>
          {currentStep ? '단계 삭제' : '리마인더 삭제'}
        </button>
      </div>
    </Sheet>}
  </section>
}
