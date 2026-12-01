import { memo, useEffect, useRef } from 'react'
import type { BrewEngine, Point } from '../../core/brew/engine'
import type { Guide } from '../../core/recipe/recipe'
import { animateVisible, spring } from '../motion/animation'

const left = 5
const center = 75
const right = 145
const rangeStep = 5
const flatTrack = 'M5 15.7H145V18.3H5Z'
const centeredTrack = (() => {
  const top: string[] = []
  const bottom: string[] = []
  for (let x = left; x <= right; x += 2) {
    const height = 1.3 + 4.8 * Math.exp(-(((x - center) / 15) ** 2))
    top.push(`${x} ${(17 - height).toFixed(2)}`)
    bottom.push(`${x} ${(17 + height).toFixed(2)}`)
  }
  return 'M' + top.join('L') + 'L' + bottom.reverse().join('L') + 'Z'
})()

export const FlowGauge = memo(function FlowGauge({ engine, guide, review }: { engine: BrewEngine; guide?: Guide; review?: Point | null }) {
  const svg = useRef<SVGSVGElement>(null)
  const selection = useRef(review)
  const wake = useRef<() => void>(() => {})
  useEffect(() => {
    selection.current = review
    wake.current()
  }, [review])

  useEffect(() => {
    const node = svg.current!
    const membrane = node.querySelector('path')!
    const core = node.querySelector('ellipse')!
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const actual = { position: center, velocity: 0 }
    let halfRange = rangeStep
    let max = 10
    let min = 0
    let last = 0
    let hadReading = false
    let stage = engine.snapshot().stage
    const animation = animateVisible(node, (now) => {
      const current = engine.snapshot()
      if (current.stage !== stage && current.stage === 'brewing') {
        halfRange = rangeStep
        max = 10
        min = 0
      }
      stage = current.stage
      const elapsed = engine.elapsed(now)
      const available = (stage === 'finished' || current.scale.kind === 'ready') && !current.overloaded
      const historical = selection.current
      const flow = historical !== undefined ? historical?.flowGps : available ? current.reading?.flowGps : undefined
      const reference = stage === 'finished' || !guide ? undefined
        : guide.phases.find((phase) => elapsed >= phase.start && elapsed < phase.end)?.flowGps ?? 0
      const track = reference === undefined ? flatTrack : centeredTrack
      if (membrane.getAttribute('d') !== track) membrane.setAttribute('d', track)

      let position = actual.position
      if (flow !== undefined) {
        if (reference === undefined) {
          if (flow > max) max = Math.ceil(flow / rangeStep) * rangeStep
          if (flow < min) min = Math.floor(flow / rangeStep) * rangeStep
          position = left + (flow - min) * (right - left) / (max - min)
        } else {
          const difference = flow - reference
          if (Math.abs(difference) > halfRange) halfRange = Math.ceil(Math.abs(difference) / rangeStep) * rangeStep
          position = center + difference * (right - center) / halfRange
        }
      }
      const dt = Math.min(0.045, (now - (last || now)) / 1000)
      last = now
      spring(actual, position, dt, motion.matches || historical !== undefined || !hadReading || flow === undefined)
      hadReading = flow !== undefined

      const stretch = 1 + Math.min(0.24, Math.abs(actual.velocity) / 450)
      const coreState = { cx: actual.position.toFixed(2), rx: (4.5 * stretch).toFixed(2), ry: (4.5 / stretch).toFixed(2),
        visibility: hadReading ? 'visible' : 'hidden' }
      for (const [name, value] of Object.entries(coreState)) {
        if (core.getAttribute(name) !== value) core.setAttribute(name, value)
      }
      return current.stage === 'brewing' || actual.velocity !== 0
    })
    wake.current = animation.invalidate
    const unsubscribe = engine.subscribe(animation.invalidate)
    return () => { unsubscribe(); animation.dispose(); wake.current = () => {} }
  }, [engine, guide])
  return <svg ref={svg} className="flow-gauge" viewBox="0 0 150 34" aria-hidden="true">
    <path fill="var(--track)" d={flatTrack} />
    <ellipse cy="17" rx="4.5" ry="4.5" fill="var(--accent)" visibility="hidden" />
  </svg>
})
