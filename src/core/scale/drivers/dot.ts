import { text } from '../../../i18n'
import { WebBluetoothTransport } from '../transport/webBluetooth'
import { encodeFrame, FrameStream, measurement, type CrcMode, type Frame } from '../protocols/timemore/codec'
import { dotGatt, dotInformation } from '../protocols/timemore/device'
import { channel, type ScaleDriver, type ScaleSample, type ScaleStatus } from '../types'

export interface DotProfile {
  firmware: string
  receiveCrc: CrcMode
  sendCrc: CrcMode
  rawUnitsPerGram: number
}

// Populate from an Android capture after checking weights, command CRC and re-connection.
export const verifiedDotProfile: DotProfile | undefined = undefined

export class DotDriver implements ScaleDriver {
  readonly id = 'dot'
  readonly capabilities = { tare: true, flow: true, timer: true, battery: true }
  private readonly samples = channel<ScaleSample>()
  private readonly statuses = channel<ScaleStatus>()
  private readonly transport = new WebBluetoothTransport(dotGatt, (packet) => this.receive(packet), () => this.close())
  private readonly profile: DotProfile
  private stream: FrameStream
  private info: Omit<ScaleStatus, 'kind'> = {}
  private busy = false
  private generation = 0
  private ready = false
  private grams = false
  private tareAllowedAt = 0
  private command?: { opcode: number; command: number; length: number; accept: (data: Uint8Array) => void; fail: (error: Error) => void }

  constructor(profile: DotProfile, private readonly now = () => performance.now()) {
    if (!Number.isFinite(profile.rawUnitsPerGram) || profile.rawUnitsPerGram <= 0) throw new Error(text.invalidDotProfile)
    this.profile = profile
    this.stream = new FrameStream(profile.receiveCrc)
  }

  subscribe = this.samples.subscribe
  subscribeStatus = this.statuses.subscribe

  async connect() {
    if (this.busy || this.ready) return
    this.busy = true
    const generation = ++this.generation
    this.info = {}
    this.stream = new FrameStream(this.profile.receiveCrc)
    this.statuses.emit({ kind: 'connecting' })
    try {
      const device = await this.transport.connect()
      const info = await this.transport.readInformation(dotInformation)
      if (generation !== this.generation) return
      this.info = { ...device, ...info }
      if (info.model !== 'TES017' || info.firmware !== this.profile.firmware) {
        this.transport.disconnect(true)
        throw new Error(text.wrongDotProfile)
      }
      const unit = await this.request(2, 6, 1)
      if (generation !== this.generation) return
      if (unit[0] !== 0) throw new Error(text.useGrams)
      this.grams = true
      try {
        const battery = await this.request(2, 5, 2, false)
        if (battery[1] <= 100) this.info.batteryPercent = battery[1]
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

  async disconnect() { this.close() }

  async tare() {
    if (!this.ready || !this.grams || this.now() < this.tareAllowedAt) throw new Error(text.tareUnavailable)
    this.tareAllowedAt = this.now() + 1000
    const response = await this.request(3, 0x0d, 1)
    if (response[0] !== 1) throw new Error(text.tareRejected)
  }

  private close(kind: 'disconnected' | 'error' = 'disconnected', message?: string) {
    this.generation++
    this.ready = false
    this.grams = false
    this.command?.fail(new Error(text.scaleDisconnected))
    this.transport.disconnect()
    this.statuses.emit({ ...this.info, kind, message })
  }

  private request(opcode: number, command: number, length: number, closeOnTimeout = true) {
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
        if (closeOnTimeout) this.close('error', text.scaleTimeout)
      }, 1800)
      this.command = pending
      void this.transport.write(encodeFrame(opcode, command, this.profile.sendCrc)).catch((error: unknown) =>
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
      this.command.accept(payload)
    }
    if (this.grams && opcode === 1 && command === 6 && payload.length === 1 && payload[0] !== 0) {
      this.close('error', text.scaleUnitChanged)
      return
    }
    if (!this.ready) return
    if ((opcode === 1 || opcode === 2) && command === 5 && payload.length === 2 && payload[1] <= 100) {
      this.info.batteryPercent = payload[1]
      this.statuses.emit({ ...this.info, kind: 'ready' })
    }
    const data = measurement(frame)
    if (data) this.samples.emit({
      receivedAtMs,
      weightG: data.rawWeight / this.profile.rawUnitsPerGram,
      flowGps: data.rawFlow / 10,
      deviceElapsedMs: data.timerSec * 1000,
      overload: data.overload,
    })
  }
}
