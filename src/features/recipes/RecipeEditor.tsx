import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { defaultStageName, deriveGuide, emptyRecipe, formatNumber, MIN_QUANTITY, RECIPE_MAX_SECONDS, RECIPE_NOTES_LIMIT, recipeSchema, REMINDER_LIMIT, REMINDER_TEXT_LIMIT, STEP_LIMIT, stepIssue, type Recipe } from '../../core/recipe/recipe'
import { Icon } from '../../ui/components/Icon'
import { Button, IconButton } from '../../ui/components/Button'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Sheet } from '../../ui/components/Sheet'
import { ScreenHeader } from '../../ui/components/ScreenHeader'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'
import { draftProfile, numberIssue, numeric, NUMERIC_INPUT_LIMIT, stageValue, type ReminderDraft, type StageField, type StepDraft } from './recipeDraft'
import { StageSettings, type StageChanges } from './StageSettings'
import { useStageReorder } from './useStageReorder'

const stageFields: { key: StageField; label: string; unit: string; min: number; max: number }[] = [
  { key: 'waterG', label: '물', unit: 'g', min: 0, max: 2000 },
  { key: 'pourSec', label: '붓기', unit: '초', min: 0, max: 600 },
  { key: 'waitSec', label: '대기', unit: '초', min: 0, max: 600 },
]
export function RecipeEditor({ source, save, close, onDirtyChange }: {
  source?: Recipe
  save: (recipe: Recipe) => Promise<void>
  close: () => void
  onDirtyChange: (dirty: boolean) => void
}) {
  const initial = source ?? emptyRecipe
  const [name, setName] = useState(initial.name)
  const [dose, setDose] = useState(String(initial.doseG))
  const [temp, setTemp] = useState(initial.waterTempC?.toString() ?? '')
  const [prepNote, setPrepNote] = useState(initial.prepNote ?? '')
  const [initialDraft] = useState(() => draftProfile(initial.profile))
  const [stages, setStages] = useState(initialDraft.steps)
  const [reminders, setReminders] = useState(initialDraft.reminders)
  const [reminderToRemove, setReminderToRemove] = useState<ReminderDraft>()
  const newReminder = useRef<number | undefined>(undefined)
  const [nextKey, setNextKey] = useState(initial.profile.length)
  const [menu, setMenu] = useState<number>()
  const [stageDirty, setStageDirty] = useState(false)
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const formId = useId()
  const reorder = useStageReorder(moveStage)
  const guide = useMemo(() => deriveGuide({
    profile: [
      ...stages.filter((stage) => stageFields.every(({ key, min, max }) => !numberIssue(stage[key], min, max)) &&
        !stepIssue(numeric(stage.waterG), numeric(stage.pourSec))),
      ...reminders.filter(({ text, atSec }) => text.trim() && !numberIssue(atSec, 0, RECIPE_MAX_SECONDS)),
    ].map(stageValue),
  }), [stages, reminders])
  const ratio = !numberIssue(dose, MIN_QUANTITY, 500) && guide.totalG > 0 ? '1:' + formatNumber(guide.totalG / numeric(dose), 2) : '—'
  const stageIndex = stages.findIndex((stage) => stage.key === menu)
  const current = stages[stageIndex]
  const dirty = stageDirty || name !== initial.name || dose !== String(initial.doseG) || temp !== (initial.waterTempC?.toString() ?? '') ||
    prepNote !== (initial.prepNote ?? '') || JSON.stringify(stages) !== JSON.stringify(initialDraft.steps) ||
    JSON.stringify(reminders) !== JSON.stringify(initialDraft.reminders)
  useLayoutEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  function updateStep(key: number, changes: Partial<Pick<StepDraft, 'name' | StageField>>) {
    setStages((rows) => rows.map((row) => row.key === key ? { ...row, ...changes } : row))
    setFormError('')
  }

  function issue(key: string, value: string) {
    setIssues((previous) => ({ ...previous, [key]: value }))
  }

  function fieldProps(key: string, value: string, change: (value: string) => void, min: number, max: number, optional = false) {
    return {
      value, type: 'text', inputMode: 'decimal' as const,
      maxLength: NUMERIC_INPUT_LIMIT,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => { change(event.target.value); if (issues[key]) issue(key, '') },
      onBlur: () => issue(key, numberIssue(value, min, max, optional)),
      'aria-invalid': !!issues[key],
      'aria-describedby': issues[key] ? `${formId}-${key}` : undefined,
    }
  }

  function message(key: string) {
    return issues[key] ? <small className="field-error" id={`${formId}-${key}`}>{issues[key]}</small> : null
  }

  function addStep() {
    setStages((rows) => [...rows, { type: 'step', key: nextKey, name: '', waterG: '100', pourSec: '20', waitSec: '0' }])
    setNextKey(nextKey + 1)
    setFormError('')
  }

  function addReminder() {
    newReminder.current = nextKey
    setReminders((rows) => [...rows, { type: 'reminder', key: nextKey, text: '', atSec: '' }])
    setNextKey(nextKey + 1)
    setFormError('')
  }

  function updateReminder(key: number, change: Pick<ReminderDraft, 'text'> | Pick<ReminderDraft, 'atSec'>) {
    setReminders((rows) => rows.map((row) => row.key === key ? { ...row, ...change } : row))
  }

  function moveStage(key: number, index: number) {
    setStages((rows) => {
      const from = rows.findIndex((row) => row.key === key)
      if (from < 0 || from === index || index < 0 || index >= rows.length) return rows
      return rows.toSpliced(from, 1).toSpliced(index, 0, rows[from])
    })
  }

  function applyStage({ name, pourSec }: StageChanges) {
    if (!current) return
    updateStep(current.key, { name, pourSec: pourSec ?? current.pourSec })
    if (pourSec !== undefined) issue(`${current.key}-pourSec`, '')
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
    for (const reminder of reminders) {
      errors[`${reminder.key}-text`] = reminder.text.trim() ? '' : '리마인더 내용을 입력하세요.'
      errors[`${reminder.key}-atSec`] = numberIssue(reminder.atSec, 0, RECIPE_MAX_SECONDS)
    }
    for (const stage of stages) {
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
      version: initial.version, name, doseG: numeric(dose), waterTempC: temp.trim() ? numeric(temp) : undefined,
      profile: [...stages, ...reminders].map(stageValue), prepNote: prepNote.trim() || undefined,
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

  return <section className="recipe-editor" aria-label="레시피 편집">
    <ScreenHeader title={source ? '레시피 편집' : '새 레시피'} backLabel="레시피 목록으로 돌아가기" back={close} disabled={saving}>
      <Button variant="primary" type="submit" form={formId} disabled={saving}>저장</Button>
    </ScreenHeader>
    <form id={formId} noValidate onChange={() => { if (formError) setFormError('') }} onSubmit={(event) => void submit(event)}>
      <label className="field"><span>레시피 이름</span>
        <input className="name-input" value={name} maxLength={100}
          aria-invalid={!!issues.name} aria-describedby={issues.name ? `${formId}-name` : undefined}
          onBlur={() => issue('name', name.trim() ? '' : '이름을 입력하세요.')}
          onChange={(event) => { setName(event.target.value); issue('name', '') }} />
        {message('name')}
      </label>
      <div className="editor-conditions">
        <label className="field"><span>원두량 · g</span><input {...fieldProps('dose', dose, setDose, MIN_QUANTITY, 500)} />{message('dose')}</label>
        <label className="field"><span>물 온도 · °C</span><input placeholder="선택" {...fieldProps('temp', temp, setTemp, 0, 100, true)} />{message('temp')}</label>
      </div>
      <section className="editor-section editor-profile" aria-labelledby={`${formId}-profile`}>
        <div className="editor-profile-heading">
          <h2 id={`${formId}-profile`}>추출 프로파일</h2>
          <div className="editor-profile-totals">
            <div><span aria-hidden="true">총 물량</span><output aria-label="총 물량">{formatNumber(guide.totalG)} g</output></div>
            <div><span aria-hidden="true">비율</span><output aria-label="브루잉 비율">{ratio}</output></div>
          </div>
        </div>
        <ProfilePreview guide={guide} />
        <div className="stage-grid stage-head" aria-hidden="true"><span>단계</span>{stageFields.map((f) => <span key={f.key}>{f.label} · {f.unit}</span>)}</div>
        <div ref={reorder.list} className="stage-list" data-reordering={!!reorder.drop || undefined}>
          {stages.map((stage, index) => {
            const label = stage.name.trim() || defaultStageName(index + 1)
            const actionLabel = `${label} 단계`
            const drop = reorder.drop
            const placement = drop && drop.target === index && drop.source !== index
              ? drop.source < index ? 'after' : 'before' : undefined
            return <div className="stage-grid" key={stage.key} data-dragged={drop?.source === index || undefined} data-drop={placement}>
              <IconButton icon="grip" className="stage-grip" label={`${actionLabel} 순서 이동`}
                aria-keyshortcuts="ArrowUp ArrowDown" title="끌거나 방향키로 순서 이동" {...reorder.handleProps(stage.key, index)} />
              <Button className="stage-name" aria-label={`${actionLabel} 설정`} aria-haspopup="dialog"
                title={`${label} 설정`} onClick={() => setMenu(stage.key)}>
                <span>{label}</span><Icon name="settings" />
              </Button>
              {stageFields.map(({ key, min, max, label: fieldLabel, unit }) => <label className="field" key={key}>
                <span className="sr-only">{label} {fieldLabel} ({unit})</span>
                <input {...fieldProps(`${stage.key}-${key}`, stage[key], (value) => {
                  updateStep(stage.key, { [key]: value })
                  if (key === 'waterG') issue(`${stage.key}-pourSec`, '')
                }, min, max)} />
                {message(`${stage.key}-${key}`)}
              </label>)}
            </div>
          })}
        </div>
        <div className="actions">
          <Button disabled={stages.length >= STEP_LIMIT} onClick={addStep}>+ 단계</Button>
        </div>
      </section>
      <section className="editor-section editor-reminders" aria-labelledby={`${formId}-reminders`}>
        <header>
          <div>
            <h2 id={`${formId}-reminders`}>리마인더</h2>
            {!!reminders.length && <span className="reminder-caption">추출 시작 기준</span>}
          </div>
          <Button disabled={reminders.length >= REMINDER_LIMIT} aria-label="리마인더 추가" onClick={addReminder}>+ 추가</Button>
        </header>
        {!!reminders.length && <div className="reminder-list">
          {reminders.map((reminder, index) => <div className="reminder-row" key={reminder.key}>
            <label className="field reminder-text">
              <span className="sr-only">리마인더 내용</span>
              <textarea rows={1} value={reminder.text} maxLength={REMINDER_TEXT_LIMIT} placeholder="내용"
                ref={(element) => {
                  if (element && newReminder.current === reminder.key) {
                    newReminder.current = undefined
                    element.focus()
                  }
                }}
                aria-invalid={!!issues[`${reminder.key}-text`]}
                aria-describedby={issues[`${reminder.key}-text`] ? `${formId}-${reminder.key}-text` : undefined}
                onChange={(event) => {
                  updateReminder(reminder.key, { text: event.target.value })
                  issue(`${reminder.key}-text`, '')
                }} />
              <span className="reminder-text-preview" aria-hidden="true">{reminder.text}</span>
              {message(`${reminder.key}-text`)}
            </label>
            <label className="field reminder-time">
              <span className="sr-only">리마인더 시각 (추출 시작 기준 초)</span>
              <span className="reminder-time-input">
                <input placeholder="시각" {...fieldProps(`${reminder.key}-atSec`, reminder.atSec, (atSec) => {
                  updateReminder(reminder.key, { atSec })
                }, 0, RECIPE_MAX_SECONDS)} />
                <span className="reminder-time-unit" aria-hidden="true">초</span>
              </span>
              {message(`${reminder.key}-atSec`)}
            </label>
            <IconButton icon="trash" tone="danger" label={`리마인더 ${index + 1} 삭제`} title="리마인더 삭제" aria-haspopup="dialog"
              onClick={() => setReminderToRemove(reminder)} />
          </div>)}
        </div>}
      </section>
      <label className="field editor-section editor-prep-note"><span>준비 메모</span>
        <textarea value={prepNote} maxLength={RECIPE_NOTES_LIMIT} rows={3} placeholder="예: C40 22클릭 · V60 · 아바카"
          onChange={(event) => setPrepNote(event.target.value)} />
      </label>
      {formError && <p role="alert" className="notice notice--error">{formError}</p>}
    </form>
    {current && <StageSettings key={current.key} step={current} fallbackName={defaultStageName(stageIndex + 1)}
      canRemove={stages.length > 1} apply={applyStage} close={() => setMenu(undefined)} onDirtyChange={setStageDirty}
      remove={() => { setStages(stages.toSpliced(stageIndex, 1)); setMenu(undefined); setFormError('') }} />}
    {reminderToRemove && <Sheet title="리마인더 삭제" description={reminderToRemove.text || undefined} close={() => setReminderToRemove(undefined)}
      footer={<ConfirmActions label="삭제" tone="danger" cancel={() => setReminderToRemove(undefined)} confirm={() => {
        setReminders((rows) => rows.filter((row) => row.key !== reminderToRemove.key))
        setReminderToRemove(undefined)
        setFormError('')
      }} />} />}
  </section>
}
