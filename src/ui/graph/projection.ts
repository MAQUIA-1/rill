import type { Point } from '../../core/brew/engine'

export const plot = { left: 8, right: 323, top: 47, bottom: 329 }
export const LIVE_SECONDS = 53
export type View = { leftSec: number; span: number }

export function viewport(elapsed: number, end: number, overview: number): View {
  const full = Math.max(20, end, elapsed)
  return { leftSec: (elapsed - LIVE_SECONDS / 2) * (1 - overview), span: LIVE_SECONDS + (full - LIVE_SECONDS) * overview }
}

export function projectX(view: View, sec: number) {
  return plot.left + (sec - view.leftSec) / view.span * (plot.right - plot.left)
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

export function samplePath(points: readonly Point[], view: View, elapsed: number, y: (g: number) => number) {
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
      const coordinates = `${projectX(view, point.elapsedSec).toFixed(1)} ${y(point.sample.weightG).toFixed(1)}`
      path += open ? 'L' + coordinates : 'M' + coordinates + 'h0'
      open = true
    }
    pending = false
  }

  for (let i = start; i < end; i++) {
    const point = points[i]
    if (point.breakBefore || point.sample.overload) { flush(); open = false }
    if (point.sample.overload || point.elapsedSec > elapsed) continue
    const column = Math.floor(projectX(view, point.elapsedSec))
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
