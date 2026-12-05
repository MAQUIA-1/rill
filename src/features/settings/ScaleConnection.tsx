import { text } from '../../i18n'
import { Notice } from '../../ui/components/Notice'
import { Button } from '../../ui/components/Button'
import type { ScaleStatus } from '../../core/scale/types'

export const bluetoothAvailable = () => window.isSecureContext && !!navigator.bluetooth

export function ScaleConnection({ status, current, busy, supportsDot, active, problem, choose, disconnect }: {
  status: ScaleStatus
  current?: string
  busy: boolean
  supportsDot: boolean
  active: boolean
  problem: string
  choose: (driver: 'mock' | 'dot') => void
  disconnect: () => void
}) {
  const canBluetooth = bluetoothAvailable()
  const connected = status.kind === 'ready' || status.kind === 'stale'
  const showDot = canBluetooth && supportsDot && (!active || current === 'dot') && !(current === 'dot' && status.kind === 'ready')
  const showMock = (!active || current === 'mock') && !(current === 'mock' && status.kind === 'ready')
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
    {(showDot || showMock) && <div className="menu-stack">
      {showDot && <Button variant="primary" busy={busy} onClick={() => choose('dot')}>
        {current === 'dot' && status.kind === 'stale' ? text.reconnectBluetooth : text.connectBluetooth}
      </Button>}
      {showMock && <Button variant={showDot || connected ? 'secondary' : 'primary'} busy={busy} onClick={() => choose('mock')}>
        {current === 'mock' && status.kind === 'stale' ? text.reconnectMock : text.connectMock}
      </Button>}
    </div>}
    {!connected && !canBluetooth && <p className="muted">{text.bluetoothHelp}</p>}
    {!connected && canBluetooth && !supportsDot && <p className="muted">{text.dotPending}</p>}
  </>
}
