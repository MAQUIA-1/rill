import { text } from '../../i18n'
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
        <span className="row-copy">{text.manageScale}<small className="row-detail">{scaleLabel}</small></span>
        <Icon name="chevron" />
      </Button>
    </li>}
    <li><Toggle label={text.startOnPour} checked={detectPour} disabled={active} change={toggleDetectPour}
      description={active ? text.startOnPourLocked : undefined} /></li>
    {hasRecipe && <li><Toggle label={text.recipeGuide} checked={showGuide} change={toggleGuide} /></li>}
  </ul>
}
