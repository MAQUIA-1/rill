import { text } from '../i18n'
import Dexie, { type EntityTable } from 'dexie'
import { z } from 'zod'
import { dailyRecipe, RECIPE_VERSION, recipeSchema, type Recipe } from '../core/recipe/recipe'
import { starterRecipes } from '../core/recipe/starterRecipes'
import { localizeBuiltInRecipe, migrateBuiltInRecipe } from './migrateBuiltInRecipes'

export type RecipeRow = { id: string; createdAt: number; updatedAt: number; recipe: Recipe }
type StoredRecipeRow = Omit<RecipeRow, 'recipe'> & { recipe: unknown }
export type Preferences = { id: 'app'; selectedId?: string; showGuide: boolean; detectPour?: boolean; starterRecipesAdded?: true }

const previousRecipe = z.object({
  version: z.literal(3), name: z.string(), doseG: z.number(), temperatureC: z.number().optional(), stages: z.array(z.unknown()),
  grind: z.string().optional(), dripper: z.string().optional(), filter: z.string().optional(), water: z.string().optional(), notes: z.string().optional(),
})

function upgradeRecipe(value: unknown): Recipe {
  const { name, doseG, temperatureC, stages, grind, dripper, filter, water, notes } = previousRecipe.parse(value)
  // Keep the legacy conversion stable so untouched examples still match the next upgrades.
  const preparation = [
    grind && `분쇄도: ${grind}`, dripper && `드리퍼: ${dripper}`,
    filter && `필터: ${filter}`, water && `사용한 물: ${water}`,
  ].filter(Boolean).join('\n')
  return recipeSchema.parse({
    version: RECIPE_VERSION, name, doseG, waterTempC: temperatureC, profile: stages,
    prepNote: [preparation, notes].filter(Boolean).join('\n\n') || undefined,
  })
}

class RillDatabase extends Dexie {
  recipes!: EntityTable<StoredRecipeRow, 'id'>
  preferences!: EntityTable<Preferences, 'id'>
  constructor() {
    super('rill')
    this.version(1).stores({ recipes: 'id,updatedAt', preferences: 'id' })
    this.version(2).upgrade((transaction) => transaction.table<StoredRecipeRow>('recipes').toCollection().modify((row) => {
      row.recipe = upgradeRecipe(row.recipe)
    }))
    this.version(3).upgrade(async (transaction) => {
      const recipes = transaction.table<StoredRecipeRow>('recipes')
      const preferences = transaction.table<Preferences>('preferences')
      const current = await preferences.get('app')
      let dailyId: string | undefined
      let removedSelection = false
      for (const row of await recipes.toArray()) {
        const migration = migrateBuiltInRecipe(row.recipe)
        if (!migration) continue
        if (migration.daily) dailyId ??= row.id
        if (migration.retired) {
          await recipes.delete(row.id)
          if (row.id === current?.selectedId) removedSelection = true
        } else if (migration.replacement) {
          await recipes.update(row.id, { recipe: migration.replacement })
        }
      }
      if (current && removedSelection) await preferences.put({ ...current, selectedId: dailyId })
    })
    this.version(4).upgrade((transaction) => transaction.table<StoredRecipeRow>('recipes').toCollection().modify((row) => {
      const recipe = localizeBuiltInRecipe(row.recipe)
      if (recipe) row.recipe = recipe
    }))
  }
}
const db = new RillDatabase()
export const defaultPreferences: Preferences = { id: 'app', showGuide: true }

export async function loadLibrary() {
  return db.transaction('rw', db.recipes, db.preferences, async () => {
    let preferences = await db.preferences.get('app')
    if (!preferences?.starterRecipesAdded) {
      const entries = await db.recipes.toArray()
      // Respect an existing empty library, including one whose starter recipes were deleted.
      if (!preferences || entries.length) {
        const names = new Set(entries.map(({ recipe }) => recipeSchema.parse(recipe).name))
        for (const recipe of starterRecipes) {
          if (!names.has(recipe.name)) await saveRecipe(recipe)
        }
      }
      if (!preferences) {
        const selected = entries[0] ?? await saveRecipe(dailyRecipe)
        preferences = { ...defaultPreferences, selectedId: selected.id }
      }
      preferences = { ...preferences, starterRecipesAdded: true }
      await db.preferences.put(preferences)
    }
    const stored = await db.recipes.orderBy('updatedAt').reverse().toArray()
    const rows = stored.map((row) => ({ ...row, recipe: recipeSchema.parse(row.recipe) }))
    return { rows, preferences }
  })
}

export async function saveRecipe(recipe: Recipe, id?: string) {
  const validated = recipeSchema.parse(recipe)
  return db.transaction('rw', db.recipes, async () => {
    const current = id ? await db.recipes.get(id) : undefined
    if (id && !current) throw new Error(text.recipeNotFound)
    const now = Date.now()
    const row = { id: current?.id ?? crypto.randomUUID(), createdAt: current?.createdAt ?? now, updatedAt: now, recipe: validated }
    await db.recipes.put(row)
    return row
  })
}

export function savePreferences(change: Partial<Omit<Preferences, 'id'>>) {
  return db.transaction('rw', db.preferences, async () => {
    const current = await db.preferences.get('app') ?? defaultPreferences
    await db.preferences.put({ ...current, ...change })
  })
}

export function removeRecipe(id: string) {
  return db.transaction('rw', db.recipes, db.preferences, async () => {
    await db.recipes.delete(id)
    const preferences = await db.preferences.get('app')
    if (preferences?.selectedId === id) await db.preferences.put({ ...preferences, selectedId: undefined })
  })
}
