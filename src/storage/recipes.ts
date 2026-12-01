import Dexie, { type EntityTable } from 'dexie'
import { dailyRecipe, recipeSchema, storedRecipeSchema, type Recipe } from '../core/recipe/recipe'

export type RecipeRow = { id: string; createdAt: number; updatedAt: number; recipe: Recipe }
type StoredRecipeRow = Omit<RecipeRow, 'recipe'> & { recipe: unknown }
export type Preferences = { id: 'app'; selectedId?: string; showGuide: boolean; detectPour?: boolean }
class RillDatabase extends Dexie {
  recipes!: EntityTable<StoredRecipeRow, 'id'>
  preferences!: EntityTable<Preferences, 'id'>
  constructor() {
    super('rill')
    this.version(1).stores({ recipes: 'id,updatedAt', preferences: 'id' })
  }
}
const db = new RillDatabase()
export const defaultPreferences: Preferences = { id: 'app', showGuide: true }

export async function loadLibrary() {
  return db.transaction('rw', db.recipes, db.preferences, async () => {
    let preferences = await db.preferences.get('app')
    if (!preferences) {
      const entries = await db.recipes.toArray()
      const selected = entries[0] ?? await saveRecipe(dailyRecipe)
      preferences = { ...defaultPreferences, selectedId: selected.id }
      await db.preferences.add(preferences)
    }
    const stored = await db.recipes.orderBy('updatedAt').reverse().toArray()
    const rows = stored.map((row) => ({ ...row, recipe: storedRecipeSchema.parse(row.recipe) }))
    return { rows, preferences }
  })
}

export async function saveRecipe(recipe: Recipe, id?: string) {
  const validated = recipeSchema.parse(recipe)
  return db.transaction('rw', db.recipes, async () => {
    const current = id ? await db.recipes.get(id) : undefined
    if (id && !current) throw new Error('저장할 레시피를 찾을 수 없습니다.')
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
