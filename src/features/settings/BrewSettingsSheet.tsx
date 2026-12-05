import { Sheet } from '../../ui/components/Sheet'
import { Button } from '../../ui/components/Button'
import { Icon } from '../../ui/components/Icon'
import { Toggle } from '../../ui/components/Toggle'

export function BrewSettingsSheet({ scaleLabel, showGuide, hasRecipe, active, detectPour, openScale, toggleGuide, toggleDetectPour, close }: {
  scaleLabel?: string
  showGuide: boolean
  hasRecipe: boolean
  active: boolean
  detectPour: boolean
  openScale: () => void
  toggleGuide: (show: boolean) => void
  toggleDetectPour: (enabled: boolean) => void
  close: () => void
}) {
  return <Sheet title="설정" close={close}>
    <ul className="menu-stack settings-list">
      {scaleLabel && <li>
        <Button variant="row" className="detail-row" aria-haspopup="dialog" onClick={openScale}>
          <span>저울 관리<small>{scaleLabel}</small></span>
          <Icon name="chevron" />
        </Button>
      </li>}
      <li><Toggle label="붓기 감지로 시작" checked={detectPour} disabled={active} change={toggleDetectPour} /></li>
      {hasRecipe && <li><Toggle label="레시피 가이드" checked={showGuide} change={toggleGuide} /></li>}
    </ul>
  </Sheet>
}
