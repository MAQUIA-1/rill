import { useId, type ReactNode } from 'react'
import { formatNumber, type Guide } from '../../core/recipe/recipe'
import { ProfilePreview } from '../../ui/graph/ProfilePreview'

export function RecipeProfile({ guide, ratio, complete = true, activeStep, children }: {
  guide: Guide
  ratio?: string
  complete?: boolean
  activeStep?: number
  children?: ReactNode
}) {
  const heading = useId()
  return <section className="screen-section recipe-profile" aria-labelledby={heading}>
    <div className="profile-heading">
      <h2 id={heading}>추출 프로파일</h2>
      <div className="profile-totals">
        <div><span aria-hidden="true">총 물량</span><output aria-label="총 물량">{formatNumber(guide.totalG)} g</output></div>
        {ratio !== undefined && <div><span aria-hidden="true">비율</span><output aria-label="브루잉 비율">{ratio}</output></div>}
      </div>
    </div>
    <ProfilePreview guide={guide} complete={complete} activeStep={activeStep} />
    {children}
  </section>
}
