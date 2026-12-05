import { text } from '../../../i18n'
import { WebBluetoothTransport } from '../transport/webBluetooth'
import { encodeFrame, FrameStream, measurement, type Frame } from '../protocols/timemore/codec'
import { isSupportedTimemoreModel, timemoreGatt, timemoreInformation } from '../protocols/timemore/device'
import { channel, type ScaleDriver, type ScaleSample, type ScaleStatus } from '../types'

const sendCrc = 'reflected'

export class TimemoreDriver implements ScaleDriver {
  readonly id = 'timemore'
  readonly capabilities = { tare: true, flow: true, timer: true, battery: true }
  private readonly samples = channel<ScaleSample>()
  private readonly statuses = channel<ScaleStatus>()
  private readonly transport = new WebBluetoothTransport(timemoreGatt, (packet) => this.receive(packet), () => this.close())
  // The protocol reserves the trailing CRC field in scale-to-app frames.
  private stream = new FrameStream('reserved')
  private info: Omit<ScaleStatus, 'kind'> = {}
  private busy = false
  private generation = 0
  private ready = false
  private grams = false
  private tareAllowedAt = 0
  private command?: { opcode: number; command: number; length: number; accept: (data: Uint8Array) => void; fail: (error: Error) => void }

  constructor(private readonly now = () => performance.now()) {}

  subscribe = this.samples.subscribe
  subscribeStatus = this.statuses.subscribe

  async connect() {
    if (this.busy || this.ready) return
    this.busy = true
    const generation = ++this.generation
    this.info = {}
    this.stream = new FrameStream('reserved')
    this.statuses.emit({ kind: 'connecting' })
    try {
      const device = await this.transport.connect()
      const info = await this.transport.readInformation(timemoreInformation)
      if (generation !== this.generation) return
      this.info = { ...device, ...info }
      if (!isSupportedTimemoreModel(info.model)) {
        this.transport.disconnect(true)
        throw new Error(text.unsupportedTimemoreScale)
      }
      const unit = await this.request(2, 6, 1)
      if (generation !== this.generation) return
      if (unit[0] !== 0) throw new Error(text.useGrams)
      try {
        await this.transport.write(encodeFrame(2, 5, sendCrc))
      } catch {
        // Battery information is optional and does not stop measurement.
      }
      if (generation !== this.generation || !this.grams) return
      this.ready = true
      this.statuses.emit({ ...this.info, kind: 'ready' })
    } catch (error) {
      if (generation !== this.generation) return
      this.close('error', error instanceof Error && error.name === 'NotFoundError'
        ? text.scaleSelectionCancelled
        : error instanceof Error ? error.message : text.connectScaleError)
    } finally {
      this.busy = false
    }
  }

  async disconnect({ forgetDevice = false } = {}) {
    this.close('disconnected', undefined, forgetDevice)
  }

  async tare() {
    if (!this.ready || !this.grams || this.now() < this.tareAllowedAt) throw new Error(text.tareUnavailable)
    this.tareAllowedAt = this.now() + 1000
    const response = await this.request(3, 0x0d, 1)
    if (response[0] !== 1) throw new Error(text.tareRejected)
  }

  private close(kind: 'disconnected' | 'error' = 'disconnected', message?: string, forgetDevice = false) {
    this.generation++
    this.ready = false
    this.grams = false
    this.command?.fail(new Error(text.scaleDisconnected))
    this.transport.disconnect(forgetDevice)
    this.statuses.emit({ ...this.info, kind, message })
  }

  private request(opcode: number, command: number, length: number) {
    if (this.command) return Promise.reject(new Error(text.commandBusy))
    return new Promise<Uint8Array>((resolve, reject) => {
      const settle = (result: Uint8Array | Error) => {
        if (this.command !== pending) return
        clearTimeout(timeout)
        this.command = undefined
        if (result instanceof Error) reject(result)
        else resolve(result)
      }
      const pending = { opcode, command, length, accept: settle, fail: settle }
      const timeout = setTimeout(() => {
        settle(new Error(text.noScaleResponse))
        this.close('error', text.scaleTimeout)
      }, 1800)
      this.command = pending
      void this.transport.write(encodeFrame(opcode, command, sendCrc)).catch((error: unknown) =>
        settle(error instanceof Error ? error : new Error(text.sendCommandError)),
      )
    })
  }

  private receive(packet: DataView) {
    const receivedAtMs = this.now()
    for (const frame of this.stream.push(packet)) this.handleFrame(frame, receivedAtMs)
  }

  private handleFrame(frame: Frame, receivedAtMs: number) {
    const { opcode, command, payload } = frame
    if (this.command?.opcode === opcode && this.command.command === command && this.command.length === payload.length) {
      if (opcode === 2 && command === 6 && payload[0] === 0) this.grams = true
      this.command.accept(payload)
    }
    if (this.grams && (opcode === 1 || opcode === 2) && command === 6 && payload.length === 1 && payload[0] !== 0) {
      this.close('error', text.scaleUnitChanged)
      return
    }
    if (this.grams && (opcode === 1 || opcode === 2) && command === 5 && payload.length === 2 && payload[1] <= 100) {
      this.info.batteryPercent = payload[1]
      if (this.ready) this.statuses.emit({ ...this.info, kind: 'ready' })
    }
    if (!this.ready) return
    const data = measurement(frame)
    if (data) this.samples.emit({
      receivedAtMs,
      weightG: data.rawWeight / 10,
      flowGps: data.rawFlow / 10,
      deviceElapsedMs: data.timerSec * 1000,
      overload: data.overload,
    })
  }
}
