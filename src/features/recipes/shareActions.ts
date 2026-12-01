import { recipeLink, serializeRecipe } from '../../core/recipe/share'
import type { Recipe } from '../../core/recipe/recipe'

// Strip filesystem separators and control characters from the suggested filename.
// eslint-disable-next-line no-control-regex
const filename = (recipe: Recipe) => (recipe.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 100) || 'recipe') + '.json'

export function downloadRecipe(recipe: Recipe) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([serializeRecipe(recipe)], { type: 'application/json' }))
  link.href = url
  link.download = filename(recipe)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function shareRecipe(recipe: Recipe) {
  const url = recipeLink(new URL(import.meta.env.BASE_URL, location.href).href, recipe)
  const file = new File([serializeRecipe(recipe)], filename(recipe), { type: 'application/json' })
  if (navigator.share && (url || navigator.canShare?.({ files: [file] }))) {
    try {
      await navigator.share(url ? { title: recipe.name, url } : { files: [file] })
      return ''
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return ''
    }
  }
  if (url && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(url)
      return '공유 링크를 복사했습니다.'
    } catch {
      // Offer the portable JSON file if clipboard permission is unavailable.
    }
  }
  downloadRecipe(recipe)
  return '레시피 JSON을 내보냈습니다.'
}
