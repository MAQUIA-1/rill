import { useState } from 'react'
import { deriveGuide, describeRecipe, type Recipe } from '../../core/recipe/recipe'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'
import { Icon } from '../../ui/components/Icon'

export function ImportRecipe({ recipe, problem, cancel, save }: {
  recipe?: Recipe
  problem?: string
  cancel: () => void
  save: (recipe: Recipe) => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  return <section aria-label="레시피 가져오기">
    <header className="screen-header">
      <div className="header-title"><button className="icon-button" aria-label="가져오기 취소" disabled={pending} onClick={cancel}><Icon name="back" /></button><h1>레시피 가져오기</h1></div>
    </header>
    {problem && <p className="notice" role="alert">{problem}</p>}
    {recipe && <>
      <h2 className="import-name">{recipe.name}</h2>
      <p className="muted">{describeRecipe(recipe)}</p>
      <ProfilePreview guide={deriveGuide(recipe)} />
      <div className="inline-actions">
        <button className="secondary" disabled={pending} onClick={cancel}>취소</button>
        <button className="primary" disabled={pending} onClick={async () => {
          setPending(true)
          setError('')
          try { await save(recipe) }
          catch (cause) { setError(cause instanceof Error ? cause.message : '레시피를 저장할 수 없습니다.') }
          finally { setPending(false) }
        }}>복사본 저장</button>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
    </>}
  </section>
}
