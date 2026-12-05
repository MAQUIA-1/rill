import { text } from '../../i18n'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { formatNumber, guideTimelineEnd, type Guide } from '../../core/recipe/recipe'
import { CHART_WIDTH, formatTime, plot, reminderMarker, WEIGHT_LABEL_INSET } from './projection'

const timeLabelGap = 42

export function ProfilePreview({ guide, mini = false, complete = true, activeStep = -1, activeReminder = -1 }: {
  guide: Guide; mini?: boolean; complete?: boolean; activeStep?: number; activeReminder?: number
}) {
  const description = useId()
  const svg = useRef<SVGSVGElement>(null)
  const width = mini ? 105 : CHART_WIDTH
  const [unitsPerPixel, setUnitsPerPixel] = useState(1)
  const hasReminders = !mini && guide.reminders.length > 0
  useLayoutEffect(() => {
    if (!hasReminders) return
    const node = svg.current!
    const update = (pixelWidth: number) => { if (pixelWidth > 0) setUnitsPerPixel(width / pixelWidth) }
    update(node.getBoundingClientRect().width)
    const resize = new ResizeObserver(([entry]) => update(entry.contentRect.width))
    resize.observe(node)
    return () => resize.disconnect()
  }, [hasReminders, width])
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
  const stepEnds = mini ? [] : [...new Set(guide.stepStarts.slice(1))]
    .filter((sec) => sec > 0 && sec < guide.duration)
    .map((sec) => ({ sec, px: x(sec), time: formatTime(sec, false) }))
  const labeledEnds = new Set<number>()
  const occupied = endNearStart ? [endX] : [left, endX]
  const addTimeLabel = ({ sec, px }: typeof stepEnds[number]) => {
    if (occupied.some((other) => Math.abs(px - other) < timeLabelGap)) return
    labeledEnds.add(sec)
    occupied.push(px)
  }
  const activeBoundary = stepEnds.find(({ sec }) => sec === activeEnd)
  if (activeBoundary) addTimeLabel(activeBoundary)
  stepEnds.forEach(addTimeLabel)
  let labelX = -Infinity
  return <svg ref={svg} className={mini ? 'mini-profile' : 'profile-preview'} viewBox={`0 0 ${width} ${height}`}
    role={mini ? undefined : 'img'} aria-hidden={mini || undefined} aria-label={mini ? undefined : text.previewChart}
    aria-describedby={mini ? undefined : description}>
    {!mini && <desc id={description}>
      {stepEnds.length > 0 && `${text.stepBoundaryTimes(stepEnds.map(({ time }) => time).join(', '))} `}
      {text.guideEndTime(endTime)}
    </desc>}
    {!mini && activeStart !== undefined && activeEnd > activeStart &&
      <rect className="preview-step-range" x={x(activeStart)} y={top} width={x(activeEnd) - x(activeStart)} height={bottom - top} />}
    {levels.map((g) => <line key={g} x1={left} x2={right} y1={y(g)} y2={y(g)} className="grid-line" />)}
    {stepEnds.map(({ sec, px, time }) => <line key={sec} className="preview-step-divider" x1={px} x2={px}
      y1={top} y2={timelineY + 5}>
      <title>{time}</title>
    </line>)}
    <path d={guide.points.map((point, i) => `${i ? 'L' : 'M'}${x(point.sec)} ${y(point.weightG)}`).join('')}
      className={mini ? 'profile-line mini-line' : 'profile-line'} />
    {!mini && guide.phases.map((phase, index) => <rect key={index} x={x(phase.start)} y={timelineY} height="5" rx="2.5"
      width={Math.max(0, x(phase.end) - x(phase.start) - 2.5)} className={phase.flowGps > 0 ? 'phase phase-pour' : 'phase'}
      data-active={phase.start >= activeStart && phase.start < activeEnd || undefined} />)}
    {!mini && guide.reminders.map(({ sec, text }, index) => <rect key={index}
      {...reminderMarker(x(sec), timelineY + 2.5, activeReminder === index, unitsPerPixel)}>
      <title>{text}</title>
    </rect>)}
    {!mini && guide.pours.map((point, i) => {
      const px = x(point.sec)
      const py = y(point.weightG)
      const nearEdge = px > right - 52
      const overlapsTick = levels.some((g) => Math.abs(point.weightG - g) < .001 || (nearEdge && Math.abs(py - y(g)) < 14))
      const show = px - labelX > 43 && !overlapsTick
      if (show) labelX = px
      return <g key={i}>
        <circle cx={px} cy={py} r="3.2" className="preview-point" />
        {show && <text x={px + (nearEdge ? -5 : 5)} y={py - 8} textAnchor={nearEdge ? 'end' : 'start'}>{text.weightLabel(formatNumber(point.weightG))}</text>}
      </g>
    })}
    {!mini && <g className="chart-weight-labels" textAnchor="end">
      {levels.map((g) => <text key={g} x={right - WEIGHT_LABEL_INSET} y={y(g) - 4}>{formatNumber(g)}</text>)}
    </g>}
    {!mini && <g aria-hidden="true" className="preview-time-axis">
      {!endNearStart && <text x={left} y={axisY}>0:00</text>}
      {stepEnds.filter(({ sec }) => labeledEnds.has(sec)).map(({ sec, px, time }) =>
        <text key={sec} className="preview-step-time" x={px} y={axisY} textAnchor="middle">{time}</text>)}
      <text className="preview-time-end" x={endX} y={axisY} textAnchor={endNearStart ? 'start' : 'end'}>
        {endTime}
      </text>
    </g>}
  </svg>
}
