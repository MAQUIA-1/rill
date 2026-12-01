import { Sheet } from '../../ui/components/Sheet'
import type { ScaleStatus } from '../../core/scale/types'

export const bluetoothAvailable = () => window.isSecureContext && !!navigator.bluetooth

export function BrewSettingsSheet({ mode, status, current, showGuide, hasRecipe, busy, supportsDot, active, detectPour, choose, disconnect, toggleGuide, toggleDetectPour, close }: {
  mode: 'settings' | 'connect'
  status: ScaleStatus
  current?: string
  showGuide: boolean
  hasRecipe: boolean
  busy: boolean
  supportsDot: boolean
  active: boolean
  detectPour: boolean
  choose: (driver: 'mock' | 'dot') => void
  disconnect: () => void
  toggleGuide: (show: boolean) => void
  toggleDetectPour: (enabled: boolean) => void
  close: () => void
}) {
  const canBluetooth = bluetoothAvailable()
  const connected = status.kind === 'ready' || status.kind === 'stale'
  const deviceInfo = [status.manufacturer, status.model, status.firmware].filter(Boolean).join(' · ')
  return <Sheet title={mode === 'settings' ? '설정' : '저울 연결'} close={close}>
    {status.name && <p className="device-name">{status.name}</p>}
    {deviceInfo && <p className="muted">{deviceInfo}</p>}
    {status.batteryPercent !== undefined && <p className="muted">배터리 {status.batteryPercent}%</p>}
    {status.message && <p role="status" className="notice">{status.message}</p>}
    {!canBluetooth && <p className="muted">이 환경에서 Bluetooth 저울을 연결할 수 없습니다. 실제 연결에는 HTTPS의 Android Chrome이 필요합니다.</p>}
    {canBluetooth && !supportsDot && <p className="muted">TIMEMORE DOT 실기기 검증 대기 중</p>}
    <div className="sheet-actions">
      {canBluetooth && supportsDot && (!active || current === 'dot') && <button className="secondary" disabled={busy || (current === 'dot' && status.kind === 'ready')} onClick={() => choose('dot')}>Bluetooth 저울 연결</button>}
      {(!active || current === 'mock') && <button className="secondary" disabled={busy ||
        (current === 'mock' && status.kind === 'ready')} onClick={() => choose('mock')}>Mock 저울 연결</button>}
      {connected && <button className="text-button" disabled={busy} onClick={disconnect}>연결 해제</button>}
    </div>
    {mode === 'settings' && <label className="toggle-row"><span>붓기 감지로 시작</span>
      <input type="checkbox" checked={detectPour} disabled={active} onChange={(event) => toggleDetectPour(event.currentTarget.checked)} />
    </label>}
    {mode === 'settings' && hasRecipe && <label className="toggle-row"><span>레시피 가이드</span>
      <input type="checkbox" checked={showGuide} onChange={(event) => toggleGuide(event.currentTarget.checked)} />
    </label>}
  </Sheet>
}
