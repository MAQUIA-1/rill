import { z } from 'zod'
import example from '../../../recipe.example.json'

const optionalText = (max: number) => z.string().trim().max(max).optional()
export const MIN_QUANTITY = 0.001
export const STAGE_NAME_LIMIT = 32
export const REMINDER_TEXT_LIMIT = 120
export const STEP_LIMIT = 41
export const REMINDER_LIMIT = 40
export const RECIPE_MAX_SECONDS = 3600
const waitTime = z.number().min(0).max(600)
const recipeFields = {
  name: z.string().trim().min(1, '이름을 입력하세요.').max(100),
  doseG: z.number().min(MIN_QUANTITY).max(500),
  temperatureC: z.number().min(0).max(100).optional(),
  grind: optionalText(120),
  dripper: optionalText(120),
  filter: optionalText(120),
  water: optionalText(120),
  notes: optionalText(4000),
}
const stageName = z.string().trim().min(1).max(STAGE_NAME_LIMIT).optional()
const stageSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('step'), name: stageName, waterG: z.number().min(0).max(2000),
    pourSec: waitTime, waitSec: waitTime,
  }),
  z.strictObject({
    type: z.literal('reminder'),
    text: z.string().trim().min(1, '리마인더 내용을 입력하세요.').max(REMINDER_TEXT_LIMIT),
    atSec: z.number().min(0).max(RECIPE_MAX_SECONDS).optional(),
  }),
])

export function stepIssue(waterG: number, pourSec: number) {
  if (waterG === 0 && pourSec === 0) return ''
  if (waterG < MIN_QUANTITY || pourSec < MIN_QUANTITY) return '물을 붓는 단계는 물량과 붓는 시간이 모두 0보다 커야 합니다.'
  return ''
}

export const recipeSchema = z.strictObject({
  ...recipeFields,
  version: z.literal(3),
  stages: z.array(stageSchema).min(1).max(STEP_LIMIT + REMINDER_LIMIT),
}).superRefine(({ stages }, context) => {
  const reject = (message: string, path: (string | number)[] = ['stages']) => context.addIssue({ code: 'custom', path, message })
  const steps = stages.filter((item) => item.type === 'step')
  if (steps.length > STEP_LIMIT || stages.length - steps.length > REMINDER_LIMIT) reject('단계 또는 리마인더 개수 제한을 초과했습니다.')
  if (!steps.some((item) => item.waterG >= MIN_QUANTITY)) reject('물을 붓는 단계를 하나 이상 추가하세요.')
  stages.forEach((item, index) => {
    if (item.type !== 'step') return
    const issue = stepIssue(item.waterG, item.pourSec)
    if (issue) reject(issue, ['stages', index])
  })
  const total = steps.reduce((sum, item) => sum + item.waterG, 0)
  const seconds = steps.reduce((sum, item) => sum + item.waitSec + item.pourSec, 0)
  if (total > 10000 || seconds > RECIPE_MAX_SECONDS) reject('총 물량은 10,000 g, 가이드 시간은 60분 이하여야 합니다.')
})

const legacyPour = {
  type: z.enum(['bloom', 'pour']),
  waterG: z.number().min(MIN_QUANTITY).max(2000),
  pourSec: z.number().min(MIN_QUANTITY).max(600),
  waitSec: waitTime,
}
const legacySchema = z.discriminatedUnion('version', [
  z.strictObject({
    ...recipeFields, version: z.literal(1),
    stages: z.array(z.strictObject(legacyPour)).min(1).max(40), drawdownGuideSec: waitTime.optional(),
  }),
  z.strictObject({
    ...recipeFields, version: z.literal(2),
    stages: z.array(z.discriminatedUnion('type', [
      z.strictObject({ ...legacyPour, name: stageName }),
      z.strictObject({ type: z.literal('drawdown'), name: stageName, waitSec: waitTime }),
    ])).min(1).max(41),
  }),
])

export const storedRecipeSchema = z.union([
  recipeSchema,
  legacySchema.transform((legacy): Recipe => {
    const { stages, ...fields } = legacy
    let pourNumber = 0
    const steps: RecipeStage[] = stages.map((item) => {
      const name = 'name' in item ? item.name : undefined
      if (item.type === 'drawdown') return { type: 'step', name: name ?? '배수', waterG: 0, pourSec: 0, waitSec: item.waitSec }
      const fallback = item.type === 'bloom' ? '블룸' : `P${++pourNumber}`
      return { type: 'step', name: name ?? fallback, waterG: item.waterG, pourSec: item.pourSec, waitSec: item.waitSec }
    })
    if ('drawdownGuideSec' in fields && fields.drawdownGuideSec) {
      steps.push({ type: 'step', name: '배수', waterG: 0, pourSec: 0, waitSec: fields.drawdownGuideSec })
    }
    if ('drawdownGuideSec' in fields) delete fields.drawdownGuideSec
    return { ...fields, version: 3, stages: steps }
  }).pipe(recipeSchema),
])

export type Recipe = z.infer<typeof recipeSchema>
export type RecipeStage = Recipe['stages'][number]
export const dailyRecipe = recipeSchema.parse(example)
export const emptyRecipe: Recipe = { version: 3, name: '', doseG: 15, stages: [{ type: 'step', waterG: 100, pourSec: 20, waitSec: 0 }] }
export const defaultStageName = (number: number) => `단계 ${number}`

export interface GuidePoint { sec: number; weightG: number }
export interface Phase { start: number; end: number; label: string; flowGps: number }
export interface GuideReminder { sec: number; text: string }
export interface Guide {
  points: GuidePoint[]
  pours: GuidePoint[]
  phases: Phase[]
  reminders: GuideReminder[]
  totalG: number
  duration: number
}

export function deriveGuide(recipe: Pick<Recipe, 'stages'>): Guide {
  const points: GuidePoint[] = [{ sec: 0, weightG: 0 }]
  const pours: GuidePoint[] = []
  const phases: Phase[] = []
  const reminders: GuideReminder[] = []
  let sec = 0
  let weightG = 0
  let stepNumber = 0
  for (const item of recipe.stages) {
    if (item.type === 'reminder') {
      reminders.push({ sec: item.atSec ?? sec, text: item.text })
      continue
    }
    stepNumber++
    const label = item.name ?? defaultStageName(stepNumber)
    if (item.pourSec > 0) {
      const end = sec + item.pourSec
      weightG += item.waterG
      const point = { sec: end, weightG }
      points.push(point)
      pours.push(point)
      phases.push({ start: sec, end, label, flowGps: item.waterG / item.pourSec })
      sec = end
    }
    if (item.waitSec > 0) {
      const end = sec + item.waitSec
      phases.push({ start: sec, end, label: item.pourSec > 0 ? '대기' : label, flowGps: 0 })
      points.push({ sec: end, weightG })
      sec = end
    }
  }
  reminders.sort((a, b) => a.sec - b.sec)
  return { points, pours, phases, reminders, totalG: weightG, duration: sec }
}

export const guideTimelineEnd = (guide: Guide) => Math.max(guide.duration, guide.reminders.at(-1)?.sec ?? 0)

export const formatNumber = (value: number, places = 1) => String(Number(value.toFixed(places)))

export function describeRecipe(recipe: Recipe) {
  const ratio = deriveGuide(recipe).totalG / recipe.doseG
  return [`${formatNumber(recipe.doseG)} g`, `1:${formatNumber(ratio, 2)}`, recipe.temperatureC === undefined ? '' : `${recipe.temperatureC}°C`]
    .filter(Boolean).join('　·　')
}
