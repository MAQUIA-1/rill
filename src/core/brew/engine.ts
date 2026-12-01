import type { Recipe } from '../recipe/recipe'
import type { ScaleDriver, ScaleSample, ScaleStatus } from '../scale/types'
import { FlowWindow, STALE_MS } from './flow'

export type BrewStage = 'idle' | 'ready' | 'brewing' | 'finished'
export type Reading = { sample: ScaleSample; flowGps?: number }
export type Point = { elapsedSec: number; breakBefore: boolean; sample: ScaleSample; flowGps?: number }
type Snapshot = {
  stage: BrewStage
  scale: ScaleStatus
  reading?: Reading
  overloaded: boolean
  tarePending: boolean
  recipe?: Recipe
  negative: boolean
  zeroShift: boolean
  endedWith?: 'overload' | 'stale'
}

export class BrewEngine {
  private readonly listeners = new Set<() => void>()
  private readonly flow = new FlowWindow()
  private state: Snapshot = {
    stage: 'idle', scale: { kind: 'disconnected' }, overloaded: false, tarePending: false, negative: false, zeroShift: false,
  }
  private driver?: ScaleDriver
  private detach: (() => void)[] = []
  private staleTimer?: ReturnType<typeof setTimeout>
  private startMs?: number
  private finishMs?: number
  private lastPacket?: ScaleSample
  private breakNext = true
  private points: Point[] = []
  private lastPoint?: Point
  private minimum = 0
  private maximum = 0

  constructor(private readonly now: () => number = () => performance.now()) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  snapshot = () => this.state
  get samples(): readonly Point[] { return this.points }
  get lastMeasuredPoint() { return this.lastPoint }
  get limits() { return { min: this.minimum, max: this.maximum } }
  get currentDriver() { return this.driver }
  elapsed(atMs = this.now()) {
    return this.startMs === undefined ? 0 : Math.max(0, ((this.finishMs ?? atMs) - this.startMs) / 1000)
  }

  measurementAt(sec: number): Point | undefined {
    let low = 0
    let high = this.points.length
    while (low < high) {
      const mid = (low + high) >>> 1
      if (this.points[mid].elapsedSec <= sec) low = mid + 1
      else high = mid
    }
    const point = this.points[low - 1]
    if (point && !point.sample.overload && (sec - point.elapsedSec) * 1000 < STALE_MS) return point
  }

  async useDriver(driver: ScaleDriver) {
    if (this.driver === driver) return
    if (this.state.stage === 'brewing') return
    const previous = this.driver
    this.detach.forEach((remove) => remove())
    this.detach = []
    this.driver = driver
    this.clearStaleTimer()
    this.resetTracking()
    this.update({ scale: { kind: 'disconnected' }, reading: undefined, overloaded: false, tarePending: false })
    if (previous) void previous.disconnect()
    this.detach = [driver.subscribe(this.onSample), driver.subscribeStatus(this.onStatus)]
    await driver.connect()
  }

  unavailable(status: ScaleStatus) { this.onStatus(status) }

  start(recipe?: Recipe) {
    if (this.state.stage !== 'ready' || this.state.tarePending || this.state.overloaded) return false
    const at = this.now()
    this.startMs = at
    this.finishMs = undefined
    this.points = []
    this.lastPoint = undefined
    this.minimum = this.maximum = 0
    this.flow.clear()
    this.breakNext = true
    this.driver?.sessionStarted?.(at)
    this.update({ stage: 'brewing', recipe: recipe && structuredClone(recipe), negative: false, zeroShift: false })
    return true
  }

  finish() {
    if (this.state.stage !== 'brewing') return
    this.finishMs = this.now()
    this.driver?.sessionEnded?.()
    const endedWith = this.state.overloaded ? 'overload' : this.state.scale.kind === 'ready' ? undefined : 'stale'
    this.update({ stage: 'finished', endedWith })
  }

  reset() {
    if (this.state.stage !== 'finished') return
    this.startMs = this.finishMs = undefined
    this.points = []
    this.lastPoint = undefined
    this.minimum = this.maximum = 0
    this.update({
      stage: this.state.scale.kind === 'ready' && !!this.lastPacket ? 'ready' : 'idle',
      recipe: undefined, reading: this.lastPacket && !this.lastPacket.overload ? { sample: this.lastPacket } : undefined,
      negative: false, zeroShift: false, endedWith: undefined,
    })
  }

  async tare() {
    const driver = this.driver
    if (!driver?.capabilities.tare || this.state.stage !== 'ready' || this.state.tarePending || this.state.overloaded) return
    this.resetTracking()
    this.update({ tarePending: true, reading: undefined })
    try {
      await driver.tare()
    } finally {
      if (this.driver === driver) this.update({ tarePending: false })
    }
  }

  dispose() {
    this.clearStaleTimer()
    this.detach.forEach((remove) => remove())
    this.detach = []
    void this.driver?.disconnect()
  }

  private update(change: Partial<Snapshot>) {
    this.state = { ...this.state, ...change }
    for (const listener of this.listeners) listener()
  }

  private resetTracking() {
    this.flow.clear()
    this.lastPacket = undefined
    this.breakNext = true
  }

  private clearStaleTimer() { clearTimeout(this.staleTimer) }

  private onStatus = (scale: ScaleStatus) => {
    const stage = this.state.stage
    const inactive = stage === 'idle' || stage === 'ready'
    if (scale.kind !== 'ready') {
      this.clearStaleTimer()
      this.resetTracking()
    } else if (!this.lastPacket) {
      this.scheduleStale()
    }
    this.update({
      scale,
      stage: inactive ? scale.kind === 'ready' && this.lastPacket ? 'ready' : 'idle' : stage,
      overloaded: (scale.kind === 'ready' || stage === 'finished') && this.state.overloaded,
    })
  }

  private scheduleStale() {
    this.clearStaleTimer()
    this.staleTimer = setTimeout(() => {
      if (this.state.scale.kind === 'ready') this.onStatus({ ...this.state.scale, kind: 'stale' })
    }, STALE_MS)
  }

  private onSample = (source: ScaleSample) => {
    if (!Number.isFinite(source.receivedAtMs) || !Number.isFinite(source.weightG)) return
    if (this.state.scale.kind !== 'ready' && this.state.scale.kind !== 'stale') return
    const sample = Object.freeze({ ...source })
    const previous = this.lastPacket
    if (previous && sample.receivedAtMs < previous.receivedAtMs) return
    const gap = !!previous && sample.receivedAtMs - previous.receivedAtMs >= STALE_MS
    const suspectedZeroShift = !sample.overload && !gap && !!previous && !previous.overload &&
      previous.weightG - sample.weightG >= 8 && Math.abs(sample.weightG) <= 0.2
    if (gap || sample.overload || suspectedZeroShift) this.flow.clear()
    this.lastPacket = sample
    this.scheduleStale()
    const scale: ScaleStatus = this.state.scale.kind === 'stale' ? { ...this.state.scale, kind: 'ready' } : this.state.scale
    const stage = this.state.stage === 'idle' ? 'ready' : this.state.stage
    const flowGps = sample.overload ? undefined : this.flow.add(sample)
    if (stage === 'brewing' && this.startMs !== undefined && sample.receivedAtMs >= this.startMs) {
      const point = Object.freeze({ elapsedSec: this.elapsed(sample.receivedAtMs), breakBefore: this.breakNext || gap || suspectedZeroShift, sample, flowGps })
      this.points.push(point)
      if (!sample.overload) {
        this.lastPoint = point
        this.minimum = Math.min(this.minimum, sample.weightG)
        this.maximum = Math.max(this.maximum, sample.weightG)
      }
      this.breakNext = sample.overload
    }
    if (stage === 'finished') {
      if (scale !== this.state.scale) this.update({ scale })
      return
    }
    const negative = this.state.negative || (stage === 'brewing' && !sample.overload && sample.weightG < 0)
    const zeroShift = this.state.zeroShift || (stage === 'brewing' && suspectedZeroShift)
    this.update({ scale, stage, overloaded: sample.overload, reading: sample.overload ? this.state.reading : { sample, flowGps }, negative, zeroShift })
  }
}
