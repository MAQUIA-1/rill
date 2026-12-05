import type { Point } from '../../core/brew/engine'
import type { Guide } from '../../core/recipe/recipe'

export const CHART_WIDTH = 360
export const WEIGHT_LABEL_INSET = 5
export const plot = { left: 8, right: CHART_WIDTH - 8, top: 47, bottom: 329 }
export const LIVE_SECONDS = 53
export type View = { leftSec: number; span: number }

export function reminderMarker(x: number, centerY: number, active: boolean, unitsPerPixel: number) {
  const width = 4.5 * unitsPerPixel
  const height = 15 * unitsPerPixel
  return { x: x - width / 2, y: centerY - height / 2, width, height, rx: width / 2, className: 'reminder-mark', 'data-active': String(active) }
}

export function viewport(elapsed: number, end: number, overview: number, focusSec = elapsed): View {
  const full = Math.max(20, end, elapsed)
  return { leftSec: (focusSec - LIVE_SECONDS / 2) * (1 - overview), span: LIVE_SECONDS + (full - LIVE_SECONDS) * overview }
}

export function projectX(view: View, sec: number, { left, right }: Pick<typeof plot, 'left' | 'right'> = plot) {
  return left + (sec - view.leftSec) / view.span * (right - left)
}

export function formatTime(sec: number, padMinutes = true) {
  const total = Math.floor(Math.max(0, sec))
  return String(Math.floor(total / 60)).padStart(padMinutes ? 2 : 1, '0') + ':' + String(total % 60).padStart(2, '0')
}

function lowerBound(points: readonly Point[], time: number) {
  let low = 0
  let high = points.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (points[mid].elapsedSec < time) low = mid + 1
    else high = mid
  }
  return low
}

type WeightRange = { min: number; max: number }
const MIN_WEIGHT_SPAN = 120
const MAX_GUIDE_OFFSET = 80
const WEIGHT_BAND = 20

export function overviewWeightRange(limits: WeightRange, guide?: Guide): WeightRange {
  const min = Math.min(0, limits.min)
  const max = Math.max(0, limits.max, guide?.totalG ?? 0)
  const padding = Math.max(10, (max - min) * 0.07)
  return {
    min: min < 0 ? Math.floor((min - padding) / WEIGHT_BAND) * WEIGHT_BAND : 0,
    max: Math.max(MIN_WEIGHT_SPAN, Math.ceil((max + padding) / WEIGHT_BAND) * WEIGHT_BAND),
  }
}

function guideWeightAt(points: Guide['points'], time: number) {
  const next = points.findIndex((point) => point.sec > time)
  if (next < 0) return points.at(-1)?.weightG ?? 0
  if (next === 0) return points[0].weightG
  const a = points[next - 1]
  const b = points[next]
  return a.weightG + (b.weightG - a.weightG) * (time - a.sec) / (b.sec - a.sec)
}

export function liveWeightRange(points: readonly Point[], view: View, guide?: Guide, previous?: WeightRange): WeightRange {
  const end = view.leftSec + view.span
  const startIndex = lowerBound(points, view.leftSec)
  let min = Infinity
  let max = -Infinity
  for (let i = startIndex; i < points.length && points[i].elapsedSec <= end; i++) {
    const point = points[i]
    if (point.sample.overload) continue
    min = Math.min(min, point.sample.weightG)
    max = Math.max(max, point.sample.weightG)
  }
  if (startIndex === 0 && view.leftSec <= 0) {
    min = Math.min(0, min)
    max = Math.max(0, max)
  }
  if (guide) {
    // The guide is cumulative. Its visible limits are at the two time edges.
    const startWeight = guideWeightAt(guide.points, view.leftSec)
    const endWeight = guideWeightAt(guide.points, end)
    if (max === -Infinity) {
      min = startWeight
      max = endWeight
    } else {
      min = Math.min(min, Math.max(min - MAX_GUIDE_OFFSET, startWeight))
      max = Math.max(max, Math.min(max + MAX_GUIDE_OFFSET, endWeight))
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: MIN_WEIGHT_SPAN }

  const midpoint = (min + max) / 2
  const halfSpan = Math.max(MIN_WEIGHT_SPAN / 2, (max - min) / 2 + 12)
  const lowerBand = Math.floor((midpoint - halfSpan) / WEIGHT_BAND) * WEIGHT_BAND
  const lower = min >= 0 ? Math.max(0, lowerBand) : lowerBand
  const upper = Math.max(lower + MIN_WEIGHT_SPAN, Math.ceil((midpoint + halfSpan) / WEIGHT_BAND) * WEIGHT_BAND)
  // Keep small variations around a band boundary from rocking the vertical axis.
  if (previous && Math.abs(lower - previous.min) <= WEIGHT_BAND && Math.abs(upper - previous.max) <= WEIGHT_BAND
    && min >= previous.min + (previous.min === 0 ? 0 : 8) && max <= previous.max - 8) return previous
  return { min: lower, max: upper }
}

export function weightTickStep(span: number) {
  const step = span / 5
  const magnitude = 10 ** Math.floor(Math.log10(step))
  return magnitude * ([1, 2, 2.5, 5].find((factor) => factor * magnitude >= step) ?? 10)
}

export function samplePath(points: readonly Point[], view: View, elapsed: number, y: (g: number) => number, x = (sec: number) => projectX(view, sec)) {
  const start = Math.max(0, lowerBound(points, view.leftSec) - 1)
  const end = Math.min(points.length, lowerBound(points, Math.min(elapsed + 1e-9, view.leftSec + view.span + 0.3)))
  let path = ''
  let open = false
  let bucket = Number.NaN
  let first = start
  let last = start
  let min = start
  let max = start
  let pending = false

  function flush() {
    if (!pending) return
    for (const i of [...new Set([first, min, max, last])].sort((a, b) => a - b)) {
      const point = points[i]
      const coordinates = `${x(point.elapsedSec).toFixed(1)} ${y(point.sample.weightG).toFixed(1)}`
      path += open ? 'L' + coordinates : 'M' + coordinates + 'h0'
      open = true
    }
    pending = false
  }

  for (let i = start; i < end; i++) {
    const point = points[i]
    if (point.breakBefore || point.sample.overload) { flush(); open = false }
    if (point.sample.overload || point.elapsedSec > elapsed) continue
    const column = Math.floor(x(point.elapsedSec))
    if (!pending || column !== bucket) {
      flush()
      bucket = column
      first = last = min = max = i
      pending = true
    } else {
      last = i
      if (point.sample.weightG < points[min].sample.weightG) min = i
      if (point.sample.weightG > points[max].sample.weightG) max = i
    }
  }
  flush()
  return path
}
