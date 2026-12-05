import { text } from '../i18n'
import { Notice } from '../ui/components/Notice'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BrewEngine, sessionActive } from '../core/brew/engine'
import { TimemoreDriver } from '../core/scale/drivers/timemore'
import { MockDriver } from '../core/scale/drivers/mock'
import { dailyRecipe, type Recipe } from '../core/recipe/recipe'
import { readRecipeFragment } from '../core/recipe/share'
import { BrewView } from '../features/brew/BrewView'
import { ImportRecipe } from '../features/recipes/ImportRecipe'
import { Library } from '../features/recipes/Library'
import { RecipeEditor } from '../features/recipes/RecipeEditor'
import { bluetoothAvailable } from '../features/settings/ScaleConnection'
import { UpdatePrompt } from '../pwa/UpdatePrompt'
import { useWakeLock } from '../pwa/useWakeLock'
import { defaultPreferences, loadLibrary, removeRecipe, savePreferences, saveRecipe, type RecipeRow } from '../storage/recipes'
import { ConfirmActions } from '../ui/components/ConfirmActions'
import { Sheet } from '../ui/components/Sheet'
import { useAppRoute } from './useAppRoute'

const message = (error: unknown) => error instanceof Error ? error.message : text.storageUnavailable

export function App() {
  const [engine] = useState(() => new BrewEngine())
  const [mock] = useState(() => new MockDriver())
  const [timemore] = useState(() => new TimemoreDriver())
  const [rows, setRows] = useState<RecipeRow[]>([])
  const [prefs, setPrefs] = useState(defaultPreferences)
  const [loading, setLoading] = useState(true)
  const [storageError, setStorageError] = useState('')
  const [fileImport, setFileImport] = useState<Recipe>()
  const libraryScroll = useRef(0)
  const route = useAppRoute()
  const { hash, navigate } = route
  const stage = useSyncExternalStore(engine.subscribe, () => engine.snapshot().stage)
  const active = sessionActive(stage)
  const finished = stage === 'finished'
  const selected = rows.find((row) => row.id === prefs.selectedId)?.recipe
  const linkImport = useMemo(() => {
    if (!hash.startsWith('#recipe=')) return
    try { return { recipe: readRecipeFragment(hash) } }
    catch (error) { return { problem: message(error) } }
  }, [hash])
  useWakeLock(active)
  useEffect(() => {
    if (!bluetoothAvailable()) engine.unavailable({ kind: 'unsupported' })
    const dispose = (event: PageTransitionEvent) => { if (!event.persisted) engine.dispose() }
    window.addEventListener('pagehide', dispose)
    return () => { window.removeEventListener('pagehide', dispose); engine.dispose() }
  }, [engine])

  useEffect(() => {
    let cancelled = false
    void loadLibrary().then(({ rows, preferences }) => {
      if (!cancelled) { setRows(rows); setPrefs(preferences) }
    }).catch((error: unknown) => {
      if (!cancelled) setStorageError(message(error))
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [])

  async function connect(kind: 'mock' | 'timemore') {
    const driver = kind === 'mock' ? mock : timemore
    if (engine.currentDriver !== driver) {
      await engine.useDriver(driver)
      if (engine.currentDriver !== driver) {
        const { scale, stage } = engine.snapshot()
        throw new Error(sessionActive(stage) ? text.scaleSwitchBlocked
          : scale.kind === 'connecting' ? text.alreadyConnecting : text.disconnectBeforeSwitching)
      }
    } else {
      if (engine.snapshot().scale.kind === 'stale') await driver.disconnect()
      await driver.connect()
    }
  }

  async function disconnectScale() {
    const driver = engine.currentDriver
    if (driver === timemore) {
      await timemore.disconnect({ forgetDevice: !sessionActive(engine.snapshot().stage) })
    } else {
      await driver?.disconnect()
    }
  }

  function preference(change: Partial<typeof prefs>) {
    setPrefs((previous) => ({ ...previous, ...change }))
    if (!storageError) void savePreferences(change).catch((error: unknown) => setStorageError(message(error)))
  }

  async function persist(recipe: Recipe, id?: string) {
    const saved = await saveRecipe(recipe, id)
    setRows((current) => [saved, ...current.filter((row) => row.id !== saved.id)])
  }

  const library = hash === '#/recipes'
  const editor = hash.startsWith('#/recipes/')
  const editing = editor ? rows.find((row) => hash === `#/recipes/${row.id}`) : undefined
  const creating = hash === '#/recipes/new'
  const importing = linkImport ?? (hash === '#/import' && fileImport ? { recipe: fileImport } : undefined)
  const managementRoute = !active && (library || editor || importing || hash === '#/import') ? hash : undefined
  useLayoutEffect(() => {
    if (managementRoute !== undefined) window.scrollTo(0, managementRoute === '#/recipes' ? libraryScroll.current : 0)
  }, [managementRoute])

  function fromLibrary(destination: string) {
    libraryScroll.current = window.scrollY
    navigate(destination)
  }

  function cancelImport() {
    setFileImport(undefined)
    navigate('#/recipes')
  }

  return <main className="app-shell">
    {storageError && <Notice tone="error">{text.storageErrorDetails(storageError)}</Notice>}
    {!active && importing
      ? <ImportRecipe key={hash} {...importing} cancel={cancelImport} save={async (recipe) => {
        if (loading) throw new Error(text.loadingStorage)
        await persist(recipe)
        cancelImport()
      }} />
      : !active && (library || editor || hash === '#/import')
        ? editor && (creating || editing)
          ? <RecipeEditor key={hash} source={editing?.recipe} onDirtyChange={route.setDirty} close={() => navigate('#/recipes')} save={async (recipe) => {
            await persist(recipe, editing?.id)
            route.go('#/recipes')
          }} />
          : <Library rows={rows} selectedId={selected ? prefs.selectedId : undefined} select={(selectedId) => { preference({ selectedId }); navigate('#/') }} close={() => navigate('#/')}
            edit={(row) => fromLibrary(`#/recipes/${row.id}`)} create={() => fromLibrary('#/recipes/new')}
            restore={async () => { await persist(dailyRecipe) }}
            remove={async (row) => {
              await removeRecipe(row.id)
              setRows((current) => current.filter((item) => item.id !== row.id))
              setPrefs((current) => current.selectedId === row.id ? { ...current, selectedId: undefined } : current)
            }}
            duplicate={(row) => persist({ ...row.recipe, name: text.recipeCopyName(row.recipe.name) })}
            preview={(recipe) => { setFileImport(recipe); fromLibrary('#/import') }} />
        : <BrewView engine={engine} selected={selected} showGuide={prefs.showGuide} setGuide={(showGuide) => preference({ showGuide })}
          detectPour={prefs.detectPour ?? true} setDetectPour={(detectPour) => preference({ detectPour })}
          openLibrary={() => { libraryScroll.current = 0; navigate('#/recipes') }}
          connect={connect} disconnect={disconnectScale} />}
    {route.destination && <Sheet title={text.leaveEditor} description={text.unsavedChanges} close={route.keepEditing}
      footer={<ConfirmActions label={text.discard} tone="danger" cancel={route.keepEditing} confirm={route.discardDraft} />} />}
    <UpdatePrompt engine={engine} active={active} finished={finished} editing={route.dirty} />
  </main>
}
