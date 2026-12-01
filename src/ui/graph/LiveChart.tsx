import { memo, useEffect, useId, useRef } from 'react'
import type { BrewEngine, Point } from '../../core/brew/engine'
import { formatNumber, guideTimelineEnd, type Guide } from '../../core/recipe/recipe'
import { animateVisible } from '../motion/animation'
import { formatTime, plot, projectX, samplePath, viewport } from './projection'

type Props = { engine: BrewEngine; guide?: Guide; showGuide: boolean; overview: boolean }
const ns = 'http://www.w3.org/2000/svg'
const center = (plot.left + plot.right) / 2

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

export const LiveChart = memo(function LiveChart({ engine, guide, showGuide, overview }: Props) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const options = useRef({ guide, showGuide, overview })
  const wake = useRef<() => void>(() => {})
  useEffect(() => {
    options.current = { guide, showGuide, overview }
    wake.current()
  }, [guide, showGuide, overview])

  useEffect(() => {
    const node = svg.current!
    const horizontal = node.querySelector<SVGGElement>('[data-y]')!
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
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let previousGuide = options.current.guide
    let zoom = Number(options.current.overview)
    let from = zoom
    let goal = zoom
    let changed = 0
    const highFor = (model?: Guide) => model ? Math.max(40, Math.ceil(model.totalG * 1.07 / 20) * 20) : 100
    let high = highFor(previousGuide)
    let low = 0
    let targetHigh = high
    let targetLow = low
    let last = 0
    let previousStage = engine.snapshot().stage
    let previousTail: Point | undefined
    let displayedWeight: number | undefined
    let wasLive = false
    const animation = animateVisible(node, (now) => {
      const { guide: model, showGuide, overview } = options.current
      const guide = showGuide ? model : undefined
      const state = engine.snapshot()
      const elapsed = engine.elapsed(now)
      const limits = engine.limits
      const tail = engine.lastMeasuredPoint
      const dt = Math.min(48, now - (last || now))
      last = now
      if (model !== previousGuide || (previousStage === 'finished' && state.stage !== 'finished')) {
        previousGuide = model
        targetHigh = highFor(model)
        targetLow = 0
      }
      previousStage = state.stage
      if (limits.max > targetHigh) targetHigh = Math.ceil(limits.max * 1.12 / 20) * 20
      if (limits.min < targetLow) targetLow = Math.floor(limits.min * 1.12 / 20) * 20
      const next = Number(overview)
      if (next !== goal) { from = zoom; goal = next; changed = now }
      const progress = motion.matches ? 1 : Math.min(1, (now - changed) / 300)
      zoom = from + (goal - from) * (1 - (1 - progress) ** 3)
      const ease = motion.matches ? 1 : 1 - Math.exp(-dt / 60)
      high = Math.abs(high - targetHigh) < 0.05 ? targetHigh : high + (targetHigh - high) * ease
      low = Math.abs(low - targetLow) < 0.05 ? targetLow : low + (targetLow - low) * ease
      // Keep the last measured endpoint in range while the axis eases outwards.
      if (tail) {
        high = Math.max(high, tail.sample.weightG)
        low = Math.min(low, tail.sample.weightG)
      }
      const view = viewport(elapsed, guide ? guideTimelineEnd(guide) : model?.duration ?? 0, zoom)
      const x = (sec: number) => projectX(view, sec)
      const y = (g: number) => plot.bottom - (g - low) / (high - low) * (plot.bottom - plot.top)
      const cursor = zoom === 0 ? center : x(elapsed)
      const tickStep = high <= 60 ? 20 : high <= 120 && low === 0 ? 30 : Math.max(20, Math.round((targetHigh - targetLow) / 70) * 20)
      const weights: number[] = []
      for (let g = Math.ceil(low / tickStep) * tickStep; g <= high; g += tickStep) weights.push(g)
      reconcile(horizontal, weights.flatMap((g): Mark[] => [
        { tag: 'line', props: { x1: plot.left, x2: plot.right, y1: y(g), y2: y(g), class: 'grid-line' } },
        { tag: 'text', props: { x: 354, y: y(g) + 3.5, 'text-anchor': 'end' }, label: String(g) },
      ]))
      const tStep = [5, 10, 15, 20, 30, 40, 60, 120, 300, 600, 1200, 3600].find((step) => view.span / step <= 6) ?? Math.ceil(view.span / 18000) * 3600
      const times: number[] = []
      for (let sec = Math.max(0, Math.ceil(view.leftSec / tStep) * tStep); sec <= view.leftSec + view.span; sec += tStep) times.push(sec)
      reconcile(ticks, times.map((time) => {
        const px = x(time)
        const anchor = px < plot.left + 15 ? 'start' : px > plot.right - 15 ? 'end' : 'middle'
        return { tag: 'text', props: { x: px, y: 394, 'text-anchor': anchor }, label: formatTime(time, false) }
      }))
      reconcile(vertical, times.map((time) => ({
        tag: 'line', props: { x1: x(time), x2: x(time), y1: plot.top, y2: plot.bottom, class: 'grid-line vertical' },
      })))
      set(hint, { d: (guide?.points ?? []).map(({ sec, weightG }, i) => `${i ? 'L' : 'M'}${x(sec).toFixed(1)} ${y(weightG).toFixed(1)}`).join('') })
      let lastLabel = -Infinity
      reconcile(markers, (guide?.pours ?? []).flatMap(({ sec, weightG }): Mark[] => {
        const px = x(sec)
        if (px < plot.left + 2 || px > plot.right - 37 || px - lastLabel < 43 || weights.some((g) => Math.abs(g - weightG) < 0.001)) return []
        lastLabel = px
        return [{ tag: 'text', props: { x: px + 4, y: Math.max(plot.top + 10, y(weightG) - 9) }, label: `${formatNumber(weightG)} g` }]
      }))
      reconcile(timeline, (guide?.phases ?? []).flatMap((phase): Mark[] => {
        const start = Math.max(plot.left, x(phase.start))
        const end = Math.min(plot.right, x(phase.end) - 2.5)
        if (end <= start) return []
        const active = elapsed >= phase.start && elapsed < phase.end
        const result: Mark[] = [{ tag: 'rect', props: {
          x: start, y: 344, width: end - start, height: 5, rx: 2.5,
          class: `phase ${phase.flowGps > 0 ? 'phase-pour' : ''} ${active ? 'phase-active' : ''}`,
        } }]
        const capacity = Math.floor((end - start - 4) / 10.5)
        if (capacity >= 2) {
          const letters = [...phase.label]
          const label = letters.length <= capacity ? phase.label : letters.slice(0, capacity - 1).join('') + '…'
          result.push({ tag: 'text', props: { x: (start + end) / 2, y: 368 }, label })
        }
        return result
      }))
      reconcile(reminderMarks, (guide?.reminders ?? []).flatMap(({ sec }): Mark[] => {
        const px = x(sec)
        return px < plot.left || px > plot.right ? [] : [{
          tag: 'line', props: { x1: px, x2: px, y1: 342, y2: 352, class: 'reminder-mark' },
        }]
      }))
      set(line, { d: samplePath(engine.samples, view, elapsed, y) })
      const current = state.stage === 'brewing' && state.scale.kind === 'ready' && !state.overloaded
      const stale = state.stage === 'brewing' ? !current : !!state.endedWith
      if (tail) {
        const measured = tail.sample.weightG
        const previous = displayedWeight ?? measured
        const discontinuity = tail !== previousTail && tail.breakBefore
        const snap = !current || !wasLive || motion.matches || discontinuity || Math.abs(previous - measured) < 0.01
        displayedWeight = snap ? measured : previous + (measured - previous) * ease
        const endpointX = current ? cursor : x(tail.elapsedSec)
        if (endpointX >= plot.left && endpointX <= plot.right) {
          const endpointWeight = Math.max(low, Math.min(high, displayedWeight))
          set(endpoint, {
            transform: `translate(${endpointX} ${y(endpointWeight)})`,
            visibility: 'visible',
            'data-state': current ? 'live' : stale ? 'stale' : 'settled',
          })
        } else set(endpoint, { visibility: 'hidden', 'data-state': 'settled' })
      } else {
        displayedWeight = undefined
        set(endpoint, { visibility: 'hidden', 'data-state': 'settled' })
      }
      previousTail = tail
      wasLive = current
      set(needle, { x1: cursor, x2: cursor })
      set(clock, { x: Math.max(49, Math.min(313, cursor)) })
      const time = formatTime(elapsed)
      if (clock.textContent !== time) clock.textContent = time
      return state.stage === 'brewing' || zoom !== goal || targetHigh !== high || targetLow !== low
    })
    wake.current = animation.invalidate
    const unsubscribe = engine.subscribe(animation.invalidate)
    return () => { unsubscribe(); animation.dispose(); wake.current = () => {} }
  }, [engine])

  return <svg ref={svg} className="live-chart" viewBox="0 0 360 405" role="img" aria-label="경과 시간별 누적 물량과 예정 타임라인">
    <defs>
      <clipPath id={`${id}-plot`}><rect x="8" y="47" width="315" height="282" /></clipPath>
      <clipPath id={`${id}-time`}><rect x="8" y="339" width="315" height="62" /></clipPath>
    </defs>
    <g data-y="" />
    <g clipPath={`url(#${id}-plot)`}>
      <g data-x="" />
      <path data-guide="" className="guide-line" />
      <g data-labels="" />
      <path data-actual="" className="actual-line" />
    </g>
    <g clipPath={`url(#${id}-time)`} textAnchor="middle"><g data-timeline="" /><g data-reminders="" /><g data-ticks="" /></g>
    <line data-needle="" x1={center} x2={center} y1="42" y2="351" className="playhead" />
    <text data-clock="" className="chart-clock" x={center} y="27" textAnchor="middle">00:00</text>
    <g data-endpoint="" visibility="hidden" className="actual-endpoint">
      <circle data-pulse="" r="5" className="actual-pulse" />
      <circle data-point="" r="4.5" className="actual-point" />
    </g>
  </svg>
})
