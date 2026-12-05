import { Sheet } from '../../ui/components/Sheet'
import { Button } from '../../ui/components/Button'
import type { ScaleStatus } from '../../core/scale/types'

export const bluetoothAvailable = () => window.isSecureContext && !!navigator.bluetooth

export function ScaleSheet({ status, current, busy, supportsDot, active, problem, choose, disconnect, close }: {
  status: ScaleStatus
  current?: string
  busy: boolean
  supportsDot: boolean
  active: boolean
  problem: string
  choose: (driver: 'mock' | 'dot') => void
  disconnect: () => void
  close: () => void
}) {
  const canBluetooth = bluetoothAvailable()
  const connected = status.kind === 'ready' || status.kind === 'stale'
  const showDot = canBluetooth && supportsDot && (!active || current === 'dot') && !(current === 'dot' && status.kind === 'ready')
  const showMock = (!active || current === 'mock') && !(current === 'mock' && status.kind === 'ready')
  const deviceInfo = [status.manufacturer, status.model, status.firmware].filter(Boolean).join(' · ')
  const message = problem || status.message
  const failed = !!problem || status.kind === 'error'

  return <Sheet title="저울 연결" close={close}>
    {connected && <div className="scale-device">
      <div>
        <p className="device-name">{status.name || '저울'}</p>
        <p className="muted">{[status.kind === 'stale' ? '측정 갱신 지연' : '연결됨', deviceInfo,
          status.batteryPercent !== undefined ? `배터리 ${status.batteryPercent}%` : ''].filter(Boolean).join(' · ')}</p>
      </div>
      <Button disabled={busy} onClick={disconnect}>연결 해제</Button>
    </div>}
    {message && <p className={failed ? 'notice notice--error' : 'notice'} role={failed ? 'alert' : 'status'}>{message}</p>}
    {(showDot || showMock) && <div className="actions">
      {showDot && <Button variant="primary" disabled={busy} onClick={() => choose('dot')}>
        {current === 'dot' && status.kind === 'stale' ? 'Bluetooth 저울 재연결' : 'Bluetooth 저울 연결'}
      </Button>}
      {showMock && <Button variant={showDot || connected ? 'secondary' : 'primary'} disabled={busy} onClick={() => choose('mock')}>
        {current === 'mock' && status.kind === 'stale' ? 'Mock 저울 재연결' : 'Mock 저울 연결'}
      </Button>}
    </div>}
    {!connected && !canBluetooth && <p className="muted">실제 저울을 연결하려면 HTTPS에서 Android Chrome으로 열어주세요.</p>}
    {!connected && canBluetooth && !supportsDot && <p className="muted">TIMEMORE DOT 실기기 검증 대기 중</p>}
  </Sheet>
}
