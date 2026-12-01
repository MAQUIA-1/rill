export interface GattTarget {
  service: number
  notify: number
  write: number
  information: number
}

export class WebBluetoothTransport {
  private device?: BluetoothDevice
  private notify?: BluetoothRemoteGATTCharacteristic
  private writer?: BluetoothRemoteGATTCharacteristic
  private connecting = false
  private generation = 0

  constructor(
    private readonly target: GattTarget,
    private readonly onBytes: (data: DataView) => void,
    private readonly onLost: () => void,
  ) {}

  async connect() {
    if (!navigator.bluetooth) throw new Error('이 브라우저에서는 Web Bluetooth를 사용할 수 없습니다.')
    if (this.connecting || this.writer) throw new Error('이미 연결 중입니다.')
    this.connecting = true
    const generation = ++this.generation
    const assertCurrent = () => {
      if (generation !== this.generation) throw new Error('연결이 취소되었습니다.')
    }
    try {
      const device = this.device ?? await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [this.target.service, this.target.information],
      })
      assertCurrent()
      this.device = device
      device.addEventListener('gattserverdisconnected', this.lost)
      const server = await device.gatt?.connect()
      if (generation !== this.generation) server?.disconnect()
      assertCurrent()
      if (!server) throw new Error('저울의 GATT 서버를 열 수 없습니다.')
      const service = await server.getPrimaryService(this.target.service)
      const notify = await service.getCharacteristic(this.target.notify)
      const writer = await service.getCharacteristic(this.target.write)
      assertCurrent()
      this.notify = notify
      notify.addEventListener('characteristicvaluechanged', this.receive)
      await notify.startNotifications()
      assertCurrent()
      this.writer = writer
      return { name: device.name }
    } catch (error) {
      if (generation === this.generation) {
        this.disconnect()
        this.device = undefined
      }
      throw error
    } finally {
      this.connecting = false
    }
  }

  async readInformation(fields: Record<string, number>) {
    const values: Record<string, string> = {}
    try {
      const information = await this.device?.gatt?.getPrimaryService(this.target.information)
      if (!information) return values
      for (const [key, uuid] of Object.entries(fields)) {
        try {
          const characteristic = await information.getCharacteristic(uuid)
          values[key] = new TextDecoder().decode(await characteristic.readValue()).replace(/\0+$/, '').trim()
        } catch {
          // Device Information characteristics are optional.
        }
      }
    } catch {
      // Some firmwares omit the Device Information service.
    }
    return values
  }

  async write(bytes: Uint8Array<ArrayBuffer>) {
    if (!this.writer) throw new Error('저울이 연결되어 있지 않습니다.')
    await this.writer.writeValueWithoutResponse(bytes)
  }

  disconnect(forget = false) {
    this.generation++
    this.notify?.removeEventListener('characteristicvaluechanged', this.receive)
    this.device?.removeEventListener('gattserverdisconnected', this.lost)
    this.notify = undefined
    this.writer = undefined
    if (this.device?.gatt?.connected) this.device.gatt.disconnect()
    if (forget) this.device = undefined
  }

  private receive = (event: Event) => {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value
    if (value) this.onBytes(value)
  }

  private lost = () => {
    this.disconnect()
    this.onLost()
  }
}
