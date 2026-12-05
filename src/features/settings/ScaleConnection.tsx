import { text } from '../../i18n'
import { Notice } from '../../ui/components/Notice'
import { Button } from '../../ui/components/Button'
import { scaleIsConnected, type ScaleStatus } from '../../core/scale/types'

export const bluetoothAvailable = () => window.isSecureContext && !!navigator.bluetooth

export function ScaleConnection({ status, current, busy, active, problem, choose, disconnect }: {
  status: ScaleStatus
  current?: string
  busy: boolean
  active: boolean
  problem: string
  choose: (driver: 'mock' | 'timemore') => void
  disconnect: () => void
}) {
  const canBluetooth = bluetoothAvailable()
  const connected = scaleIsConnected(status)
  const canChoose = (driver: 'mock' | 'timemore') => status.kind === 'stale' ? current === driver
    : !connected && (!active || current === driver)
  const showTimemore = canBluetooth && canChoose('timemore')
  const showMock = canChoose('mock')
  const deviceInfo = [status.manufacturer, status.model, status.firmware].filter(Boolean).join(' · ')
  const message = problem || status.message
  const failed = !!problem || status.kind === 'error'

  return <>
    {connected && <div className="scale-device">
      <div className="row-copy">
        <p>{status.name || text.scale}</p>
        <p className="row-detail">{[status.kind === 'stale' ? text.staleReading : text.connected, deviceInfo,
          status.batteryPercent !== undefined ? text.batteryPercent(status.batteryPercent) : ''].filter(Boolean).join(' · ')}</p>
      </div>
      <Button busy={busy} onClick={disconnect}>{text.disconnectScale}</Button>
    </div>}
    {message && <Notice tone={failed ? 'error' : 'neutral'}>{message}</Notice>}
    {(showTimemore || showMock) && <div className="menu-stack">
      {showTimemore && <Button variant="primary" busy={busy} onClick={() => choose('timemore')}>
        {current === 'timemore' && status.kind === 'stale' ? text.reconnectTimemore : text.connectTimemore}
      </Button>}
      {showMock && <Button variant={showTimemore || connected ? 'secondary' : 'primary'} busy={busy} onClick={() => choose('mock')}>
        {current === 'mock' && status.kind === 'stale' ? text.reconnectMock : text.connectMock}
      </Button>}
    </div>}
    {!connected && !canBluetooth && <p className="muted">{text.bluetoothHelp}</p>}
  </>
}
