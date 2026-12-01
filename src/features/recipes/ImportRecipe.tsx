import { useState } from 'react'
import { deriveGuide, describeRecipe, type Recipe } from '../../core/recipe/recipe'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'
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
  return <section aria-label="레시피 가져오기">
    <ScreenHeader title="레시피 가져오기" backLabel="가져오기 취소" back={cancel} disabled={pending} />
    {problem && <p className="notice notice--error" role="alert">{problem}</p>}
    {recipe && <>
      <h2 className="import-name">{recipe.name}</h2>
      <p className="muted">{describeRecipe(recipe)}</p>
      <ProfilePreview guide={deriveGuide(recipe)} />
      <div className="actions actions--end">
        <Button disabled={pending} onClick={cancel}>취소</Button>
        <Button variant="primary" disabled={pending} onClick={async () => {
          setPending(true)
          setError('')
          try { await save(recipe) }
          catch (cause) { setError(cause instanceof Error ? cause.message : '레시피를 저장할 수 없습니다.') }
          finally { setPending(false) }
        }}>복사본 저장</Button>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
    </>}
  </section>
}
