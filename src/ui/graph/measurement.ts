import type { BrewEngine, Point } from '../../core/brew/engine'

export function measurementDisplay(state: ReturnType<BrewEngine['snapshot']>, review?: Point | null) {
  const reading = review === undefined ? state.reading : review
  if (!reading) return { kind: 'unavailable' as const }

  const weightG = reading.sample.weightG
  if (review !== undefined) return { kind: 'recorded' as const, weightG, flowGps: reading.flowGps }

  const finished = state.stage === 'finished'
  const interrupted = finished ? state.endedWith !== undefined : state.scale.kind !== 'ready' || state.overloaded
  return {
    kind: interrupted ? 'last' as const : finished ? 'recorded' as const : 'current' as const,
    weightG,
    flowGps: interrupted ? undefined : reading.flowGps,
  }
}
