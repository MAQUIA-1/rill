import { Notice } from '../../ui/components/Notice'
import { useRef, useState } from 'react'
import type { RecipeRow } from '../../storage/recipes'
import { deriveGuide, describeRecipe, type Recipe } from '../../core/recipe/recipe'
import { FILE_LIMIT, parseRecipeJSON } from '../../core/recipe/share'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Button, IconButton } from '../../ui/components/Button'
import { ScreenHeader } from '../../ui/components/ScreenHeader'
import { Sheet } from '../../ui/components/Sheet'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'
import { downloadRecipe, shareRecipe } from './shareActions'

export function Library({ rows, selectedId, select, edit, create, restore, remove, duplicate, preview, close }: {
  rows: RecipeRow[]
  selectedId?: string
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
  const deleteAction = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState<RecipeRow>()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>()
  const [pending, setPending] = useState(false)

  async function run(action: () => Promise<string | void>) {
    setPending(true)
    setNotice(undefined)
    try {
      const message = await action()
      if (message) setNotice({ message })
      setConfirmingDelete(false)
      setMenu(undefined)
    }
    catch (error) { setNotice({ message: error instanceof Error ? error.message : '레시피를 처리할 수 없습니다.', error: true }) }
    finally { setPending(false) }
  }

  function cancelDelete() {
    if (pending) return
    setNotice(undefined)
    setConfirmingDelete(false)
    requestAnimationFrame(() => deleteAction.current?.focus({ preventScroll: true }))
  }

  return <section className="recipe-library" aria-label="레시피 라이브러리">
    <ScreenHeader title="레시피" backLabel="브루잉으로 돌아가기" back={close} sticky>
      <Button variant="primary" onClick={create}>새 레시피</Button>
    </ScreenHeader>
    <ul className="menu-stack recipe-list">
      <li className="recipe-row">
        <Button variant="row" className="recipe-row-main" aria-current={selectedId === undefined || undefined} onClick={() => select()}>
          <strong className="row-copy">자유 추출</strong>
        </Button>
      </li>
      {rows.map((row) => <li className="recipe-row" key={row.id}>
        <Button variant="row" className="recipe-row-main" aria-current={row.id === selectedId || undefined} onClick={() => select(row.id)}>
          <span className="row-copy"><strong>{row.recipe.name}</strong><small className="row-detail">{describeRecipe(row.recipe)}</small></span>
          <ProfilePreview guide={deriveGuide(row.recipe)} mini />
        </Button>
        <IconButton icon="more" label={`${row.recipe.name} 메뉴`} aria-haspopup="dialog"
          onClick={() => { setNotice(undefined); setMenu(row) }} />
      </li>)}
    </ul>
    <div className="actions library-footer">
      <Button onClick={() => input.current?.click()}>JSON 가져오기</Button>
      {!rows.length && <Button variant="quiet" disabled={pending} onClick={() => void run(restore)}>기본 레시피 추가</Button>}
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setNotice(undefined)
        try {
          if (file.size > FILE_LIMIT) throw new Error('레시피 파일은 64 KiB 이하여야 합니다.')
          preview(parseRecipeJSON(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())))
        } catch (error) { setNotice({ message: error instanceof Error ? error.message : '파일을 읽을 수 없습니다.', error: true }) }
      }} />
    </div>
    <p className="row-detail library-hint">레시피는 이 기기에 저장됩니다. JSON으로 백업할 수 있어요.</p>
    {!menu && notice && <Notice tone={notice.error ? 'error' : 'neutral'}>{notice.message}</Notice>}
    {menu && <Sheet title={confirmingDelete ? '레시피 삭제' : menu.recipe.name}
      description={confirmingDelete ? `‘${menu.recipe.name}’ 레시피를 이 기기에서 삭제합니다.` : describeRecipe(menu.recipe)}
      dismissDisabled={pending}
      footer={confirmingDelete && <ConfirmActions label="삭제" tone="danger" pending={pending} cancel={cancelDelete} confirm={() => void run(() => remove(menu))} />}
      close={() => {
        if (confirmingDelete) cancelDelete()
        else if (!pending) setMenu(undefined)
      }}>
      {!confirmingDelete && <>
        <div className="menu-stack">
          <Button variant="row" disabled={pending} onClick={() => edit(menu)}>편집</Button>
          <Button variant="row" disabled={pending} onClick={() => void run(() => duplicate(menu))}>복제</Button>
          <Button variant="row" disabled={pending} onClick={() => void run(() => shareRecipe(menu.recipe))}>공유</Button>
          <Button variant="row" disabled={pending} onClick={() => { downloadRecipe(menu.recipe); setMenu(undefined) }}>JSON 내보내기</Button>
        </div>
        <div className="menu-stack menu-divider">
          <Button ref={deleteAction} variant="row" tone="danger" disabled={pending}
            onClick={() => { setNotice(undefined); setConfirmingDelete(true) }}>삭제</Button>
        </div>
      </>}
      {notice && <Notice tone="error">{notice.message}</Notice>}
    </Sheet>}
  </section>
}
