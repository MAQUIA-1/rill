import { useRef, useState } from 'react'
import type { RecipeRow } from '../../storage/recipes'
import { deriveGuide, describeRecipe, type Recipe } from '../../core/recipe/recipe'
import { FILE_LIMIT, parseRecipeJSON } from '../../core/recipe/share'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Icon } from '../../ui/components/Icon'
import { Sheet } from '../../ui/components/Sheet'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'
import { downloadRecipe, shareRecipe } from './shareActions'

export function Library({ rows, select, edit, create, restore, remove, duplicate, preview, close }: {
  rows: RecipeRow[]
  select: (id?: string) => void
  edit: (row: RecipeRow) => void
  create: () => void
  restore: () => Promise<void>
  remove: (row: RecipeRow) => Promise<void>
  duplicate: (row: RecipeRow) => Promise<void>
  preview: (recipe: Recipe) => void
  close: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState<RecipeRow>()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)

  async function run(action: () => Promise<string | void>) {
    setPending(true)
    setNotice('')
    try {
      setNotice(await action() ?? '')
      setConfirmingDelete(false)
      setMenu(undefined)
    }
    catch (error) { setNotice(error instanceof Error ? error.message : '레시피를 처리할 수 없습니다.') }
    finally { setPending(false) }
  }

  function cancelDelete() {
    if (pending) return
    setNotice('')
    setConfirmingDelete(false)
  }

  return <section aria-label="레시피 라이브러리">
    <header className="screen-header">
      <div className="header-title"><button className="icon-button" aria-label="브루잉으로 돌아가기" onClick={close}><Icon name="back" /></button><h1>레시피</h1></div>
      <button className="text-button" onClick={create}>새 레시피</button>
    </header>
    <button className="free-brew" onClick={() => select()}>자유 추출 <Icon name="chevron" /></button>
    <div className="recipe-list">
      {rows.map((row) => <div className="recipe-row" key={row.id}>
        <button className="recipe-row-main" onClick={() => select(row.id)}>
          <span><strong>{row.recipe.name}</strong><small>{describeRecipe(row.recipe)}</small></span>
          <ProfilePreview guide={deriveGuide(row.recipe)} mini />
        </button>
        <button className="icon-button" aria-label={`${row.recipe.name} 메뉴`} onClick={() => { setNotice(''); setMenu(row) }}><Icon name="more" /></button>
      </div>)}
    </div>
    <div className="library-footer">
      <button className="secondary" onClick={() => input.current?.click()}>JSON 가져오기</button>
      {!rows.length && <button className="text-button" disabled={pending} onClick={() => void run(restore)}>기본 레시피 추가</button>}
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setNotice('')
        try {
          if (file.size > FILE_LIMIT) throw new Error('레시피 파일은 64 KiB 이하여야 합니다.')
          preview(parseRecipeJSON(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())))
        } catch (error) { setNotice(error instanceof Error ? error.message : '파일을 읽을 수 없습니다.') }
      }} />
    </div>
    <p className="muted library-hint">브라우저 데이터를 지우면 레시피가 삭제될 수 있습니다. JSON으로 백업할 수 있습니다.</p>
    {!menu && notice && <p className="notice" role="status">{notice}</p>}
    {menu && <Sheet title={confirmingDelete ? '레시피 삭제' : menu.recipe.name}
      description={confirmingDelete ? `‘${menu.recipe.name}’ 레시피를 이 기기에서 삭제합니다.` : undefined}
      close={() => {
        if (confirmingDelete) cancelDelete()
        else if (!pending) setMenu(undefined)
      }}>
      {confirmingDelete
        ? <ConfirmActions label="삭제" pending={pending} cancel={cancelDelete} confirm={() => void run(() => remove(menu))} />
        : <div className="menu-stack">
          <button disabled={pending} onClick={() => edit(menu)}>편집</button>
          <button disabled={pending} onClick={() => void run(() => duplicate(menu))}>복제</button>
          <button disabled={pending} onClick={() => void run(() => shareRecipe(menu.recipe))}>공유</button>
          <button disabled={pending} onClick={() => { downloadRecipe(menu.recipe); setMenu(undefined) }}>JSON 내보내기</button>
          <button disabled={pending} onClick={() => { setNotice(''); setConfirmingDelete(true) }}>삭제</button>
        </div>}
      {notice && <p className="notice" role="alert">{notice}</p>}
    </Sheet>}
  </section>
}
