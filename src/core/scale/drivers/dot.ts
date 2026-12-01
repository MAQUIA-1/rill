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
    if (!Number.isFinite(profile.rawUnitsPerGram) || profile.rawUnitsPerGram <= 0) throw new Error('Invalid DOT profile')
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
        throw new Error('검증된 DOT 모델 및 펌웨어와 일치하지 않습니다.')
      }
      const unit = await this.request(2, 6, 1)
      if (generation !== this.generation) return
      if (unit[0] !== 0) throw new Error('저울의 단위를 g으로 변경한 뒤 다시 연결하세요.')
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
        ? '저울 선택을 취소했거나 기기를 찾을 수 없습니다.'
        : error instanceof Error ? error.message : '저울을 연결할 수 없습니다.')
    } finally {
      this.busy = false
    }
  }

  async disconnect() { this.close() }

  async tare() {
    if (!this.ready || !this.grams || this.now() < this.tareAllowedAt) throw new Error('영점을 조정할 수 없습니다.')
    this.tareAllowedAt = this.now() + 1000
    const response = await this.request(3, 0x0d, 1)
    if (response[0] !== 1) throw new Error('저울이 영점 요청을 거절했습니다.')
  }

  private close(kind: 'disconnected' | 'error' = 'disconnected', message?: string) {
    this.generation++
    this.ready = false
    this.grams = false
    this.command?.fail(new Error('저울 연결이 끊겼습니다.'))
    this.transport.disconnect()
    this.statuses.emit({ ...this.info, kind, message })
  }

  private request(opcode: number, command: number, length: number, closeOnTimeout = true) {
    if (this.command) return Promise.reject(new Error('이전 저울 명령이 처리 중입니다.'))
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
        settle(new Error('저울이 응답하지 않았습니다.'))
        if (closeOnTimeout) this.close('error', '저울 응답이 지연되었습니다. 다시 연결하세요.')
      }, 1800)
      this.command = pending
      void this.transport.write(encodeFrame(opcode, command, this.profile.sendCrc)).catch((error: unknown) =>
        settle(error instanceof Error ? error : new Error('명령 전송 실패')),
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
      this.close('error', '저울의 단위가 변경되었습니다. g 모드에서 다시 연결하세요.')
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
