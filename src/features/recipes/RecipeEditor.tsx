import { text } from '../../i18n'
import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { defaultStageName, deriveGuide, emptyRecipe, formatNumber, MIN_QUANTITY, RECIPE_MAX_SECONDS, RECIPE_NOTES_LIMIT, recipeSchema, REMINDER_LIMIT, REMINDER_TEXT_LIMIT, STAGE_NAME_LIMIT, STEP_LIMIT, stepIssue, type Recipe } from '../../core/recipe/recipe'
import { Field, FieldGroupErrors } from '../../ui/components/Field'
import { Notice } from '../../ui/components/Notice'
import { useValidationFocus } from '../../ui/components/useValidationFocus'
import { Icon } from '../../ui/components/Icon'
import { Button, IconButton } from '../../ui/components/Button'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Sheet } from '../../ui/components/Sheet'
import { ScreenHeader } from '../../ui/components/ScreenHeader'
import { formatTime } from '../../ui/graph/projection'
import { RecipeProfile } from './RecipeProfile'
import { acceptsNumericDraft, draftProfile, numberIssue, numeric, NUMERIC_INPUT_LIMIT, stageValue, type ReminderDraft, type StageField, type StepDraft } from './recipeDraft'
import { useStageReorder } from './useStageReorder'

const maxStepWater = 2000
const maxPourTime = 600
const stageFields: { key: StageField; label: string; unit: string; min: number; max: number }[] = [
  { key: 'waterG', label: text.water, unit: text.grams, min: 0, max: maxStepWater },
  { key: 'pourSec', label: text.pour, unit: text.second, min: 0, max: maxPourTime },
  { key: 'waitSec', label: text.wait, unit: text.second, min: 0, max: 600 },
]

function canEditFlow(waterG: string) {
  return !numberIssue(waterG, MIN_QUANTITY, maxStepWater)
}

function flowValue(stage: StepDraft) {
  const rate = numeric(stage.waterG) / numeric(stage.pourSec)
  return Number.isFinite(rate) && rate > 0 ? String(Number(rate.toPrecision(4))) : ''
}

function flowTime(waterG: string, value: string) {
  const time = numeric(waterG) / numeric(value)
  return time >= MIN_QUANTITY && time <= maxPourTime ? String(Number(time.toFixed(6))) : undefined
}

function flowIssue(waterG: string, value: string) {
  if (!value.trim()) return text.enterValue
  if (!(numeric(value) > 0)) return text.positiveValue
  return flowTime(waterG, value) === undefined ? text.pourTimeRange(MIN_QUANTITY, maxPourTime) : ''
}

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
  const [byFlow, setByFlow] = useState(false)
  const [focusedStageKey, setFocusedStageKey] = useState<number>()
  const [flowDrafts, setFlowDrafts] = useState<Partial<Record<number, string>>>({})
  const [reminders, setReminders] = useState(initialDraft.reminders)
  const [focusedReminderKey, setFocusedReminderKey] = useState<number>()
  const [reminderToRemove, setReminderToRemove] = useState<ReminderDraft>()
  const newReminder = useRef<number | undefined>(undefined)
  const [nextKey, setNextKey] = useState(initial.profile.length)
  const [stageToRemove, setStageToRemove] = useState<number>()
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const formId = useId()
  const focusValidation = useValidationFocus()
  const reorder = useStageReorder(moveStage)
  const { guide, firstInvalidStage, reminderKeys } = useMemo(() => {
    const firstInvalidStage = stages.findIndex((stage) => {
      const flow = flowDrafts[stage.key]
      return (flow !== undefined && !!flowIssue(stage.waterG, flow)) ||
        stageFields.some(({ key, min, max }) => !!numberIssue(stage[key], min, max)) ||
        !!stepIssue(numeric(stage.waterG), numeric(stage.pourSec))
    })
    const chartReminders = reminders.filter(({ text, atSec }) => text.trim() && !numberIssue(atSec, 0, RECIPE_MAX_SECONDS))
      .sort((a, b) => numeric(a.atSec) - numeric(b.atSec))
    return {
      guide: deriveGuide({
        profile: [
          ...stages.slice(0, firstInvalidStage < 0 ? stages.length : firstInvalidStage),
          ...chartReminders,
        ].map(stageValue),
      }),
      firstInvalidStage,
      reminderKeys: chartReminders.map(({ key }) => key),
    }
  }, [stages, reminders, flowDrafts])
  const ratio = !numberIssue(dose, MIN_QUANTITY, 500) && guide.totalG > 0 ? '1:' + formatNumber(guide.totalG / numeric(dose), 2) : '—'
  const focusedStage = stages.findIndex((stage) => stage.key === focusedStageKey)
  const chartStage = firstInvalidStage < 0 || focusedStage < firstInvalidStage ? focusedStage : -1
  const removalIndex = stages.findIndex((stage) => stage.key === stageToRemove)
  const invalidFlow = stages.some(({ key, waterG }) => flowDrafts[key] !== undefined && !!flowIssue(waterG, flowDrafts[key]))
  const dirty = invalidFlow ||
    name !== initial.name || dose !== String(initial.doseG) || temp !== (initial.waterTempC?.toString() ?? '') ||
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

  function groupError(key: string, label: string) {
    return { id: `${formId}-error-${key}`, label, error: issues[key] }
  }

  function numericInputProps(key: string, value: string, change: (value: string) => void, validate: (value: string) => string) {
    return {
      value, type: 'text', inputMode: 'decimal' as const,
      maxLength: NUMERIC_INPUT_LIMIT,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const next = event.currentTarget.value
        if (!acceptsNumericDraft(next)) return
        change(next)
        if (issues[key]) issue(key, '')
      },
      onBlur: () => issue(key, validate(value)),
    }
  }

  function fieldProps(key: string, value: string, change: (value: string) => void, min: number, max: number, optional = false) {
    return numericInputProps(key, value, change, (next) => numberIssue(next, min, max, optional))
  }

  function togglePourUnit() {
    setByFlow(!byFlow)
    setFlowDrafts({})
    setIssues((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.endsWith('-pourSec'))))
    setFormError('')
  }

  function updateFlow(stage: StepDraft, value: string) {
    setFlowDrafts((previous) => ({ ...previous, [stage.key]: value }))
    const time = flowTime(stage.waterG, value)
    if (time !== undefined) updateStep(stage.key, { pourSec: time })
  }

  function updateWater(stage: StepDraft, value: string) {
    setFlowDrafts((previous) => ({ ...previous, [stage.key]: undefined }))
    issue(`${stage.key}-pourSec`, '')
    updateStep(stage.key, { waterG: value })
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

  function removeStep() {
    if (removalIndex < 0 || stages.length <= 1) return
    const nextIndex = Math.min(removalIndex, stages.length - 2)
    setStages((rows) => rows.filter((row) => row.key !== stageToRemove))
    setStageToRemove(undefined)
    setFormError('')
    requestAnimationFrame(() => reorder.list.current?.querySelectorAll<HTMLButtonElement>('.stage-grip')[nextIndex]?.focus())
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const errors: Record<string, string> = {
      name: name.trim() ? '' : text.enterName,
      dose: numberIssue(dose, MIN_QUANTITY, 500),
      temp: numberIssue(temp, 0, 100, true),
    }
    for (const reminder of reminders) {
      errors[`${reminder.key}-text`] = reminder.text.trim() ? '' : text.enterReminder
      errors[`${reminder.key}-atSec`] = numberIssue(reminder.atSec, 0, RECIPE_MAX_SECONDS)
    }
    for (const stage of stages) {
      for (const { key, min, max } of stageFields) errors[`${stage.key}-${key}`] = numberIssue(stage[key], min, max)
      const waterKey = `${stage.key}-waterG`
      const pourKey = `${stage.key}-pourSec`
      if (!errors[waterKey] && !errors[pourKey]) {
        errors[pourKey] = stepIssue(numeric(stage.waterG), numeric(stage.pourSec))
      }
      if (byFlow && !canEditFlow(stage.waterG)) {
        if (errors[pourKey]) errors[waterKey] ||= text.checkWaterAndPour
        errors[pourKey] = ''
      }
      const draft = flowDrafts[stage.key]
      if (draft !== undefined) {
        errors[pourKey] = flowIssue(stage.waterG, draft) || errors[pourKey]
      }
    }
    setIssues(errors)
    if (Object.values(errors).some(Boolean)) {
      setFormError('')
      focusValidation(event.currentTarget)
      return
    }
    const result = recipeSchema.safeParse({
      version: initial.version, name, doseG: numeric(dose), waterTempC: temp.trim() ? numeric(temp) : undefined,
      profile: [...stages, ...reminders].map(stageValue), prepNote: prepNote.trim() || undefined,
    })
    if (!result.success) {
      setFormError(result.error.issues[0].message)
      focusValidation(event.currentTarget)
      return
    }
    const form = event.currentTarget
    setSaving(true)
    setFormError('')
    try { await save(result.data) }
    catch (error) {
      setFormError(error instanceof Error ? error.message : text.saveRecipeError)
      focusValidation(form)
    }
    finally { setSaving(false) }
  }

  return <section className="recipe-editor" aria-label={text.editRecipe}>
    <ScreenHeader title={source ? text.editRecipe : text.newRecipe} backLabel={text.backToRecipes} back={close} disabled={saving} sticky>
      <Button variant="primary" type="submit" form={formId} busy={saving}>{saving ? text.saving : text.save}</Button>
    </ScreenHeader>
    <form id={formId} noValidate onChange={() => { if (formError) setFormError('') }} onSubmit={(event) => void submit(event)}>
      {formError && <Notice tone="error" className="form-notice" data-form-error="" tabIndex={-1}>{formError}</Notice>}
      <Field label={text.recipeName} error={issues.name}>{(accessibility) =>
        <input {...accessibility} className="name-input" value={name} maxLength={100}
          onBlur={() => issue('name', name.trim() ? '' : text.enterName)}
          onChange={(event) => { setName(event.target.value); issue('name', '') }} />
      }</Field>
      <div className="editor-conditions">
        <Field label={text.dose} error={issues.dose}>{(accessibility) =>
          <input {...accessibility} {...fieldProps('dose', dose, setDose, MIN_QUANTITY, 500)} />
        }</Field>
        <Field label={text.temperature} error={issues.temp}>{(accessibility) =>
          <input {...accessibility} placeholder={text.optional} {...fieldProps('temp', temp, setTemp, 0, 100, true)} />
        }</Field>
      </div>
      <RecipeProfile guide={guide} ratio={ratio} complete={firstInvalidStage < 0} activeStep={chartStage}
        activeReminder={focusedReminderKey === undefined ? -1 : reminderKeys.indexOf(focusedReminderKey)}>
        <div className="stage-grid stage-head">
          <span aria-hidden="true">{text.start}</span>
          <div className="stage-cells">
            <span aria-hidden="true">{text.stage}</span>
            {stageFields.map(({ key, label, unit }) => key === 'pourSec'
              ? <Button key={key} variant="quiet" className="stage-unit-toggle" aria-label={text.editByFlow}
                  aria-pressed={byFlow} onClick={togglePourUnit}>
                  <span>{byFlow ? text.flow : label}</span>
                  <span className="stage-unit">{byFlow ? text.gramsPerSecond : unit}</span>
                </Button>
              : <span key={key} className="stage-metric-heading" aria-hidden="true">
                  <span>{label}</span><span className="stage-unit">{unit}</span>
                </span>)}
          </div>
        </div>
        <div ref={reorder.list} className="stage-list" data-reordering={!!reorder.drop || undefined}>
          {stages.map((stage, index) => {
            const name = stage.name.trim()
            const label = name || defaultStageName(index + 1)
            const start = firstInvalidStage < 0 || index < firstInvalidStage ? formatTime(guide.stepStarts[index], false) : '—'
            const fields = stageFields.map((field) => ({
              ...field,
              feedback: groupError(`${stage.key}-${field.key}`, field.key === 'pourSec' && byFlow ? text.flow : field.label),
            }))
            const drop = reorder.drop
            const placement = drop && drop.target === index && drop.source !== index
              ? drop.source < index ? 'after' : 'before' : undefined
            return <div className="stage-grid" key={stage.key} data-dragged={drop?.source === index || undefined} data-drop={placement}>
              <Button variant="icon" className="stage-grip" aria-label={text.reorderStep(label)}
                aria-describedby={`${formId}-start-${stage.key}`} aria-keyshortcuts="ArrowUp ArrowDown"
                onFocus={() => setFocusedStageKey(stage.key)} onBlur={() => setFocusedStageKey(undefined)}
                title={text.reorderHint} {...reorder.handleProps(stage.key, index)}>
                <span className="stage-start" id={`${formId}-start-${stage.key}`}>
                  <span className="sr-only">{text.stepStartTime(start)}</span><span aria-hidden="true">{start}</span>
                </span>
                <Icon name="grip" />
              </Button>
              <div className="stage-cells field-group" role="group" aria-label={label}
                onFocus={() => setFocusedStageKey(stage.key)}
                onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedStageKey(undefined) }}>
                <Field className="stage-name" label={text.stepName(index + 1)} hiddenLabel>
                  {(accessibility) => <input {...accessibility} value={stage.name} placeholder={defaultStageName(index + 1)}
                    maxLength={STAGE_NAME_LIMIT} onChange={(event) => updateStep(stage.key, { name: event.target.value })} />}
                </Field>
                {fields.map(({ key, min, max, label: fieldLabel, unit, feedback }) => {
                  const fieldKey = `${stage.key}-${key}`
                  if (key === 'pourSec' && byFlow) {
                    if (!canEditFlow(stage.waterG)) return <span key={key} className="stage-no-flow" aria-hidden="true">—</span>
                    const draft = flowDrafts[stage.key]
                    return <Field key={key} label={text.stepField(label, text.flow, text.gramsPerSecond)} hiddenLabel error={feedback.error} errorId={feedback.id}>
                      {(accessibility) => <input {...accessibility} {...numericInputProps(fieldKey, draft ?? flowValue(stage),
                        (value) => updateFlow(stage, value), (value) => draft === undefined ? '' : flowIssue(stage.waterG, value))} />}
                    </Field>
                  }
                  return <Field key={key} label={text.stepField(label, fieldLabel, unit)} hiddenLabel error={feedback.error} errorId={feedback.id}>
                    {(accessibility) => <input {...accessibility} {...fieldProps(fieldKey, stage[key], (value) => {
                      if (key === 'waterG') updateWater(stage, value)
                      else updateStep(stage.key, { [key]: value })
                    }, min, max)} />}
                  </Field>
                })}
                <FieldGroupErrors fields={fields.map(({ feedback }) => feedback)} />
              </div>
              <IconButton icon="close" tone="danger" label={text.namedDeleteStep(label)} title={text.deleteStep}
                disabled={stages.length <= 1} aria-haspopup="dialog" onClick={() => setStageToRemove(stage.key)} />
            </div>
          })}
        </div>
        <Button variant="quiet" className="editor-list-add" disabled={stages.length >= STEP_LIMIT} onClick={addStep}>{text.addStep}</Button>
      </RecipeProfile>
      <section className="screen-section editor-reminders" aria-labelledby={`${formId}-reminders`}>
        <header>
          <h2 id={`${formId}-reminders`}>{text.reminders}</h2>
          {!!reminders.length && <span className="reminder-caption">{text.fromStart}</span>}
        </header>
        {!!reminders.length && <div className="reminder-list">
          {reminders.map((reminder, index) => {
            const textError = groupError(`${reminder.key}-text`, text.content)
            const timeError = groupError(`${reminder.key}-atSec`, text.time)
            return <div className="reminder-row" key={reminder.key}>
              <div className="reminder-fields field-group" role="group" aria-label={text.reminderNumber(index + 1)}
                onFocus={() => setFocusedReminderKey(reminder.key)}
                onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedReminderKey(undefined) }}>
                <Field className="reminder-text" label={text.reminderText} hiddenLabel error={textError.error} errorId={textError.id}>
                  {(accessibility) => <>
                    <textarea {...accessibility} rows={1} value={reminder.text} maxLength={REMINDER_TEXT_LIMIT} placeholder={text.content}
                      ref={(element) => {
                        if (element && newReminder.current === reminder.key) {
                          newReminder.current = undefined
                          element.focus()
                        }
                      }}
                      onChange={(event) => {
                        updateReminder(reminder.key, { text: event.target.value })
                        issue(`${reminder.key}-text`, '')
                      }} />
                    <span className="reminder-text-preview" aria-hidden="true">{reminder.text}</span>
                  </>}
                </Field>
                <Field className="reminder-time" label={text.reminderTime} hiddenLabel error={timeError.error} errorId={timeError.id}>
                  {(accessibility) => <span className="field-with-unit">
                    <input {...accessibility} placeholder={text.time} {...fieldProps(`${reminder.key}-atSec`, reminder.atSec, (atSec) => {
                      updateReminder(reminder.key, { atSec })
                    }, 0, RECIPE_MAX_SECONDS)} />
                    <span className="field-unit" aria-hidden="true">{text.second}</span>
                  </span>}
                </Field>
                <FieldGroupErrors fields={[textError, timeError]} />
              </div>
              <IconButton icon="close" tone="danger" label={text.numberedDeleteReminder(index + 1)} title={text.deleteReminder} aria-haspopup="dialog"
                onClick={() => setReminderToRemove(reminder)} />
            </div>
          })}
        </div>}
        <Button variant="quiet" className="editor-list-add" disabled={reminders.length >= REMINDER_LIMIT}
          aria-label={text.addReminder} onClick={addReminder}>{text.addReminderButton}</Button>
      </section>
      <Field className="screen-section editor-prep-note" label={text.note}>{(accessibility) =>
        <textarea {...accessibility} value={prepNote} maxLength={RECIPE_NOTES_LIMIT} rows={3} placeholder={text.noteExample}
          onChange={(event) => setPrepNote(event.target.value)} />
      }</Field>
    </form>
    {removalIndex >= 0 && <Sheet title={text.deleteStep}
      description={stages[removalIndex].name.trim() || defaultStageName(removalIndex + 1)}
      close={() => setStageToRemove(undefined)}
      footer={<ConfirmActions label={text.delete} tone="danger" cancel={() => setStageToRemove(undefined)} confirm={removeStep} />} />}
    {reminderToRemove && <Sheet title={text.deleteReminder} description={reminderToRemove.text || undefined} close={() => setReminderToRemove(undefined)}
      footer={<ConfirmActions label={text.delete} tone="danger" cancel={() => setReminderToRemove(undefined)} confirm={() => {
        setReminders((rows) => rows.filter((row) => row.key !== reminderToRemove.key))
        setReminderToRemove(undefined)
        setFormError('')
      }} />} />}
  </section>
}
