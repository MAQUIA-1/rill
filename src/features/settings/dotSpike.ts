import { text } from '../../i18n'
import { localizeDocument } from '../../i18n/document'
import { WebBluetoothTransport } from '../../core/scale/transport/webBluetooth'
import { isSupportedTimemoreModel, timemoreGatt, timemoreInformation } from '../../core/scale/protocols/timemore/device'
import { encodeFrame, FrameStream, measurement, type CrcMode } from '../../core/scale/protocols/timemore/codec'
import { iconPaths } from '../../ui/components/iconPaths'

localizeDocument()
document.querySelector('[data-back-icon]')?.setAttribute('d', iconPaths.back)
const status = document.querySelector<HTMLElement>('#status')!
const log = document.querySelector<HTMLElement>('#log')!
const crc = document.querySelector<HTMLSelectElement>('#crc')!
const note = document.querySelector<HTMLInputElement>('#note')!
const connect = document.querySelector<HTMLButtonElement>('#connect')!
const disconnect = document.querySelector<HTMLButtonElement>('#disconnect')!
const commands = [...document.querySelectorAll<HTMLButtonElement>('[data-cmd]')]
const entries: Record<string, unknown>[] = []
const candidates: CrcMode[] = ['msb', 'reflected', 'reserved-zero']
const newStreams = () => candidates.map((mode) => ({ mode, parser: new FrameStream(mode) }))
let streams = newStreams()
let info: Record<string, unknown> = {}
let connected = false
let busy = false
let lastWrite = -Infinity

function record(entry: Record<string, unknown>) {
  entries.push({ atMs: Math.round(performance.now()), ...entry })
  if (entries.length > 10000) entries.shift()
  log.textContent = entries.slice(-12).map((row) => JSON.stringify(row)).join('\n')
}

function setControls() {
  connect.disabled = busy || connected
  disconnect.disabled = !connected
  commands.forEach((button) => { button.disabled = !connected || busy })
}

function showStatus(message: string, error = false) {
  status.setAttribute('role', error ? 'alert' : 'status')
  status.classList.toggle('notice--error', error)
  status.textContent = message
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ')
const transport = new WebBluetoothTransport(timemoreGatt, (view) => {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
  const decoded = streams.flatMap(({ mode, parser }) => parser.push(view).map((frame) => ({
    mode, opcode: frame.opcode, command: frame.command, payload: hex(frame.payload), measurement: measurement(frame),
  })))
  record({ direction: 'rx', bytes: hex(bytes), decoded })
}, () => {
  connected = false
  showStatus(text.disconnected)
  record({ event: 'link lost' })
  setControls()
})

connect.onclick = async () => {
  busy = true
  setControls()
  streams = newStreams()
  showStatus(text.connecting)
  try {
    await transport.connect()
    info = await transport.readInformation(timemoreInformation)
    connected = true
    showStatus(text.scaleConnected)
    record({ event: 'connected', info })
  } catch (error) {
    showStatus(error instanceof Error ? error.message : text.connectScaleError, true)
    record({ event: 'connection failed', error: String(error) })
  } finally {
    busy = false
    setControls()
  }
}
disconnect.onclick = () => {
  transport.disconnect()
  connected = false
  showStatus(text.disconnectScale)
  record({ event: 'disconnected' })
  setControls()
}
commands.forEach((button) => {
  button.onclick = async () => {
    const command = Number(button.dataset.cmd)
    if (!connected || busy || performance.now() - lastWrite < 1000) return
    if (command === 13 && !isSupportedTimemoreModel(info.model)) {
      showStatus(text.diagnosticTare, true)
      return
    }
    lastWrite = performance.now()
    const mode = crc.value as CrcMode
    const bytes = encodeFrame(command === 13 ? 3 : 2, command, mode)
    busy = true
    setControls()
    try {
      await transport.write(bytes)
      record({ direction: 'tx', command, mode, bytes: hex(bytes) })
    } catch (error) {
      showStatus(text.diagnosticCommandError, true)
      record({ event: 'write failed', error: String(error) })
    } finally {
      busy = false
      setControls()
    }
  }
})
document.querySelector<HTMLButtonElement>('#mark')!.onclick = () => {
  if (note.value.trim()) record({ note: note.value.trim() })
  note.value = ''
}
document.querySelector<HTMLButtonElement>('#download')!.onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'dot-capture.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
window.addEventListener('pagehide', () => transport.disconnect())
setControls()
