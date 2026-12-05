import { text } from '../../i18n'
import { RECIPE_MAX_SECONDS, type RecipeStage } from '../../core/recipe/recipe'

export type StepDraft = { type: 'step'; key: number; name: string; waterG: string; pourSec: string; waitSec: string }
export type ReminderDraft = { type: 'reminder'; key: number; text: string; atSec: string }
export type Stage = StepDraft | ReminderDraft
export type StageField = 'waterG' | 'pourSec' | 'waitSec'

export const NUMERIC_INPUT_LIMIT = 16
const numericDraftPattern = /^(?:[.,]?|(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d*)?)$/i

export function acceptsNumericDraft(value: string) {
  return value.length <= NUMERIC_INPUT_LIMIT && numericDraftPattern.test(value.trim())
}

export function numeric(value: string) {
  const trimmed = value.trim()
  return trimmed && numericDraftPattern.test(trimmed) ? Number(trimmed.replace(',', '.')) : NaN
}

export function numberIssue(value: string, min: number, max: number, optional = false) {
  if (value.trim() === '') return optional ? '' : text.enterValue
  const number = numeric(value)
  return Number.isFinite(number) && number >= min && number <= max ? '' : text.range(min, max)
}

export function stageValue(stage: Stage): RecipeStage {
  if (stage.type === 'reminder') return {
    type: 'reminder', text: stage.text.trim(),
    atSec: numeric(stage.atSec),
  }
  return {
    type: 'step', name: stage.name.trim() || undefined,
    waterG: numeric(stage.waterG), pourSec: numeric(stage.pourSec), waitSec: numeric(stage.waitSec),
  }
}

export function draftProfile(profile: RecipeStage[]) {
  const steps: StepDraft[] = []
  const reminders: ReminderDraft[] = []
  let elapsed = 0
  for (const [key, stage] of profile.entries()) {
    if (stage.type === 'reminder') {
      reminders.push({ type: 'reminder', key, text: stage.text, atSec: String(stage.atSec ?? Math.min(elapsed, RECIPE_MAX_SECONDS)) })
    } else {
      steps.push({
        type: 'step', key, name: stage.name ?? '', waterG: String(stage.waterG),
        pourSec: String(stage.pourSec), waitSec: String(stage.waitSec),
      })
      elapsed += stage.pourSec + stage.waitSec
    }
  }
  return { steps, reminders }
}
