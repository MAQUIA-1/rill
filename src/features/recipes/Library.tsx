import { useRef, useState } from 'react'
import type { RecipeRow } from '../../storage/recipes'
import { deriveGuide, describeRecipe, type Recipe } from '../../core/recipe/recipe'
import { FILE_LIMIT, parseRecipeJSON } from '../../core/recipe/share'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Button, IconButton } from '../../ui/components/Button'
import { Icon } from '../../ui/components/Icon'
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
  }

  return <section aria-label="레시피 라이브러리">
    <ScreenHeader title="레시피" backLabel="브루잉으로 돌아가기" back={close}>
      <Button variant="primary" onClick={create}>새 레시피</Button>
    </ScreenHeader>
    <div className="recipe-list">
      <div className="recipe-row">
        <Button variant="row" className="recipe-row-main free-brew" aria-current={selectedId === undefined || undefined} onClick={() => select()}>
          <span>자유 추출</span><Icon name={selectedId === undefined ? 'check' : 'chevron'} />
        </Button>
      </div>
      {rows.map((row) => <div className="recipe-row" key={row.id}>
        <Button variant="row" className="recipe-row-main" aria-current={row.id === selectedId || undefined} onClick={() => select(row.id)}>
          <span><strong>{row.recipe.name}</strong><small>{describeRecipe(row.recipe)}</small></span>
          <ProfilePreview guide={deriveGuide(row.recipe)} mini />
          <Icon name={row.id === selectedId ? 'check' : 'chevron'} />
        </Button>
        <IconButton icon="more" label={`${row.recipe.name} 메뉴`} aria-haspopup="dialog"
          onClick={() => { setNotice(undefined); setMenu(row) }} />
      </div>)}
    </div>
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
    <p className="muted library-hint">브라우저 데이터를 지우면 레시피가 삭제될 수 있습니다. JSON으로 백업할 수 있습니다.</p>
    {!menu && notice && <p className={notice.error ? 'notice notice--error' : 'notice'} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
    {menu && <Sheet key={confirmingDelete ? 'delete' : 'menu'} title={confirmingDelete ? '레시피 삭제' : menu.recipe.name}
      description={confirmingDelete ? `‘${menu.recipe.name}’ 레시피를 이 기기에서 삭제합니다.` : undefined}
      dismissDisabled={pending}
      footer={confirmingDelete && <ConfirmActions label="삭제" tone="danger" pending={pending} cancel={cancelDelete} confirm={() => void run(() => remove(menu))} />}
      close={() => {
        if (confirmingDelete) cancelDelete()
        else if (!pending) setMenu(undefined)
      }}>
      {!confirmingDelete && <div className="menu-stack">
          <Button variant="row" disabled={pending} onClick={() => edit(menu)}>편집</Button>
          <Button variant="row" disabled={pending} onClick={() => void run(() => duplicate(menu))}>복제</Button>
          <Button variant="row" disabled={pending} onClick={() => void run(() => shareRecipe(menu.recipe))}>공유</Button>
          <Button variant="row" disabled={pending} onClick={() => { downloadRecipe(menu.recipe); setMenu(undefined) }}>JSON 내보내기</Button>
          <Button variant="row" tone="danger" disabled={pending} onClick={() => { setNotice(undefined); setConfirmingDelete(true) }}>삭제</Button>
        </div>}
      {notice && <p className="notice notice--error" role="alert">{notice.message}</p>}
    </Sheet>}
  </section>
}
