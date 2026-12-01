import type { ScaleSample } from '../scale/types'

export const STALE_MS = 500
const FLOW_WINDOW_MS = 550

export function estimateFlow(samples: readonly ScaleSample[]) {
  const last = samples.at(-1)
  if (!last || samples.length < 3 || last.receivedAtMs - samples[0].receivedAtMs < 200) return
  let sumT = 0
  let sumG = 0
  let sumTG = 0
  let sumTT = 0
  for (const sample of samples) {
    const t = (sample.receivedAtMs - last.receivedAtMs) / 1000
    const g = sample.weightG - last.weightG
    sumT += t
    sumG += g
    sumTG += t * g
    sumTT += t * t
  }
  const n = samples.length
  const denominator = n * sumTT - sumT * sumT
  if (denominator > 1e-8) return (n * sumTG - sumT * sumG) / denominator
}

export class FlowWindow {
  private samples: ScaleSample[] = []

  clear() { this.samples = [] }

  add(sample: ScaleSample) {
    this.samples.push(sample)
    this.samples = this.samples.filter((item) => sample.receivedAtMs - item.receivedAtMs <= FLOW_WINDOW_MS)
    if (sample.flowGps !== undefined && Number.isFinite(sample.flowGps)) return sample.flowGps
    return estimateFlow(this.samples)
  }
}
