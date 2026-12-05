import { useState } from 'react'
import { deriveGuide, describeRecipe, formatNumber, type Recipe } from '../../core/recipe/recipe'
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
  const guide = recipe && deriveGuide(recipe)

  async function saveCopy() {
    if (!recipe || pending) return
    setPending(true)
    setError('')
    try { await save(recipe) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '레시피를 저장할 수 없습니다.') }
    finally { setPending(false) }
  }

  return <section className="recipe-import" aria-label="레시피 가져오기">
    <ScreenHeader title="레시피 가져오기" backLabel="가져오기 취소" back={cancel} disabled={pending}>
      {recipe && <Button variant="primary" disabled={pending} onClick={() => void saveCopy()}>복사본 저장</Button>}
    </ScreenHeader>
    {problem && <p className="notice notice--error" role="alert">{problem}</p>}
    {error && <p className="notice notice--error" role="alert">{error}</p>}
    {recipe && guide && <>
      <h2 className="import-name">{recipe.name}</h2>
      <p className="muted">{describeRecipe(recipe)}</p>
      <section className="editor-section editor-profile">
        <div className="editor-profile-heading">
          <h2>추출 프로파일</h2>
          <p className="import-total"><span>총 물량</span> {formatNumber(guide.totalG)} g</p>
        </div>
        <ProfilePreview guide={guide} />
      </section>
      {!!guide.reminders.length && <section className="editor-section">
        <h2>리마인더</h2>
        <ul className="import-reminders">
          {guide.reminders.map(({ sec, text }, index) => <li key={index}><span>{formatNumber(sec, 3)}초</span><span>{text}</span></li>)}
        </ul>
      </section>}
      {recipe.prepNote && <section className="editor-section">
        <h2>준비 메모</h2>
        <p className="import-note">{recipe.prepNote}</p>
      </section>}
    </>}
  </section>
}
