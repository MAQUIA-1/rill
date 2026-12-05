import { useMemo, useState, useSyncExternalStore } from 'react'
import { sessionActive, type BrewEngine } from '../../core/brew/engine'
import { deriveGuide, describeRecipe, type Recipe } from '../../core/recipe/recipe'
import { ConfirmActions } from '../../ui/components/ConfirmActions'
import { Button, IconButton } from '../../ui/components/Button'
import { Sheet } from '../../ui/components/Sheet'
import { Icon } from '../../ui/components/Icon'
import { LiveChart } from '../../ui/graph/LiveChart'
import { FlowGauge } from '../../ui/graph/FlowGauge'
import { BrewSettingsSheet } from '../settings/BrewSettingsSheet'
import { ScaleSheet } from '../settings/ScaleSheet'
import { BrewReminder } from './BrewReminder'

export function BrewView({ engine, selected, showGuide, setGuide, detectPour, setDetectPour, openLibrary, connect, disconnect, supportsDot }: {
  engine: BrewEngine
  selected?: Recipe
  showGuide: boolean
  setGuide: (value: boolean) => void
  detectPour: boolean
  setDetectPour: (value: boolean) => void
  openLibrary: () => void
  connect: (kind: 'mock' | 'dot') => Promise<void>
  disconnect: () => Promise<void>
  supportsDot: boolean
}) {
  const state = useSyncExternalStore(engine.subscribe, engine.snapshot)
  const [view, setView] = useState<boolean>()
  const [reviewSec, setReviewSec] = useState<number>()
  const [sheet, setSheet] = useState<'settings' | 'connect' | 'reset'>()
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
  const reminders = brewing && showGuide ? guide?.reminders : undefined
  const driver = engine.currentDriver
  const duration = finished ? engine.elapsed() : 0
  const canReview = finished && duration > 0 && !!engine.lastMeasuredPoint
  const reviewing = canReview && reviewSec !== undefined
  const reviewPoint = reviewing ? engine.measurementAt(reviewSec) : undefined
  const reading = reviewing ? reviewPoint : state.reading
  const stale = !reviewing && !!reading && (finished ? !!state.endedWith : state.scale.kind !== 'ready')
  const flow = !reviewing && state.overloaded ? undefined : reading?.flowGps
  const linkStatus = state.scale.message || {
    ready: '',
    unsupported: '',
    connecting: '저울 연결 중',
    disconnected: stale ? '연결 끊김 · 마지막 측정값' : brewing ? '연결 끊김' : '',
    stale: '측정 갱신 지연',
    error: '저울 연결 오류',
  }[state.scale.kind]
  const endStatus = state.endedWith === 'overload' ? '완료 시 저울 과부하'
    : state.endedWith === 'stale' ? '완료 시 측정 중단 · 마지막 측정값' : ''
  const status = error || (finished ? endStatus : linkStatus || (state.overloaded ? '저울 과부하' : ''))
    || (armed ? '붓기 감지 대기 중' : state.zeroShift ? '영점 또는 무게 급변 감지' : state.negative ? '음수 무게 감지' : '')
    || (finished ? '추출 완료' : brewing ? '추출 중' : '')
  const scaleName = state.scale.kind === 'ready' || state.scale.kind === 'stale' ? state.scale.name || '저울 연결됨' : undefined
  const scaleLabel = state.stage === 'idle' && !scaleName ? undefined : scaleName ?? '연결 안 됨'

  const connecting = state.scale.kind === 'connecting' || (state.stage === 'idle' && busy)
  const awaitingSample = state.stage === 'idle' && state.scale.kind === 'ready'
  const primaryLabel = armed ? '감지 대기 취소' : brewing ? '추출 완료' : finished ? '새 추출'
    : ready ? detectPour ? '붓기 감지 대기 시작' : '추출 시작'
    : connecting ? '저울 연결 중' : awaitingSample ? '첫 측정 대기 중' : '저울 연결'
  const primaryIcon = armed ? 'close' : brewing ? 'finish' : finished ? 'reset' : ready ? 'play' : 'bluetooth'
  const viewLabel = overview ? '확대 보기' : '전체 보기'
  const canChangeView = brewing || finished || (showGuide && !!guide)

  async function connectionAction(action: () => Promise<void>, closeWhenReady: boolean) {
    setBusy(true)
    setError('')
    try {
      await action()
      if (closeWhenReady && engine.snapshot().scale.kind === 'ready') setSheet(undefined)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '저울 조작에 실패했습니다.')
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

  return <section className="brew-screen" aria-label="브루잉">
    <header className="screen-header">
      <Button variant="quiet" className="recipe-picker" aria-label={`레시피 선택 · ${recipe?.name ?? '자유 추출'}`} disabled={active || finished} onClick={openLibrary}>
        <span>{recipe?.name ?? '자유 추출'}</span><Icon name="chevron" />
      </Button>
      <IconButton icon="settings" label="설정" aria-haspopup="dialog" onClick={() => setSheet('settings')} />
    </header>
    <div className="metrics">
      <div className={stale ? 'stale' : ''}>
        <div className="label">무게</div>
        <div className="weight"><span data-testid="weight">{reading ? reading.sample.weightG.toFixed(1) : '—'}</span><span className="unit">g</span></div>
      </div>
      <div className={stale ? 'stale' : ''}>
        <div className="flow-reading">
          <span className="label">유량</span><div className="flow-value"><span>{flow === undefined ? '—' : flow.toFixed(1)}</span><span className="unit">g/s</span></div>
        </div>
        <FlowGauge engine={engine} guide={showGuide ? guide : undefined} review={reviewing ? reviewPoint ?? null : undefined} />
      </div>
    </div>
    {status && <p className={`brew-status${error || state.scale.kind === 'error' ? ' notice--error' : ''}`} role="status">{status}</p>}
    <LiveChart engine={engine} guide={guide} showGuide={showGuide} overview={overview}
      review={canReview ? { sec: reviewSec, point: reviewPoint, duration, seek } : undefined} />
    {reminders?.length ? <BrewReminder engine={engine} reminders={reminders} meta={meta} />
      : canReview
        ? <div className="brew-meta review-meta">{reviewing
          ? <Button variant="quiet" onClick={() => setReviewSec(undefined)}>종료 시점</Button>
          : <span>그래프를 밀어 시점 보기</span>}</div>
        : <div className="brew-meta">{meta}</div>}
    <div className="brew-actions">
      {ready && driver?.capabilities.tare &&
        <IconButton className="brew-tare" icon="tare" label="저울 영점 조정"
          disabled={state.tarePending || state.overloaded}
          onClick={() => { setError(''); void engine.tare().catch((cause: Error) => setError(cause.message)) }} />}
      <Button variant="primary" className="brew-primary" aria-label={primaryLabel} title={primaryLabel}
        disabled={connecting || awaitingSample || (ready && (state.tarePending || state.overloaded))} onClick={primary}>
        <Icon name={primaryIcon} />
      </Button>
      {canChangeView && <IconButton className="brew-viewport" icon={overview ? 'live' : 'overview'}
        label={viewLabel} onClick={() => setView(!overview)} />}
    </div>
    {sheet === 'reset' && <Sheet title="새 추출" description="완료한 추출을 지우고 준비 화면으로 돌아갑니다." close={() => setSheet(undefined)}
      footer={<ConfirmActions label="새 추출" tone="danger" cancel={() => setSheet(undefined)} confirm={prepareNewBrew} />} />}
    {sheet === 'settings' && <BrewSettingsSheet scaleLabel={scaleLabel} showGuide={showGuide} hasRecipe={!!recipe} active={active}
      detectPour={detectPour} close={() => setSheet(undefined)} openScale={() => setSheet('connect')}
      toggleGuide={setGuide} toggleDetectPour={setDetectPour} />}
    {sheet === 'connect' && <ScaleSheet status={state.scale} problem={error} current={driver?.id} busy={busy}
      supportsDot={supportsDot} active={active} close={() => setSheet(undefined)}
      choose={(kind) => void connectionAction(() => connect(kind), true)}
      disconnect={() => void connectionAction(disconnect, false)} />}
  </section>
}
