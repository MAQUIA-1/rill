import { z } from 'zod'
import example from '../../../recipe.example.json'

export const MIN_QUANTITY = 0.001
export const RECIPE_VERSION = 4
// Keep enough room for the longest saved v3 memo and its four preparation fields.
export const RECIPE_NOTES_LIMIT = 4600
export const STAGE_NAME_LIMIT = 32
export const REMINDER_TEXT_LIMIT = 120
export const STEP_LIMIT = 41
export const REMINDER_LIMIT = 40
export const RECIPE_MAX_SECONDS = 3600
const waitTime = z.number().min(0).max(600)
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
  version: z.literal(RECIPE_VERSION),
  name: z.string().trim().min(1, '이름을 입력하세요.').max(100),
  doseG: z.number().min(MIN_QUANTITY).max(500),
  waterTempC: z.number().min(0).max(100).optional(),
  profile: z.array(stageSchema).min(1).max(STEP_LIMIT + REMINDER_LIMIT),
  prepNote: z.string().trim().max(RECIPE_NOTES_LIMIT).optional(),
}).superRefine(({ profile }, context) => {
  const reject = (message: string, path: (string | number)[] = ['profile']) => context.addIssue({ code: 'custom', path, message })
  const steps = profile.filter((item) => item.type === 'step')
  if (steps.length > STEP_LIMIT || profile.length - steps.length > REMINDER_LIMIT) reject('단계 또는 리마인더 개수 제한을 초과했습니다.')
  if (!steps.some((item) => item.waterG >= MIN_QUANTITY)) reject('물을 붓는 단계를 하나 이상 추가하세요.')
  profile.forEach((item, index) => {
    if (item.type !== 'step') return
    const issue = stepIssue(item.waterG, item.pourSec)
    if (issue) reject(issue, ['profile', index])
  })
  const total = steps.reduce((sum, item) => sum + item.waterG, 0)
  const seconds = steps.reduce((sum, item) => sum + item.waitSec + item.pourSec, 0)
  if (total > 10000 || seconds > RECIPE_MAX_SECONDS) reject('총 물량은 10,000 g, 가이드 시간은 60분 이하여야 합니다.')
})

export type Recipe = z.infer<typeof recipeSchema>
export type RecipeStage = Recipe['profile'][number]
export const dailyRecipe = recipeSchema.parse(example)
export const emptyRecipe: Recipe = { version: RECIPE_VERSION, name: '', doseG: 15, profile: [{ type: 'step', waterG: 100, pourSec: 20, waitSec: 0 }] }
export const defaultStageName = (number: number) => `단계 ${number}`

export interface GuidePoint { sec: number; weightG: number }
export interface Phase { start: number; end: number; label: string; flowGps: number }
export interface GuideReminder { sec: number; text: string }
export interface Guide {
  points: GuidePoint[]
  pours: GuidePoint[]
  stepStarts: number[]
  phases: Phase[]
  reminders: GuideReminder[]
  totalG: number
  duration: number
}

export function deriveGuide(recipe: Pick<Recipe, 'profile'>): Guide {
  const points: GuidePoint[] = [{ sec: 0, weightG: 0 }]
  const pours: GuidePoint[] = []
  const stepStarts: number[] = []
  const phases: Phase[] = []
  const reminders: GuideReminder[] = []
  let sec = 0
  let weightG = 0
  let stepNumber = 0
  for (const item of recipe.profile) {
    if (item.type === 'reminder') {
      reminders.push({ sec: item.atSec ?? sec, text: item.text })
      continue
    }
    stepStarts.push(sec)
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
  return { points, pours, stepStarts, phases, reminders, totalG: weightG, duration: sec }
}

export const guideTimelineEnd = (guide: Guide) => Math.max(guide.duration, guide.reminders.at(-1)?.sec ?? 0)

export const formatNumber = (value: number, places = 1) => String(Number(value.toFixed(places)))

export function describeRecipe(recipe: Recipe) {
  const ratio = deriveGuide(recipe).totalG / recipe.doseG
  return [`${formatNumber(recipe.doseG)} g`, `1:${formatNumber(ratio, 2)}`, recipe.waterTempC === undefined ? '' : `${recipe.waterTempC}°C`]
    .filter(Boolean).join('　·　')
}
