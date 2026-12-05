import { text } from '../../i18n'
import { useId, type ReactNode } from 'react'
import { formatNumber, type Guide } from '../../core/recipe/recipe'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'

export function RecipeProfile({ guide, ratio, complete = true, activeStep, activeReminder, children }: {
  guide: Guide
  ratio?: string
  complete?: boolean
  activeStep?: number
  activeReminder?: number
  children?: ReactNode
}) {
  const heading = useId()
  return <section className="screen-section recipe-profile" aria-labelledby={heading}>
    <div className="profile-heading">
      <h2 id={heading}>{text.profile}</h2>
      <div className="profile-totals">
        <div><span aria-hidden="true">{text.totalWater}</span><output aria-label={text.totalWater}>{text.weightLabel(formatNumber(guide.totalG))}</output></div>
        {ratio !== undefined && <div><span aria-hidden="true">{text.ratio}</span><output aria-label={text.brewRatio}>{ratio}</output></div>}
      </div>
    </div>
    <ProfilePreview guide={guide} complete={complete} activeStep={activeStep} activeReminder={activeReminder} />
    {children}
  </section>
}
