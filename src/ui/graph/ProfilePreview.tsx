import { formatNumber, guideTimelineEnd, type Guide } from '../../core/recipe/recipe'

export function ProfilePreview({ guide, mini = false }: { guide: Guide; mini?: boolean }) {
  const width = mini ? 105 : 360
  const right = mini ? 104 : 320
  const left = mini ? 1 : 8
  const height = mini ? 45 : 205
  const bottom = mini ? 42 : 176
  const top = mini ? 4 : 22
  const x = (sec: number) => left + sec * (right - left) / Math.max(1, mini ? guide.duration : guideTimelineEnd(guide))
  const y = (g: number) => bottom - (g / Math.max(1, guide.totalG)) * (bottom - top)
  const levels = mini || !guide.totalG ? [0] : [0, guide.totalG / 2, guide.totalG]
  let labelX = -Infinity
  return <svg className={mini ? 'mini-profile' : 'profile-preview'} viewBox={`0 0 ${width} ${height}`}
    role={mini ? undefined : 'img'} aria-hidden={mini || undefined} aria-label={mini ? undefined : '레시피 누적 물량 미리보기'}>
    {levels.map((g) => <g key={g}>
      <path d={`M${left} ${y(g)}H${right}`} className="grid-line" />
      {!mini && <text x="355" y={y(g) + 4} textAnchor="end">{formatNumber(g)}</text>}
    </g>)}
    <path d={guide.points.map((point, i) => `${i ? 'L' : 'M'}${x(point.sec)} ${y(point.weightG)}`).join('')}
      className={mini ? 'actual-line mini-line' : 'actual-line'} />
    {!mini && guide.phases.map((phase, index) => <rect key={index} x={x(phase.start)} y="190" height="5" rx="2.5"
      width={Math.max(0, x(phase.end) - x(phase.start) - 2.5)} className={phase.flowGps > 0 ? 'phase phase-pour' : 'phase'} />)}
    {!mini && guide.reminders.map(({ sec, text }, index) => <line key={index} className="reminder-mark" x1={x(sec)} x2={x(sec)} y1="187" y2="197">
      <title>{text}</title>
    </line>)}
    {!mini && guide.pours.map((point, i) => {
      const px = x(point.sec)
      const show = px - labelX > 43
      if (show) labelX = px
      return <g key={i}>
        <circle cx={px} cy={y(point.weightG)} r="3.7" className="preview-point" />
        {show && <text x={px > 300 ? px - 5 : px + 5} y={y(point.weightG) - 8} textAnchor={px > 300 ? 'end' : 'start'}>{formatNumber(point.weightG)} g</text>}
      </g>
    })}
  </svg>
}
