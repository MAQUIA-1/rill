import { Button } from '../../ui/components/Button'
import { Icon } from '../../ui/components/Icon'
import { Toggle } from '../../ui/components/Toggle'

export function BrewSettings({ scaleLabel, showGuide, hasRecipe, active, detectPour, openScale, toggleGuide, toggleDetectPour }: {
  scaleLabel?: string
  showGuide: boolean
  hasRecipe: boolean
  active: boolean
  detectPour: boolean
  openScale: () => void
  toggleGuide: (show: boolean) => void
  toggleDetectPour: (enabled: boolean) => void
}) {
  return <ul className="menu-stack settings-list">
    {scaleLabel && <li>
      <Button variant="row" className="settings-device" data-sheet-focus="" aria-haspopup="dialog" onClick={openScale}>
        <span className="row-copy">저울 관리<small className="row-detail">{scaleLabel}</small></span>
        <Icon name="chevron" />
      </Button>
    </li>}
    <li><Toggle label="붓기 감지로 시작" checked={detectPour} disabled={active} change={toggleDetectPour}
      description={active ? '추출이 끝나면 변경할 수 있어요.' : undefined} /></li>
    {hasRecipe && <li><Toggle label="레시피 가이드" checked={showGuide} change={toggleGuide} /></li>}
  </ul>
}
