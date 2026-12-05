import { recipeSchema, type Recipe } from '../core/recipe/recipe'
import { en as text } from '../i18n/en'

// Snapshots for the v3 database upgrade. Later changes to the bundled recipes must not affect matching.
const snapshots = [
  {
    version: 4, name: 'Daily brew', doseG: 15, waterTempC: 93,
    profile: [
      { type: 'step', name: '블룸', waterG: 40, pourSec: 8, waitSec: 32 },
      { type: 'step', name: 'P1', waterG: 100, pourSec: 20, waitSec: 20 },
      { type: 'step', name: 'P2', waterG: 100, pourSec: 20, waitSec: 60 },
    ],
    prepNote: '드리퍼: V60 02\n필터: Cafec Abaca\n사용한 물: 정수기 물',
  },
  {
    version: 4, name: '한 잔 · 1푸어', doseG: 12, waterTempC: 92,
    profile: [
      { type: 'step', name: '블룸', waterG: 36, pourSec: 8, waitSec: 30 },
      { type: 'step', name: 'P1', waterG: 156, pourSec: 32, waitSec: 55 },
    ],
  },
  {
    version: 4, name: '두 잔 · 3푸어', doseG: 25, waterTempC: 94,
    profile: [
      { type: 'step', name: '블룸', waterG: 70, pourSec: 14, waitSec: 31 },
      { type: 'step', name: 'P1', waterG: 110, pourSec: 22, waitSec: 18 },
      { type: 'step', name: 'P2', waterG: 110, pourSec: 22, waitSec: 18 },
      { type: 'step', name: 'P3', waterG: 110, pourSec: 22, waitSec: 70 },
    ],
  },
  {
    version: 4, name: '균등 3푸어', doseG: 15, waterTempC: 93,
    profile: [
      { type: 'step', name: '블룸', waterG: 45, pourSec: 9, waitSec: 31 },
      { type: 'step', name: 'P1', waterG: 65, pourSec: 15, waitSec: 15 },
      { type: 'step', name: 'P2', waterG: 65, pourSec: 15, waitSec: 15 },
      { type: 'step', name: 'P3', waterG: 65, pourSec: 15, waitSec: 55 },
    ],
  },
] satisfies Recipe[]

const knownExamples = new Set(snapshots.map((recipe) => JSON.stringify(recipeSchema.parse(recipe))))
const legacyStarterNames = new Map([
  [snapshots[0].name, text.dailyRecipe],
  [snapshots[1].name, text.singleStarter],
  [snapshots[2].name, text.doubleStarter],
])

export function localizeBuiltInRecipe(value: unknown): Recipe | undefined {
  const parsed = recipeSchema.safeParse(value)
  if (!parsed.success || !knownExamples.has(JSON.stringify(parsed.data))) return undefined
  const recipe = parsed.data
  const name = legacyStarterNames.get(recipe.name)
  const [bloom, ...pours] = recipe.profile
  if (!name || bloom?.type !== 'step') return undefined
  return {
    ...recipe,
    name,
    prepNote: recipe.prepNote ? text.dailyNote : undefined,
    profile: [{ ...bloom, name: text.bloom }, ...pours],
  }
}

function foldDrawdown(recipe: Recipe): Recipe {
  const drawdown = recipe.profile.at(-1)
  const lastPour = recipe.profile.at(-2)
  if (drawdown?.type !== 'step' || drawdown.name !== '배수' || drawdown.waterG !== 0 || drawdown.pourSec !== 0 ||
    lastPour?.type !== 'step' || lastPour.pourSec === 0 || lastPour.waitSec !== 0) return recipe
  return {
    ...recipe,
    profile: [...recipe.profile.slice(0, -2), { ...lastPour, waitSec: drawdown.waitSec }],
  }
}

export function migrateBuiltInRecipe(value: unknown) {
  const parsed = recipeSchema.safeParse(value)
  if (!parsed.success) return undefined
  const folded = foldDrawdown(parsed.data)
  if (!knownExamples.has(JSON.stringify(folded))) return undefined
  return {
    daily: folded.name === 'Daily brew',
    retired: folded.name === '균등 3푸어',
    replacement: parsed.data === folded ? undefined : folded,
  }
}
