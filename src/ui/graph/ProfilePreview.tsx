import { useId } from 'react'
import { formatNumber, guideTimelineEnd, type Guide } from '../../core/recipe/recipe'
import { CHART_WIDTH, formatTime, plot, WEIGHT_LABEL_INSET } from './projection'

export function ProfilePreview({ guide, mini = false, complete = true, activeStep = -1 }: {
  guide: Guide; mini?: boolean; complete?: boolean; activeStep?: number
}) {
  const description = useId()
  const width = mini ? 105 : CHART_WIDTH
  const right = mini ? 104 : plot.right
  const left = mini ? 1 : plot.left
  const bottom = mini ? 42 : 148
  const top = mini ? 4 : 20
  const timelineY = bottom + 14
  const axisY = timelineY + 23
  const height = mini ? 45 : axisY + 5
  const x = (sec: number) => left + sec * (right - left) / Math.max(1, mini ? guide.duration : guideTimelineEnd(guide))
  const y = (g: number) => bottom - (g / Math.max(1, guide.totalG)) * (bottom - top)
  const levels = mini || !guide.totalG ? [0] : [0, guide.totalG / 2, guide.totalG]
  const endX = complete ? x(guide.duration) : right
  const endTime = complete ? formatTime(guide.duration, false) : '—'
  const endNearStart = endX < left + 64
  const activeStart = guide.stepStarts[activeStep]
  const activeEnd = guide.stepStarts[activeStep + 1] ?? guide.duration
  let labelX = -Infinity
  return <svg className={mini ? 'mini-profile' : 'profile-preview'} viewBox={`0 0 ${width} ${height}`}
    role={mini ? undefined : 'img'} aria-hidden={mini || undefined} aria-label={mini ? undefined : '레시피 누적 물량 미리보기'}
    aria-describedby={mini ? undefined : description}>
    {!mini && <desc id={description}>가이드 끝 {endTime}</desc>}
    {!mini && activeStart !== undefined && activeEnd > activeStart &&
      <rect className="preview-step-range" x={x(activeStart)} y={top} width={x(activeEnd) - x(activeStart)} height={bottom - top} />}
    {levels.map((g) => <line key={g} x1={left} x2={right} y1={y(g)} y2={y(g)} className="grid-line" />)}
    <path d={guide.points.map((point, i) => `${i ? 'L' : 'M'}${x(point.sec)} ${y(point.weightG)}`).join('')}
      className={mini ? 'profile-line mini-line' : 'profile-line'} />
    {!mini && guide.phases.map((phase, index) => <rect key={index} x={x(phase.start)} y={timelineY} height="5" rx="2.5"
      width={Math.max(0, x(phase.end) - x(phase.start) - 2.5)} className={phase.flowGps > 0 ? 'phase phase-pour' : 'phase'}
      data-active={phase.start >= activeStart && phase.start < activeEnd || undefined} />)}
    {!mini && guide.reminders.map(({ sec, text }, index) => <line key={index} className="reminder-mark"
      x1={x(sec)} x2={x(sec)} y1={timelineY - 3} y2={timelineY + 7}>
      <title>{text}</title>
    </line>)}
    {!mini && guide.pours.map((point, i) => {
      const px = x(point.sec)
      const py = y(point.weightG)
      const nearEdge = px > right - 52
      const overlapsTick = levels.some((g) => Math.abs(point.weightG - g) < .001 || (nearEdge && Math.abs(py - y(g)) < 14))
      const show = px - labelX > 43 && !overlapsTick
      if (show) labelX = px
      return <g key={i}>
        <circle cx={px} cy={py} r="3.2" className="preview-point" />
        {show && <text x={px + (nearEdge ? -5 : 5)} y={py - 8} textAnchor={nearEdge ? 'end' : 'start'}>{formatNumber(point.weightG)} g</text>}
      </g>
    })}
    {!mini && <g className="chart-weight-labels" textAnchor="end">
      {levels.map((g) => <text key={g} x={right - WEIGHT_LABEL_INSET} y={y(g) - 4}>{formatNumber(g)}</text>)}
    </g>}
    {!mini && <g aria-hidden="true" className="preview-time-axis">
      {!endNearStart && <text x={left} y={axisY}>0:00</text>}
      {complete && <line x1={endX} x2={endX} y1={timelineY + 7} y2={timelineY + 11} className="preview-end-tick" />}
      <text className="preview-time-end" x={endX} y={axisY} textAnchor={endNearStart ? 'start' : 'end'}>
        {endTime}
      </text>
    </g>}
  </svg>
}
