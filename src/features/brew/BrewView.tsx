import { text } from '../../i18n'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { sessionActive, type BrewEngine } from '../../core/brew/engine'
import { deriveGuide, describeRecipe, formatNumber, reminderMessage, reminderWindow, type Recipe } from '../../core/recipe/recipe'
import { scaleIsConnected } from '../../core/scale/types'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Notice } from '../../ui/components/Notice'
import { Button, IconButton } from '../../ui/components/Button'
import { Sheet } from '../../ui/components/Sheet'
import { Icon } from '../../ui/components/Icon'
import { LiveChart } from '../../ui/graph/LiveChart'
import { FlowGauge } from '../../ui/graph/FlowGauge'
import { measurementDisplay } from '../../ui/graph/measurement'
import { BrewSettings } from '../settings/BrewSettings'
import { ScaleConnection } from '../settings/ScaleConnection'
import { useBrewReminder } from './useBrewReminder'

export function BrewView({ engine, selected, showGuide, setGuide, detectPour, setDetectPour, openLibrary, connect, disconnect }: {
  engine: BrewEngine
  selected?: Recipe
  showGuide: boolean
  setGuide: (value: boolean) => void
  detectPour: boolean
  setDetectPour: (value: boolean) => void
  openLibrary: () => void
  connect: (kind: 'mock' | 'timemore') => Promise<void>
  disconnect: () => Promise<void>
}) {
  const state = useSyncExternalStore(engine.subscribe, engine.snapshot)
  const [view, setView] = useState<boolean>()
  const [reviewSec, setReviewSec] = useState<number>()
  const [sheet, setSheet] = useState<'settings' | 'connect' | 'manage' | 'reset'>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = state.stage === 'ready'
  const brewing = state.stage === 'brewing'
  const armed = state.stage === 'armed'
  const active = sessionActive(state.stage)
  const finished = state.stage === 'finished'
  const recipe = active || finished ? state.recipe : selected
  const guide = useMemo(() => recipe ? deriveGuide(recipe) : undefined, [recipe])
  const overview = view ?? finished
  const meta = useMemo(() => recipe ? describeRecipe(recipe) : undefined, [recipe])
  const reminders = showGuide ? guide?.reminders : undefined
  const liveReminder = useBrewReminder(engine, brewing ? reminders : undefined)
  const driver = engine.currentDriver
  const duration = finished ? engine.elapsed() : 0
  const canReview = finished && duration > 0 && !!engine.lastMeasuredPoint
  const reviewReminder = canReview && reminders?.length
    ? reminderMessage(reminders, reminderWindow(reminders, reviewSec ?? duration).active) : ''
  const reviewing = canReview && reviewSec !== undefined
  const reviewPoint = reviewing ? engine.measurementAt(reviewSec) : undefined
  const reviewReading = reviewing ? reviewPoint ?? null : undefined
  const { kind: measurement, weightG, flowGps } = measurementDisplay(state, reviewReading)
  const linkStatus = state.scale.message || {
    ready: '',
    unsupported: '',
    connecting: text.connectingScale,
    disconnected: measurement === 'last' || brewing ? text.disconnected : '',
    stale: text.staleReading,
    error: text.scaleConnectionError,
  }[state.scale.kind]
  const endStatus = state.endedWith === 'overload' ? text.endedOverloaded
    : state.endedWith === 'stale' ? text.endedStale : ''
  const priorityStatus = error || (finished ? endStatus : linkStatus || (state.overloaded ? text.scaleOverload : ''))
    || (armed ? text.awaitingPour : state.zeroShift ? text.weightChanged : state.negative ? text.negativeWeight : '')
  const reminder = reviewReminder || (!priorityStatus ? liveReminder : '')
  const status = priorityStatus || (reminder ? '' : finished ? text.brewFinished : brewing ? text.brewInProgress : '')
  const scaleConnected = scaleIsConnected(state.scale)
  const scaleName = scaleConnected ? state.scale.name || text.scaleConnected : undefined
  const battery = scaleConnected && state.scale.batteryPercent !== undefined ? text.batteryPercent(state.scale.batteryPercent) : undefined
  const scaleLabel = scaleName ? [scaleName, battery].filter(Boolean).join(' · ')
    : state.stage === 'idle' ? undefined : text.notConnected

  const connecting = state.scale.kind === 'connecting' || (state.stage === 'idle' && busy)
  const awaitingSample = state.stage === 'idle' && state.scale.kind === 'ready'
  const primaryLabel = armed ? text.cancelPour : brewing ? text.brewComplete : finished ? text.newBrew
    : ready ? detectPour ? text.armPour : text.startBrew
    : connecting ? text.connectingScale : awaitingSample ? text.waitingForReading : text.connectScale
  const primaryIcon = armed ? 'close' : brewing ? 'finish' : finished ? 'reset' : ready ? 'play' : 'bluetooth'
  const showPrimaryLabel = !ready && !active && !finished
  const viewLabel = overview ? text.zoom : text.overview
  const canChangeView = brewing || finished || (showGuide && !!guide)

  async function connectionAction(action: () => Promise<void>, closeWhenReady: boolean) {
    setBusy(true)
    setError('')
    try {
      await action()
      if (closeWhenReady && engine.snapshot().scale.kind === 'ready') setSheet(undefined)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text.scaleActionError)
    } finally {
      setBusy(false)
    }
  }

  function seek(sec: number) {
    const rounded = Math.max(0, Math.round(sec * 10) / 10)
    setReviewSec(sec < duration && rounded < duration ? rounded : undefined)
  }

  function prepareNewBrew() {
    engine.reset()
    setReviewSec(undefined)
    setView(undefined)
    setSheet(undefined)
  }

  function primary() {
    setError('')
    if (armed) {
      engine.cancelStart()
    } else if (brewing) {
      engine.finish()
      setView(undefined)
    } else if (finished) {
      if (engine.samples.length) setSheet('reset')
      else prepareNewBrew()
    } else if (ready) {
      if (engine.start(selected, detectPour)) setView(undefined)
    } else {
      setSheet('connect')
    }
  }

  return <section className="brew-screen" aria-label={text.brew}>
    <header className="screen-header">
      <Button variant="quiet" className="recipe-picker" aria-label={text.selectRecipe(recipe?.name ?? text.freeBrew)} disabled={active || finished} onClick={openLibrary}>
        <span>{recipe?.name ?? text.freeBrew}</span><Icon name="chevron" />
      </Button>
      <IconButton icon="settings" label={text.settings} aria-haspopup="dialog" onClick={() => setSheet('settings')} />
    </header>
    <div className="metrics">
      <div data-measurement={measurement}>
        <div className="label">{measurement === 'last' ? text.lastWeight : text.weight}</div>
        <div className="weight"><span data-testid="weight">{weightG === undefined ? '—' : formatNumber(weightG, 1, 1)}</span><span className="unit">{text.grams}</span></div>
      </div>
      <div>
        <div className="flow-reading">
          <span className="label">{text.flow}</span><div className="flow-value"><span>{flowGps === undefined ? '—' : formatNumber(flowGps, 1, 1)}</span><span className="unit">{text.gramsPerSecond}</span></div>
        </div>
        <FlowGauge engine={engine} guide={showGuide ? guide : undefined} review={reviewReading} />
      </div>
    </div>
    {(status || reminder) && <Notice className="brew-status"
      tone={error || state.scale.kind === 'error' ? 'error' : measurement === 'last' || state.overloaded ? 'warning' : 'neutral'}
      aria-atomic="true">{status}{reminder && <span className="brew-reminder">{reminder}</span>}</Notice>}
    <LiveChart engine={engine} guide={guide} showGuide={showGuide} overview={overview}
      review={canReview ? { sec: reviewSec, point: reviewPoint, duration, seek } : undefined} />
    {canReview
        ? <div className="brew-meta review-meta">{reviewing
          ? <Button variant="quiet" onClick={() => setReviewSec(undefined)}>{text.endPosition}</Button>
          : <span>{text.reviewHint}</span>}</div>
        : <div className="brew-meta">{meta}</div>}
    <div className="brew-actions">
      {ready && driver?.capabilities.tare &&
        <IconButton className="brew-tare" icon="tare" label={text.tare}
          disabled={state.tarePending || state.overloaded}
          onClick={() => { setError(''); void engine.tare().catch((cause: Error) => setError(cause.message)) }} />}
      <Button variant="primary" className="brew-primary" aria-label={primaryLabel} title={primaryLabel}
        busy={connecting || awaitingSample} disabled={ready && (state.tarePending || state.overloaded)} onClick={primary}>
        <Icon name={primaryIcon} />
        {showPrimaryLabel && <span>{primaryLabel}</span>}
      </Button>
      {canChangeView && <IconButton className="brew-viewport" icon={overview ? 'live' : 'overview'}
        label={viewLabel} onClick={() => setView(!overview)} />}
    </div>
    {sheet === 'reset' && <Sheet title={text.newBrew} description={text.discardBrew} close={() => setSheet(undefined)}
      footer={<ConfirmActions label={text.newBrew} tone="danger" cancel={() => setSheet(undefined)} confirm={prepareNewBrew} />} />}
    {sheet && sheet !== 'reset' && <Sheet title={sheet === 'settings' ? text.settings : sheet === 'manage' ? text.manageScale : text.connectScale}
      close={() => setSheet(undefined)}
      back={sheet === 'manage' ? { label: text.backToSettings, action: () => setSheet('settings') } : undefined}>
      {sheet === 'settings'
        ? <BrewSettings scaleLabel={scaleLabel} showGuide={showGuide} hasRecipe={!!recipe} active={active}
            detectPour={detectPour} openScale={() => setSheet('manage')} toggleGuide={setGuide} toggleDetectPour={setDetectPour} />
        : <ScaleConnection status={state.scale} problem={error} current={driver?.id} busy={busy}
            active={active} choose={(kind) => void connectionAction(() => connect(kind), true)}
            disconnect={() => void connectionAction(disconnect, false)} />}
    </Sheet>}
  </section>
}
