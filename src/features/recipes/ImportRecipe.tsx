import { text } from '../../i18n'
import { Notice } from '../../ui/components/Notice'
import { useState } from 'react'
import { deriveGuide, describeRecipe, formatNumber, type Recipe } from '../../core/recipe/recipe'
import { RecipeProfile } from './RecipeProfile'
import { Button } from '../../ui/components/Button'
import { ScreenHeader } from '../../ui/components/ScreenHeader'

export function ImportRecipe({ recipe, problem, cancel, save }: {
  recipe?: Recipe
  problem?: string
  cancel: () => void
  save: (recipe: Recipe) => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const guide = recipe && deriveGuide(recipe)

  async function saveCopy() {
    if (!recipe || pending) return
    setPending(true)
    setError('')
    try { await save(recipe) }
    catch (cause) { setError(cause instanceof Error ? cause.message : text.saveRecipeError) }
    finally { setPending(false) }
  }

  return <section className="recipe-import" aria-label={text.importRecipe}>
    <ScreenHeader title={text.importRecipe} backLabel={text.cancelImport} back={cancel} disabled={pending} sticky>
      {recipe && <Button variant="primary" busy={pending} onClick={() => void saveCopy()}>{pending ? text.saving : text.saveCopy}</Button>}
    </ScreenHeader>
    {problem && <Notice tone="error">{problem}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    {recipe && guide && <>
      <h2 className="import-name">{recipe.name}</h2>
      <p className="row-detail">{describeRecipe(recipe)}</p>
      <RecipeProfile guide={guide} />
      {!!guide.reminders.length && <section className="screen-section">
        <h2>{text.reminders}</h2>
        <ul className="import-reminders">
          {guide.reminders.map((reminder, index) => <li key={index}><span>{text.secondsLabel(formatNumber(reminder.sec, 3))}</span><span>{reminder.text}</span></li>)}
        </ul>
      </section>}
      {recipe.prepNote && <section className="screen-section">
        <h2>{text.note}</h2>
        <p className="import-note">{recipe.prepNote}</p>
      </section>}
    </>}
  </section>
}
