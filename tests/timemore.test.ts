import { afterEach, describe, expect, it, vi } from 'vitest'
import { TimemoreDriver } from '../src/core/scale/drivers/timemore'
import { encodeFrame, FrameStream } from '../src/core/scale/protocols/timemore/codec'
import type { ScaleSample, ScaleStatus } from '../src/core/scale/types'

function gattFixture({ model = 'TES017', firmware = 'v1.0.4', unit = 0, battery = true } = {}) {
  const calls: number[] = []
  const notify = Object.assign(new EventTarget(), {
    value: undefined as DataView | undefined,
    async startNotifications() {},
  })
  function emit(opcode: number, command: number, payload: Uint8Array<ArrayBuffer>) {
    const frame = encodeFrame(opcode, command, 'reserved-zero', payload)
    new DataView(frame.buffer).setUint16(frame.length - 2, 0x1234)
    notify.value = new DataView(frame.buffer)
    notify.dispatchEvent(new Event('characteristicvaluechanged'))
  }
  let allowTare = true
  const write = {
    async writeValueWithoutResponse(bytes: Uint8Array<ArrayBuffer>) {
      const parsed = new FrameStream('reflected').push(new DataView(bytes.buffer))
      if (parsed.length !== 1) throw new Error('Unexpected command frame')
      const { opcode, command } = parsed[0]
      calls.push(command)
      if (command === 6) emit(opcode, command, Uint8Array.of(unit))
      if (command === 5 && battery) emit(opcode, command, Uint8Array.of(3, 83))
      if (command === 13 && allowTare) emit(opcode, command, Uint8Array.of(1))
    },
  }
  const info = new Map([[0x2a24, model], [0x2a26, firmware], [0x2a29, 'Fixture']])
  const server = {
    connected: false,
    async connect() { this.connected = true; return this },
    disconnect() { this.connected = false },
    async getPrimaryService(service: number) {
      if (service === 0xfff0) return { async getCharacteristic(id: number) { return id === 0xfff1 ? notify : write } }
      return { async getCharacteristic(id: number) {
        return { async readValue() { return new DataView(new TextEncoder().encode(info.get(id)).buffer) } }
      } }
    },
  }
  const device = Object.assign(new EventTarget(), { name: 'Fixture scale', gatt: server })
  const requestDevice = vi.fn(async () => device)
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
  return {
    calls,
    emit,
    requestDevice,
    suppressTare: () => { allowTare = false },
    lost: () => device.dispatchEvent(new Event('gattserverdisconnected')),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('TIMEMORE driver through simulated Web Bluetooth', () => {
  it.each(['TES017', 'TES016'])('reads weight and battery, tares and reconnects for %s', async (model) => {
    const gatt = gattFixture({ model })
    let now = 20
    const driver = new TimemoreDriver(() => now)
    const statuses: ScaleStatus[] = []
    const samples: ScaleSample[] = []
    driver.subscribeStatus((status) => statuses.push(status))
    driver.subscribe((sample) => samples.push(sample))
    await driver.connect()
    expect(statuses.at(-1)).toEqual({ kind: 'ready', name: 'Fixture scale', model, firmware: 'v1.0.4', manufacturer: 'Fixture', batteryPercent: 83 })
    expect(gatt.requestDevice).toHaveBeenCalledWith({
      acceptAllDevices: true,
      optionalServices: [0xfff0, 0x180a],
    })
    function sample() { gatt.emit(1, 1, Uint8Array.of(0xff, 0xff, 0xff, 0x85, 0, 51, 0, 52, 0)) }
    sample()
    expect(samples[0]).toEqual({ weightG: -12.3, flowGps: 5.1, deviceElapsedMs: 52000, receivedAtMs: 20, overload: false })
    gatt.emit(1, 5, Uint8Array.of(0, 0))
    gatt.emit(1, 5, Uint8Array.of(0, 101))
    expect(statuses.at(-1)?.batteryPercent).toBe(0)
    await driver.tare()
    await expect(driver.tare()).rejects.toThrow('tare')
    gatt.lost()
    sample()
    expect(statuses.at(-1)?.kind).toBe('disconnected')
    expect(samples).toHaveLength(1)
    now = 1200
    await driver.connect()
    sample()
    expect(samples).toHaveLength(2)
    expect(gatt.requestDevice).toHaveBeenCalledTimes(1)
    expect(gatt.calls).toEqual([6, 5, 13, 6, 5])
    await driver.disconnect({ forgetDevice: true })
    await driver.connect()
    expect(gatt.requestDevice).toHaveBeenCalledTimes(2)
    await driver.disconnect()
  })

  it('rejects other models and oz, and closes after a missing tare response', async () => {
    const wrongDevice = gattFixture({ model: 'TES999' })
    const wrongModel = new TimemoreDriver()
    const status = vi.fn()
    wrongModel.subscribeStatus(status)
    await wrongModel.connect()
    expect(status).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'error', message: 'Choose a supported TIMEMORE scale.' }))
    expect(wrongDevice.calls).toEqual([])
    gattFixture({ unit: 1 })
    const ounces = new TimemoreDriver()
    ounces.subscribeStatus(status)
    await ounces.connect()
    expect(status).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'error', message: expect.stringContaining('grams') }))
    const gatt = gattFixture({ firmware: 'v1.0.5', battery: false })
    vi.useFakeTimers()
    const noAck = new TimemoreDriver()
    noAck.subscribeStatus(status)
    await noAck.connect()
    expect(status).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'ready', firmware: 'v1.0.5' }))
    gatt.suppressTare()
    const expectation = expect(noAck.tare()).rejects.toThrow('did not respond')
    await vi.advanceTimersByTimeAsync(1800)
    await expectation
    expect(status).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'error' }))
  })
})
