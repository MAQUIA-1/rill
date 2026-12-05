import { text } from '../../i18n'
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
    catch (error) { setNotice({ message: error instanceof Error ? error.message : text.recipeActionError, error: true }) }
    finally { setPending(false) }
  }

  function cancelDelete() {
    if (pending) return
    setNotice(undefined)
    setConfirmingDelete(false)
    requestAnimationFrame(() => deleteAction.current?.focus({ preventScroll: true }))
  }

  return <section className="recipe-library" aria-label={text.recipeLibrary}>
    <ScreenHeader title={text.recipes} backLabel={text.backToBrew} back={close} sticky>
      <Button variant="primary" onClick={create}>{text.newRecipe}</Button>
    </ScreenHeader>
    <ul className="menu-stack recipe-list">
      <li className="recipe-row">
        <Button variant="row" className="recipe-row-main" aria-current={selectedId === undefined || undefined} onClick={() => select()}>
          <strong className="row-copy">{text.freeBrew}</strong>
        </Button>
      </li>
      {rows.map((row) => <li className="recipe-row" key={row.id}>
        <Button variant="row" className="recipe-row-main" aria-current={row.id === selectedId || undefined} onClick={() => select(row.id)}>
          <span className="row-copy"><strong>{row.recipe.name}</strong><small className="row-detail">{describeRecipe(row.recipe)}</small></span>
          <ProfilePreview guide={deriveGuide(row.recipe)} mini />
        </Button>
        <IconButton icon="more" label={text.recipeMenu(row.recipe.name)} aria-haspopup="dialog"
          onClick={() => { setNotice(undefined); setMenu(row) }} />
      </li>)}
    </ul>
    <div className="actions library-footer">
      <Button onClick={() => input.current?.click()}>{text.importJson}</Button>
      {!rows.length && <Button variant="quiet" disabled={pending} onClick={() => void run(restore)}>{text.restoreRecipe}</Button>}
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setNotice(undefined)
        try {
          if (file.size > FILE_LIMIT) throw new Error(text.fileTooLarge)
          preview(parseRecipeJSON(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())))
        } catch (error) { setNotice({ message: error instanceof Error ? error.message : text.readFileError, error: true }) }
      }} />
    </div>
    <p className="row-detail library-hint">{text.libraryNote}</p>
    {!menu && notice && <Notice tone={notice.error ? 'error' : 'neutral'}>{notice.message}</Notice>}
    {menu && <Sheet title={confirmingDelete ? text.deleteRecipe : menu.recipe.name}
      description={confirmingDelete ? text.deleteRecipeDescription(menu.recipe.name) : describeRecipe(menu.recipe)}
      dismissDisabled={pending}
      footer={confirmingDelete && <ConfirmActions label={text.delete} tone="danger" pending={pending} cancel={cancelDelete} confirm={() => void run(() => remove(menu))} />}
      close={() => {
        if (confirmingDelete) cancelDelete()
        else if (!pending) setMenu(undefined)
      }}>
      {!confirmingDelete && <>
        <div className="menu-stack">
          <Button variant="row" disabled={pending} onClick={() => edit(menu)}>{text.edit}</Button>
          <Button variant="row" disabled={pending} onClick={() => void run(() => duplicate(menu))}>{text.duplicate}</Button>
          <Button variant="row" disabled={pending} onClick={() => void run(() => shareRecipe(menu.recipe))}>{text.share}</Button>
          <Button variant="row" disabled={pending} onClick={() => { downloadRecipe(menu.recipe); setMenu(undefined) }}>{text.exportJson}</Button>
        </div>
        <div className="menu-stack menu-divider">
          <Button ref={deleteAction} variant="row" tone="danger" disabled={pending}
            onClick={() => { setNotice(undefined); setConfirmingDelete(true) }}>{text.delete}</Button>
        </div>
      </>}
      {notice && <Notice tone="error">{notice.message}</Notice>}
    </Sheet>}
  </section>
}
