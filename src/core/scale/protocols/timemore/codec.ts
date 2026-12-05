export type CrcMode = 'msb' | 'reflected' | 'reserved-zero'

export const MAX_PAYLOAD = 128
const HEADER = 6
const OVERHEAD = 8

export interface Frame {
  opcode: number
  command: number
  payload: Uint8Array<ArrayBuffer>
}

export function crc16(bytes: Uint8Array, mode: CrcMode): number {
  if (mode === 'reserved-zero') return 0
  const reflected = mode === 'reflected'
  let crc = 0xffff
  for (const byte of bytes) {
    crc ^= reflected ? byte : byte << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = reflected
        ? (crc >>> 1) ^ (crc & 1 ? 0xa001 : 0)
        : ((crc << 1) ^ (crc & 0x8000 ? 0x8005 : 0)) & 0xffff
    }
  }
  return crc
}

export function encodeFrame(opcode: number, command: number, mode: CrcMode, payload = new Uint8Array()) {
  if (payload.length > MAX_PAYLOAD) throw new RangeError('TIMEMORE payload too long')
  const bytes = new Uint8Array(OVERHEAD + payload.length)
  bytes.set([0xa5, 0x5a, opcode, command])
  const view = new DataView(bytes.buffer)
  view.setUint16(4, payload.length)
  bytes.set(payload, HEADER)
  view.setUint16(bytes.length - 2, crc16(bytes.subarray(0, -2), mode))
  return bytes
}

export class FrameStream {
  private pending = new Uint8Array()

  constructor(private readonly mode: CrcMode | 'reserved') {}

  push(packet: DataView): Frame[] {
    const bytes = new Uint8Array(this.pending.length + packet.byteLength)
    bytes.set(this.pending)
    bytes.set(new Uint8Array(packet.buffer, packet.byteOffset, packet.byteLength), this.pending.length)
    const view = new DataView(bytes.buffer)
    const frames: Frame[] = []
    let position = 0
    for (; position + 1 < bytes.length;) {
      if (view.getUint16(position) !== 0xa55a) { position++; continue }
      if (position + HEADER > bytes.length) break
      const length = view.getUint16(position + 4)
      if (length > MAX_PAYLOAD) { position++; continue }
      const end = position + OVERHEAD + length
      if (end > bytes.length) break
      if (this.mode !== 'reserved') {
        const expected = crc16(bytes.subarray(position, end - 2), this.mode)
        if (expected !== view.getUint16(end - 2)) { position++; continue }
      }
      frames.push({
        opcode: bytes[position + 2],
        command: bytes[position + 3],
        payload: bytes.slice(position + HEADER, end - 2),
      })
      position = end
    }
    if (position === bytes.length - 1 && bytes[position] !== 0xa5) position++
    this.pending = bytes.slice(position)
    return frames
  }
}

export function measurement(frame: Frame) {
  if (frame.opcode !== 1 || frame.command !== 1 || frame.payload.length !== 9) return
  const data = new DataView(frame.payload.buffer, frame.payload.byteOffset, frame.payload.byteLength)
  const flags = data.getUint8(8)
  const timerSec = data.getUint16(6)
  if (flags > 1 || timerSec > 3599) return
  return { rawWeight: data.getInt32(0), rawFlow: data.getInt16(4), timerSec, overload: flags === 1 }
}
