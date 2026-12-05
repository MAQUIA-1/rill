import { text } from '../../i18n'
import { memo, useEffect, useId, useRef, type PointerEvent } from 'react'
import type { BrewEngine, Point } from '../../core/brew/engine'
import { formatNumber, guideTimelineEnd, reminderWindow, type Guide } from '../../core/recipe/recipe'
import { animateVisible } from '../motion/animation'
import { measurementDisplay } from './measurement'
import { CHART_WIDTH, formatTime, LIVE_SECONDS, liveWeightRange, overviewWeightRange, plot, projectX, reminderMarker, samplePath, viewport, WEIGHT_LABEL_INSET, weightTickStep, type View } from './projection'

type Review = { sec?: number; point?: Point; duration: number; seek: (sec: number) => void }
type Props = { engine: BrewEngine; guide?: Guide; showGuide: boolean; overview: boolean; review?: Review }
const ns = 'http://www.w3.org/2000/svg'
const center = (plot.left + plot.right) / 2
const edgeInset = CHART_WIDTH - plot.right
const referenceHeight = 405
const needleBottom = 351
const timelineCenter = 346.5

function set(node: SVGElement, props: Record<string, string | number>) {
  for (const [key, value] of Object.entries(props)) {
    const str = String(value)
    if (node.getAttribute(key) !== str) node.setAttribute(key, str)
  }
}

type Mark = { tag: 'line' | 'text' | 'rect'; props: Record<string, string | number>; label?: string }

function reconcile(parent: SVGGElement, marks: Mark[]) {
  marks.forEach(({ tag, props, label }, index) => {
    let node = parent.children[index] as SVGElement | undefined
    if (node?.localName !== tag) {
      const next = document.createElementNS(ns, tag)
      if (node) parent.replaceChild(next, node)
      else parent.append(next)
      node = next
    }
    set(node, props)
    if (label !== undefined && node.textContent !== label) node.textContent = label
  })
  while (parent.children.length > marks.length) parent.lastElementChild?.remove()
}

export const LiveChart = memo(function LiveChart({ engine, guide, showGuide, overview, review }: Props) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const options = useRef({ guide, showGuide, overview, review })
  const chartBox = useRef({ width: CHART_WIDTH, right: plot.right, bottom: plot.bottom, unitsPerPixel: 1 })
  const renderedView = useRef<View | undefined>(undefined)
  const pan = useRef<{ pointerId: number; clientX: number; sec: number; secondsPerPixel: number } | undefined>(undefined)
  const wake = useRef<() => void>(() => {})
  useEffect(() => {
    options.current = { guide, showGuide, overview, review }
    wake.current()
  }, [guide, showGuide, overview, review])

  useEffect(() => {
    const node = svg.current!
    const plotClip = node.querySelector<SVGRectElement>('[data-plot-clip]')!
    const timeClip = node.querySelector<SVGRectElement>('[data-time-clip]')!
    const timelineLayout = node.querySelector<SVGGElement>('[data-time-layout]')!
    const horizontal = node.querySelector<SVGGElement>('[data-y-grid]')!
    const weightLabels = node.querySelector<SVGGElement>('[data-y]')!
    const vertical = node.querySelector<SVGGElement>('[data-x]')!
    const markers = node.querySelector<SVGGElement>('[data-labels]')!
    const timeline = node.querySelector<SVGGElement>('[data-timeline]')!
    const reminderMarks = node.querySelector<SVGGElement>('[data-reminders]')!
    const ticks = node.querySelector<SVGGElement>('[data-ticks]')!
    const hint = node.querySelector<SVGPathElement>('[data-guide]')!
    const line = node.querySelector<SVGPathElement>('[data-actual]')!
    const endpoint = node.querySelector<SVGGElement>('[data-endpoint]')!
    const needle = node.querySelector<SVGLineElement>('[data-needle]')!
    const clock = node.querySelector<SVGTextElement>('[data-clock]')!
    let zoom = Number(options.current.overview)
    let from = zoom
    let goal = zoom
    let changed = 0
    let live: ReturnType<typeof liveWeightRange> | undefined
    let range: typeof live
    let last = 0
    let previousTail: Point | undefined
    let displayedWeight: number | undefined
    let wasLive = false
    const animation = animateVisible(node, (now, reduced) => {
      const { width, right, bottom: plotBottom, unitsPerPixel } = chartBox.current
      const { guide: model, showGuide, overview, review } = options.current
      const guide = showGuide ? model : undefined
      const state = engine.snapshot()
      const elapsed = engine.elapsed(now)
      const limits = engine.limits
      const tail = engine.lastMeasuredPoint
      const dt = Math.min(48, now - (last || now))
      last = now
      const next = Number(overview)
      if (next !== goal) { from = zoom; goal = next; changed = now }
      const progress = reduced ? 1 : Math.min(1, (now - changed) / 300)
      zoom = from + (goal - from) * (1 - (1 - progress) ** 3)
      const timelineEnd = guide ? guideTimelineEnd(guide) : model?.duration ?? 0
      const cursorSec = review?.sec ?? elapsed
      const view = viewport(elapsed, timelineEnd, zoom, cursorSec)
      renderedView.current = view
      if (zoom < 1) live = liveWeightRange(engine.samples, viewport(elapsed, timelineEnd, 0, cursorSec), guide, live)
      const full = zoom > 0 ? overviewWeightRange(limits, guide) : undefined
      const blend = (key: 'min' | 'max') => (live?.[key] ?? 0) * (1 - zoom) + (full?.[key] ?? 0) * zoom
      const targetLow = blend('min')
      const targetHigh = blend('max')
      const rangeEase = reduced ? 1 : 1 - Math.exp(-dt / 180)
      const approach = (from: number, to: number) => Math.abs(from - to) < 0.05 ? to : from + (to - from) * rangeEase
      const low = approach(range?.min ?? targetLow, targetLow)
      const high = approach(range?.max ?? targetHigh, targetHigh)
      range = { min: low, max: high }
      // Keep the live cursor visible while the vertical scale catches up.
      const measured = tail?.sample.weightG
      const tailVisible = tail && tail.elapsedSec >= view.leftSec && tail.elapsedSec <= view.leftSec + view.span
      const visibleLow = tailVisible && measured !== undefined ? Math.min(low, measured) : low
      const visibleHigh = tailVisible && measured !== undefined ? Math.max(high, measured) : high
      const ease = reduced ? 1 : 1 - Math.exp(-dt / 60)
      const x = (sec: number) => projectX(view, sec, { left: plot.left, right })
      const y = (g: number) => plotBottom - (g - visibleLow) / (visibleHigh - visibleLow) * (plotBottom - plot.top)
      const cursor = zoom === 0 ? (plot.left + right) / 2 : x(cursorSec)
      const tickStep = weightTickStep(visibleHigh - visibleLow)
      const weights: number[] = []
      for (let g = Math.ceil(visibleLow / tickStep) * tickStep; g <= visibleHigh; g += tickStep) weights.push(g)
      reconcile(horizontal, weights.map((g) => ({
        tag: 'line', props: { x1: plot.left, x2: right, y1: y(g), y2: y(g), class: 'grid-line' },
      })))
      reconcile(weightLabels, weights.map((g) => ({
        tag: 'text', props: { x: right - WEIGHT_LABEL_INSET, y: Math.max(plot.top + 10, y(g) - 4) }, label: String(g),
      })))
      const tStep = [5, 10, 15, 20, 30, 40, 60, 120, 300, 600, 1200, 3600].find((step) => view.span / step <= 6) ?? Math.ceil(view.span / 18000) * 3600
      const times: number[] = []
      for (let sec = Math.max(0, Math.ceil(view.leftSec / tStep) * tStep); sec <= view.leftSec + view.span; sec += tStep) times.push(sec)
      reconcile(ticks, times.map((time) => {
        const px = x(time)
        const anchor = px < plot.left + 15 ? 'start' : px > right - 15 ? 'end' : 'middle'
        return { tag: 'text', props: { x: px, y: 394, 'text-anchor': anchor }, label: formatTime(time, false) }
      }))
      reconcile(vertical, times.map((time) => ({
        tag: 'line', props: { x1: x(time), x2: x(time), y1: plot.top, y2: plotBottom, class: 'grid-line vertical' },
      })))
      set(hint, { d: (guide?.points ?? []).map(({ sec, weightG }, i) => `${i ? 'L' : 'M'}${x(sec).toFixed(1)} ${y(weightG).toFixed(1)}`).join('') })
      let lastLabel = -Infinity
      reconcile(markers, (guide?.pours ?? []).flatMap(({ sec, weightG }): Mark[] => {
        const px = x(sec)
        if (px < plot.left + 2 || px > right - 37 || px - lastLabel < 43 || weightG < visibleLow || weightG > visibleHigh || weights.some((g) => Math.abs(g - weightG) < 0.001)) return []
        lastLabel = px
        return [{ tag: 'text', props: { x: px + 4, y: Math.max(plot.top + 10, y(weightG) - 9) }, label: text.weightLabel(formatNumber(weightG)) }]
      }))
      reconcile(timeline, (guide?.phases ?? []).flatMap((phase): Mark[] => {
        const start = Math.max(plot.left, x(phase.start))
        const end = Math.min(right, x(phase.end) - 2.5)
        if (end <= start) return []
        const active = cursorSec >= phase.start && cursorSec < phase.end
        const pouring = phase.flowGps > 0
        const height = active ? 7 : 5
        const result: Mark[] = [{ tag: 'rect', props: {
          x: start, y: timelineCenter - height / 2, width: end - start, height, rx: height / 2,
          class: `phase ${pouring ? 'phase-pour' : ''} ${active ? 'phase-active' : ''}`,
        } }]
        const capacity = Math.floor((end - start - 4) / 10.5)
        if (capacity >= 2) {
          const letters = [...phase.label]
          const label = letters.length <= capacity ? phase.label : letters.slice(0, capacity - 1).join('') + '…'
          result.push({ tag: 'text', props: { x: (start + end) / 2, y: 368 }, label })
        }
        return result
      }))
      const reminders = guide?.reminders ?? []
      const activeReminder = (state.stage === 'brewing' || review) && reminders.length
        ? reminderWindow(reminders, cursorSec).active?.sec : undefined
      reconcile(reminderMarks, reminders.flatMap(({ sec }): Mark[] => {
        const px = x(sec)
        if (px < plot.left || px > right) return []
        const { className, ...marker } = reminderMarker(px, timelineCenter, sec === activeReminder, unitsPerPixel)
        return [{ tag: 'rect', props: { ...marker, class: className } }]
      }))
      set(line, { d: samplePath(engine.samples, view, elapsed, y, x) })
      const reviewing = review?.sec !== undefined
      const measurement = measurementDisplay(state, reviewing ? review.point ?? null : undefined).kind
      const current = state.stage === 'brewing' && measurement === 'current'
      const marker = reviewing ? review.point : tail
      if (marker) {
        const measured = marker.sample.weightG
        const previous = displayedWeight ?? measured
        const discontinuity = marker !== previousTail && marker.breakBefore
        const snap = !current || !wasLive || reduced || discontinuity || Math.abs(previous - measured) < 0.01
        displayedWeight = snap ? measured : previous + (measured - previous) * ease
        const endpointX = current || reviewing ? cursor : x(marker.elapsedSec)
        if (endpointX >= plot.left && endpointX <= right) {
          const endpointWeight = Math.max(visibleLow, Math.min(visibleHigh, displayedWeight))
          set(endpoint, {
            transform: `translate(${endpointX} ${y(endpointWeight)})`,
            visibility: 'visible',
            'data-state': current ? 'live' : measurement === 'last' ? 'stale' : 'settled',
          })
        } else set(endpoint, { visibility: 'hidden', 'data-state': 'settled' })
      } else {
        displayedWeight = undefined
        set(endpoint, { visibility: 'hidden', 'data-state': 'settled' })
      }
      previousTail = tail
      wasLive = current
      set(needle, { x1: cursor, x2: cursor })
      set(clock, { x: Math.max(49, Math.min(width - 47, cursor)) })
      const time = formatTime(cursorSec)
      if (clock.textContent !== time) clock.textContent = time
      return state.stage === 'brewing' || zoom !== goal || targetHigh !== high || targetLow !== low
    })
    const resize = new ResizeObserver(([{ contentRect }]) => {
      const { width, height } = contentRect
      if (!width || !height) return
      // Give wide screens more plot width without magnifying text or shrinking the plot vertically.
      const viewWidth = Math.max(CHART_WIDTH, width)
      const viewHeight = viewWidth * height / width
      const extra = viewHeight - referenceHeight
      const bottom = plot.bottom + extra
      const right = viewWidth - edgeInset
      const unitsPerPixel = viewWidth / width
      chartBox.current = { width: viewWidth, right, bottom, unitsPerPixel }
      set(node, { viewBox: `0 0 ${viewWidth} ${viewHeight}` })
      set(plotClip, { width: right - plot.left, height: bottom - plot.top })
      set(timeClip, { width: right - plot.left })
      set(timelineLayout, { transform: `translate(0 ${extra})` })
      set(needle, { y2: needleBottom + extra })
      animation.invalidate()
    })
    resize.observe(node)
    wake.current = animation.invalidate
    const unsubscribe = engine.subscribe(animation.invalidate)
    return () => { resize.disconnect(); unsubscribe(); animation.dispose(); wake.current = () => {} }
  }, [engine])

  function seekPointer(event: PointerEvent<HTMLDivElement>) {
    if (!review) return
    const drag = pan.current
    if (drag?.pointerId === event.pointerId) {
      const delta = event.clientX - drag.clientX
      if (Math.abs(delta) >= 2 || review.sec !== undefined) review.seek(drag.sec - delta * drag.secondsPerPixel)
      return
    }

    const node = svg.current
    const view = renderedView.current
    if (!overview || !node || !view) return
    const bounds = node.getBoundingClientRect()
    const { width, right } = chartBox.current
    const x = width * (event.clientX - bounds.left) / bounds.width
    const fraction = (x - plot.left) / (right - plot.left)
    review.seek(view.leftSec + fraction * view.span)
  }

  return <div className="live-chart-area">
    <svg ref={svg} className="live-chart" viewBox={`0 0 ${CHART_WIDTH} ${referenceHeight}`} role="img" aria-label={text.liveChart}>
      <defs>
        <clipPath id={`${id}-plot`}><rect data-plot-clip="" x={plot.left} y={plot.top} width={plot.right - plot.left} height={plot.bottom - plot.top} /></clipPath>
        <clipPath id={`${id}-time`}><rect data-time-clip="" x={plot.left} y="339" width={plot.right - plot.left} height="62" /></clipPath>
      </defs>
      <g data-y-grid="" />
      <g clipPath={`url(#${id}-plot)`}>
        <g data-x="" />
        <path data-guide="" className="guide-line" />
        <g data-labels="" />
        <path data-actual="" className="actual-line" />
      </g>
      <g data-y="" className="chart-weight-labels" textAnchor="end" />
      <g data-time-layout="">
        <g clipPath={`url(#${id}-time)`} textAnchor="middle"><g data-timeline="" /><g data-ticks="" /></g>
        <g data-reminders="" />
      </g>
      <line data-needle="" x1={center} x2={center} y1="42" y2={needleBottom} className="playhead" />
      <text data-clock="" className="chart-clock" x={center} y="27" textAnchor="middle">00:00</text>
      <g data-endpoint="" visibility="hidden" className="actual-endpoint">
        <circle data-pulse="" r="5" className="actual-pulse" />
        <circle data-point="" r="4.5" className="actual-point" />
      </g>
    </svg>
    {review && <div className="chart-scrubber" data-mode={overview ? 'seek' : 'pan'} role="slider" tabIndex={0} aria-label={text.brewPosition}
      aria-valuemin={0} aria-valuemax={review.duration} aria-valuenow={review.sec ?? review.duration}
      aria-valuetext={review.sec === undefined ? text.endPositionAt(formatTime(review.duration))
        : text.details(
          formatTime(review.sec),
          review.point ? text.weightLabel(formatNumber(review.point.sample.weightG, 1, 1)) : text.noMeasurement,
          review.point?.flowGps === undefined ? undefined : text.flowLabel(formatNumber(review.point.flowGps, 1, 1)),
        )}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        event.currentTarget.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        if (overview) seekPointer(event)
        else {
          const pixelWidth = svg.current?.getBoundingClientRect().width
          if (!pixelWidth) return
          const { width, right } = chartBox.current
          pan.current = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            sec: review.sec ?? review.duration,
            secondsPerPixel: LIVE_SECONDS * width / (pixelWidth * (right - plot.left)),
          }
        }
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seekPointer(event)
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seekPointer(event)
      }}
      onLostPointerCapture={(event) => {
        if (pan.current?.pointerId === event.pointerId) pan.current = undefined
      }}
      onKeyDown={(event) => {
        const time = review.sec ?? review.duration
        const next = {
          ArrowLeft: time - 1,
          ArrowDown: time - 1,
          ArrowRight: time + 1,
          ArrowUp: time + 1,
          PageDown: time - 10,
          PageUp: time + 10,
          Home: 0,
          End: review.duration,
          Escape: review.duration,
        }[event.key]
        if (next === undefined) return
        event.preventDefault()
        review.seek(next)
      }} />}
  </div>
})
