import { RECIPE_VERSION, recipeSchema, type Recipe } from './recipe'

export const FILE_LIMIT = 64 * 1024
export const LINK_LIMIT = 4096
const prefix = `#recipe=v${RECIPE_VERSION}.`
const utf8 = new TextEncoder()

export function serializeRecipe(recipe: Recipe) {
  return JSON.stringify(recipeSchema.parse(recipe), null, 2)
}

export function parseRecipeJSON(json: string) {
  if (json.length > FILE_LIMIT || utf8.encode(json).length > FILE_LIMIT) {
    throw new Error('레시피 파일은 64 KiB 이하여야 합니다.')
  }
  let value: unknown
  try { value = JSON.parse(json) } catch { throw new Error('레시피 JSON을 읽을 수 없습니다.') }
  const parsed = recipeSchema.safeParse(value)
  if (!parsed.success) throw new Error('지원하는 레시피 형식이 아니거나 입력 범위를 벗어났습니다.')
  return parsed.data
}

export function recipeLink(base: string, recipe: Recipe) {
  const bytes = utf8.encode(JSON.stringify(recipeSchema.parse(recipe)))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const link = base.split('#')[0] + prefix + token
  return link.length <= LINK_LIMIT ? link : undefined
}

export function readRecipeFragment(hash: string) {
  if (hash.length > LINK_LIMIT || !hash.startsWith(prefix)) throw new Error('지원하지 않거나 너무 긴 레시피 링크입니다.')
  const token = hash.slice(prefix.length)
  if (!/^[A-Za-z0-9_-]+$/.test(token) || token.length % 4 === 1) throw new Error('레시피 링크가 손상되었습니다.')
  let json: string
  try {
    const binary = atob(token.replace(/-/g, '+').replace(/_/g, '/'))
    if (btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== token) throw new Error()
    json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))
  } catch {
    throw new Error('레시피 링크가 손상되었습니다.')
  }
  return parseRecipeJSON(json)
}
