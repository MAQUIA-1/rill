import { text } from '../../../i18n'
import { channel, type ScaleDriver, type ScaleSample, type ScaleStatus } from '../types'

const pours = [
  { start: 0.4, end: 8.7, amount: 41.4 },
  { start: 40.7, end: 61, amount: 99.1 },
  { start: 78.8, end: 102, amount: 99.2 },
]

export function mockWeightAt(sec: number) {
  return pours.reduce((sum, { start, end, amount }) => {
    const progress = Math.max(0, Math.min(1, (sec - start) / (end - start)))
    return sum + amount * (progress - 0.013 * Math.sin(2 * Math.PI * progress))
  }, 0)
}

export class MockDriver implements ScaleDriver {
  readonly id = 'mock'
  readonly capabilities = { tare: true, flow: false, timer: false, battery: false }
  private readonly samples = channel<ScaleSample>()
  private readonly statuses = channel<ScaleStatus>()
  private timer?: ReturnType<typeof setInterval>
  private start?: number
  private heldWeight = 0
  private zeroOffset = 0

  constructor(private readonly now: () => number = () => performance.now()) {}

  subscribe = this.samples.subscribe
  subscribeStatus = this.statuses.subscribe

  async connect() {
    if (this.timer !== undefined) return
    this.timer = setInterval(this.tick, 100)
    this.statuses.emit({ kind: 'ready', name: text.mockScale })
    this.tick()
  }

  async disconnect() {
    clearInterval(this.timer)
    this.timer = undefined
    this.statuses.emit({ kind: 'disconnected' })
  }

  async tare() {
    if (this.timer === undefined || this.start !== undefined) throw new Error(text.tareUnavailable)
    this.zeroOffset = this.heldWeight
    this.tick()
  }

  sessionArmed(atMs: number) {
    this.start = atMs + 2500
  }

  sessionStarted(atMs: number) {
    this.start ??= atMs
  }

  sessionEnded() {
    if (this.start !== undefined) this.heldWeight += mockWeightAt((this.now() - this.start) / 1000)
    this.start = undefined
  }

  private tick = () => {
    const receivedAtMs = this.now()
    const added = this.start === undefined ? 0 : mockWeightAt((receivedAtMs - this.start) / 1000)
    const weightG = Math.round((this.heldWeight + added - this.zeroOffset) * 10) / 10
    this.samples.emit({ receivedAtMs, weightG, overload: false })
  }
}
