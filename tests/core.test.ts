import { afterEach, describe, expect, it, vi } from 'vitest'
import fixture from './fixtures/timemore-synthetic.json'
import { BrewEngine, type Point } from '../src/core/brew/engine'
import { MockDriver, mockWeightAt } from '../src/core/scale/drivers/mock'
import { channel, type ScaleDriver, type ScaleSample, type ScaleStatus } from '../src/core/scale/types'
import { crc16, encodeFrame, FrameStream, measurement } from '../src/core/scale/protocols/timemore/codec'
import { dailyRecipe, deriveGuide, guideTimelineEnd, recipeSchema } from '../src/core/recipe/recipe'
import { FILE_LIMIT, parseRecipeJSON, readRecipeFragment, recipeLink, serializeRecipe } from '../src/core/recipe/share'
import { liveWeightRange, overviewWeightRange, plot, projectX, samplePath, viewport } from '../src/ui/graph/projection'

const bytes = (hex: string) => Uint8Array.from(hex.split(' '), (byte) => Number.parseInt(byte, 16))
const view = (hex: string) => new DataView(bytes(hex).buffer)

describe('TIMEMORE codec with synthetic vectors', () => {
  it('uses the documented header, signed values and big-endian fields', () => {
    const stream = new FrameStream('reflected')
    const data = stream.push(view(fixture.negativeMeasurement))
    expect(measurement(data[0])).toEqual({ rawWeight: -123, rawFlow: -15, timerSec: 52, overload: false })
    expect(encodeFrame(3, 13, 'reflected')).toEqual(bytes(fixture.tareRequest))
    expect(stream.push(view(fixture.tareSuccess))[0].payload).toEqual(new Uint8Array([1]))
    expect(crc16(new TextEncoder().encode('123456789'), 'reflected')).toBe(0x4b37)
    expect(crc16(new TextEncoder().encode('123456789'), 'msb')).toBe(0xaee7)
  })

  it('handles byte offsets, fragmented and joined frames, CRC and length rejection', () => {
    const stream = new FrameStream('reflected')
    const frame = bytes(fixture.negativeMeasurement)
    const ack = bytes(fixture.tareSuccess)
    const packet = new Uint8Array(3 + frame.length * 2 + ack.length + 3)
    packet.set(frame, 3)
    packet[9] ^= 1
    packet.set(frame, 3 + frame.length)
    packet.set(ack, 3 + frame.length * 2)
    expect(stream.push(new DataView(packet.buffer, 3, frame.length + 4))).toEqual([])
    const output = stream.push(new DataView(packet.buffer, 3 + frame.length + 4, frame.length - 4 + ack.length))
    expect(output.map((f) => f.command)).toEqual([1, 13])
    expect(stream.push(view('a5 5a 01 01 ff ff 00 00'))).toEqual([])
    expect(measurement(stream.push(new DataView(encodeFrame(1, 1, 'reflected', new Uint8Array(8)).buffer))[0])).toBeUndefined()
  })
})

function driver() {
  const samples = channel<ScaleSample>()
  const status = channel<ScaleStatus>()
  const adapter: ScaleDriver = {
    id: 'fixtures',
    capabilities: { tare: true, flow: false, timer: false, battery: false },
    async connect() { status.emit({ kind: 'ready' }) },
    async disconnect() { status.emit({ kind: 'disconnected' }) },
    async tare() {},
    subscribe: samples.subscribe,
    subscribeStatus: status.subscribe,
  }
  return {
    adapter,
    add: (receivedAtMs: number, weightG: number, overload = false, flowGps?: number) =>
      samples.emit({ receivedAtMs, weightG, flowGps, overload }),
  }
}

afterEach(() => vi.useRealTimers())

describe('brew engine', () => {
  it('requires disconnecting the current scale before switching, even when readings are stale', async () => {
    vi.useFakeTimers()
    const engine = new BrewEngine()
    const current = driver().adapter
    const other = driver().adapter
    await engine.useDriver(current)
    await engine.useDriver(other)
    expect(engine.currentDriver).toBe(current)

    await vi.advanceTimersByTimeAsync(500)
    expect(engine.snapshot().scale.kind).toBe('stale')
    await engine.useDriver(other)
    expect(engine.currentDriver).toBe(current)

    await current.disconnect()
    await engine.useDriver(other)
    expect(engine.currentDriver).toBe(other)
    engine.dispose()
  })

  it('uses a monotonic app clock, exact samples and a fixed recipe until a manual finish', async () => {
    vi.useFakeTimers()
    let now = 200
    const engine = new BrewEngine(() => now)
    const replay = driver()
    expect(engine.start(dailyRecipe)).toBe(false)
    await engine.useDriver(replay.adapter)
    expect(engine.snapshot().stage).toBe('idle')
    replay.add(170, 0)
    const plan = structuredClone(dailyRecipe)
    expect(engine.start(plan)).toBe(true)
    plan.profile[0] = { type: 'step', waterG: 60, pourSec: 8, waitSec: 32 }
    replay.add(250, 0.25)
    replay.add(390, 0.95)
    replay.add(510, 1.55)
    expect(engine.snapshot().reading?.flowGps).toBeCloseTo(5)
    expect(engine.snapshot().recipe?.profile[0]).toMatchObject({ waterG: 40 })
    expect(engine.samples.map((point) => point.elapsedSec)).toEqual([0.05, 0.19, 0.31])
    expect(engine.samples[1].sample.weightG).toBe(0.95)
    expect(Object.isFrozen(engine.samples[1].sample)).toBe(true)
    now = 200500
    vi.advanceTimersByTime(500)
    expect(engine.snapshot().scale.kind).toBe('stale')
    expect(engine.snapshot().stage).toBe('brewing')
    expect(engine.elapsed()).toBe(200.3)
    engine.finish()
    now += 10000
    expect(engine.elapsed()).toBe(200.3)
    expect(engine.snapshot()).toMatchObject({ stage: 'finished', endedWith: 'stale' })
    engine.reset()
    expect(engine.samples).toEqual([])
    expect(engine.lastMeasuredPoint).toBeUndefined()
    engine.dispose()
  })

  it('arms without advancing time and starts from the first confirmed weight increase', async () => {
    vi.useFakeTimers()
    let now = 200
    const engine = new BrewEngine(() => now)
    const replay = driver()
    await engine.useDriver(replay.adapter)
    replay.add(190, 30.1)
    expect(engine.start(dailyRecipe, true)).toBe(true)
    replay.add(300, 31.2)
    replay.add(400, 30.2)
    replay.add(500, 31.1, false, 4.2)
    now = 500
    expect(engine.snapshot().stage).toBe('armed')
    expect(engine.elapsed()).toBe(0)
    expect(engine.samples).toEqual([])
    replay.add(500, 31.1)
    expect(engine.snapshot().stage).toBe('armed')
    replay.add(600, 31.6)
    now = 600
    expect(engine.snapshot().stage).toBe('brewing')
    expect(engine.elapsed()).toBe(0.1)
    expect(engine.samples.map(({ elapsedSec, sample }) => [elapsedSec, sample.weightG])).toEqual([[0, 31.1], [0.1, 31.6]])
    expect(engine.samples[0].flowGps).toBe(4.2)
    engine.dispose()
  })

  it('requires explicit arming again after cancellation, missed packets or scale errors', async () => {
    vi.useFakeTimers()
    let now = 100
    const engine = new BrewEngine(() => now)
    const replay = driver()
    await engine.useDriver(replay.adapter)
    replay.add(100, 0)
    engine.start(undefined, true)
    engine.cancelStart()
    replay.add(180, 2)
    replay.add(250, 4)
    expect(engine.snapshot().stage).toBe('ready')
    now = 250
    engine.start(undefined, true)
    replay.add(300, 6)
    replay.add(800, 10)
    expect(engine.snapshot().stage).toBe('ready')
    now = 800
    engine.start(undefined, true)
    replay.add(900, 3500, true)
    expect(engine.snapshot().stage).toBe('ready')
    expect(engine.snapshot().overloaded).toBe(true)
    replay.add(1000, 0)
    now = 1000
    engine.start(undefined, true)
    vi.advanceTimersByTime(500)
    expect(engine.snapshot()).toMatchObject({ stage: 'idle', scale: { kind: 'stale' } })
    replay.add(1550, 25)
    replay.add(1650, 30)
    expect(engine.snapshot().stage).toBe('ready')
    expect(engine.elapsed()).toBe(0)
    expect(engine.samples).toEqual([])
    engine.dispose()
  })

  it('preserves overload/negative samples and marks gaps, zero shifts and disconnections', async () => {
    vi.useFakeTimers()
    const engine = new BrewEngine(() => 0)
    const replay = driver()
    await engine.useDriver(replay.adapter)
    replay.add(0, 0)
    engine.start()
    replay.add(100, 40)
    replay.add(190, 0)
    replay.add(400, -2, false, -1.5)
    expect(engine.snapshot()).toMatchObject({ negative: true, zeroShift: true, reading: { flowGps: -1.5 } })
    replay.add(490, -3000, true)
    expect(engine.lastMeasuredPoint?.sample.weightG).toBe(-2)
    replay.add(580, -1)
    replay.add(1200, 10)
    await replay.adapter.disconnect()
    expect(engine.snapshot().reading?.sample.weightG).toBe(10)
    await replay.adapter.connect()
    replay.add(1400, 12)
    expect(engine.samples.map((point) => point.breakBefore)).toEqual([true, true, false, false, true, true, true])
    expect(engine.samples[3].sample.overload).toBe(true)
    expect(engine.limits).toEqual({ min: -2, max: 40 })
    expect(engine.snapshot().stage).toBe('brewing')
    expect(samplePath(engine.samples, viewport(1.4, 160, 1), 1.4, (g) => g).split('M')).toHaveLength(6)
    engine.dispose()
  })

  it('reviews recorded flow and leaves missing or overloaded intervals blank', async () => {
    vi.useFakeTimers()
    const engine = new BrewEngine(() => 0)
    const replay = driver()
    await engine.useDriver(replay.adapter)
    replay.add(0, 0)
    engine.start()
    replay.add(100, 1, false, 5)
    replay.add(200, 2, false, 6)
    replay.add(310, 500, true)
    replay.add(400, 3)
    replay.add(1300, 8, false, 2)
    expect(engine.measurementAt(0)).toBeUndefined()
    expect(engine.measurementAt(0.25)).toMatchObject({ elapsedSec: 0.2, sample: { weightG: 2 }, flowGps: 6 })
    expect(engine.measurementAt(0.35)).toBeUndefined()
    expect(engine.measurementAt(1.1)).toBeUndefined()
    expect(engine.measurementAt(1.3)).toMatchObject({ sample: { weightG: 8 }, flowGps: 2 })
    engine.dispose()
  })

  it('runs and tares the 10 Hz Mock independently of browser rendering', async () => {
    vi.useFakeTimers()
    const clock = () => Date.now()
    const engine = new BrewEngine(clock)
    const mock = new MockDriver(clock)
    await engine.useDriver(mock)
    await engine.tare()
    expect(engine.start()).toBe(true)
    vi.advanceTimersByTime(170000)
    expect(engine.samples).toHaveLength(1700)
    expect(engine.snapshot().reading?.sample.weightG).toBeCloseTo(239.7)
    expect(engine.snapshot().stage).toBe('brewing')
    expect(mockWeightAt(30)).toBeCloseTo(41.4)
    expect(mockWeightAt(72)).toBeCloseTo(140.5)
    engine.finish()
    engine.reset()
    await engine.tare()
    expect(engine.snapshot().reading?.sample.weightG).toBe(0)
    engine.dispose()
  })
})

describe('recipe and viewport', () => {
  it('derives exact guide points, phases and centered 53 s live coordinates', () => {
    const guide = deriveGuide(dailyRecipe)
    expect(guide.pours).toEqual([{ sec: 8, weightG: 40 }, { sec: 60, weightG: 140 }, { sec: 100, weightG: 240 }])
    expect(guide.phases.map(({ start, flowGps }) => [start, flowGps])).toEqual([[0, 5], [8, 0], [40, 5], [60, 0], [80, 5], [100, 0]])
    expect(guide.duration).toBe(160)
    expect(guide.totalG / dailyRecipe.doseG).toBe(16)
    expect(viewport(52, guide.duration, 0)).toEqual({ leftSec: 25.5, span: 53 })
    expect(projectX(viewport(52, guide.duration, 0), 52)).toBe((plot.left + plot.right) / 2)
    expect(viewport(180, guide.duration, 1)).toEqual({ leftSec: 0, span: 180 })
    expect(viewport(180, guide.duration, 0, 42)).toEqual({ leftSec: 15.5, span: 53 })
    expect(viewport(180, guide.duration, 1, 42)).toEqual({ leftSec: 0, span: 180 })
  })

  it('scales the live view around nearby weights and preserves the full range in overview', () => {
    const guide = deriveGuide({ profile: [
      { type: 'step', waterG: 40, pourSec: 8, waitSec: 32 },
      { type: 'step', waterG: 960, pourSec: 20, waitSec: 0 },
    ] })
    const points = [
      { elapsedSec: 0, weightG: -6 },
      { elapsedSec: 41, weightG: 48 },
      { elapsedSec: 71, weightG: 219 },
      { elapsedSec: 72, weightG: 9999, overload: true },
    ].map(({ elapsedSec, weightG, overload = false }): Point => ({
      elapsedSec, breakBefore: false, sample: { receivedAtMs: elapsedSec * 1000, weightG, overload },
    }))
    expect(liveWeightRange([], viewport(0, guide.duration, 0), guide)).toEqual({ min: 0, max: 120 })
    const start = liveWeightRange(points.slice(0, 1), viewport(0, guide.duration, 0), guide)
    expect(start.min).toBeLessThan(-6)
    expect(start.max - start.min).toBeGreaterThanOrEqual(120)
    const during = liveWeightRange(points.slice(0, 2), viewport(41, guide.duration, 0), guide)
    expect(during.max).toBeLessThan(200)
    const late = liveWeightRange(points, viewport(71, guide.duration, 0))
    expect(late.min).toBeGreaterThan(120)
    expect(late.max).toBeGreaterThan(219)
    expect(overviewWeightRange({ min: -6, max: 219 }, guide)).toEqual({ min: -80, max: 1080 })
    expect(liveWeightRange(points.slice(2), viewport(71, guide.duration, 0), undefined, { min: 160, max: 280 })).toEqual({ min: 160, max: 280 })
  })

  it('accepts only the current recipe format for JSON imports and share links', () => {
    const oldRecipe = {
      version: 3, name: '이전 레시피', doseG: 15, temperatureC: 93, grind: '22클릭',
      stages: [{ type: 'step', name: '블룸', waterG: 40, pourSec: 8, waitSec: 32 }],
    }
    const json = JSON.stringify(oldRecipe)
    const token = Buffer.from(json).toString('base64url')
    expect(() => parseRecipeJSON(json)).toThrow()
    expect(() => readRecipeFragment(`#recipe=v3.${token}`)).toThrow()
    expect(() => readRecipeFragment(`#recipe=v4.${token}`)).toThrow()
    expect(recipeSchema.safeParse({ ...dailyRecipe, grind: '22클릭' }).success).toBe(false)
  })

  it('places reminders at cumulative step boundaries without affecting time, weight or phases', () => {
    const sequence = [
      { type: 'reminder', text: '준비하세요' },
      { type: 'step', name: '대기 먼저', waterG: 0, pourSec: 0, waitSec: 5 },
      { type: 'step', name: '첫 물줄기', waterG: 40, pourSec: 8, waitSec: 2 },
      { type: 'reminder', text: '드리퍼를 돌리세요' },
      { type: 'step', name: '이어서', waterG: 100, pourSec: 20, waitSec: 30 },
    ] as const
    const recipe = recipeSchema.parse({ ...dailyRecipe, profile: sequence })
    const guide = deriveGuide(recipe)
    expect(guide.totalG).toBe(140)
    expect(guide.duration).toBe(65)
    expect(guide.stepStarts).toEqual([0, 5, 15])
    expect(guide.reminders).toEqual([{ sec: 0, text: '준비하세요' }, { sec: 15, text: '드리퍼를 돌리세요' }])
    expect(guide.phases.map(({ label }) => label)).toEqual(['대기 먼저', '첫 물줄기', 'Wait', '이어서', 'Wait'])
    expect(deriveGuide({ profile: recipe.profile.filter((stage) => stage.type === 'step') })).toEqual({ ...guide, reminders: [] })
    expect(readRecipeFragment(new URL(recipeLink('https://example.test/', recipe)!).hash)).toEqual(recipe)
    expect(recipeSchema.safeParse({ ...recipe, profile: [{ ...sequence[2], pourSec: 0 }] }).success).toBe(false)
    expect(recipeSchema.safeParse({ ...recipe, profile: [{ ...sequence[2], waterG: 0 }, sequence[4]] }).success).toBe(false)
    expect(recipeSchema.safeParse({ ...recipe, profile: [{ type: 'reminder', text: '' }, sequence[4]] }).success).toBe(false)
  })

  it('sorts manually timed reminders independently of row order without extending extraction', () => {
    const recipe = recipeSchema.parse({ ...dailyRecipe, profile: [
      { type: 'reminder', text: '나중에', atSec: 190 },
      ...dailyRecipe.profile,
      { type: 'reminder', text: '처음에', atSec: 0 },
      { type: 'reminder', text: '자동' },
      { type: 'reminder', text: '중간에', atSec: 25.5 },
    ] })
    const guide = deriveGuide(recipe)
    expect(guide.reminders.map((item) => item.sec)).toEqual([0, 25.5, 160, 190])
    expect(guide.duration).toBe(160)
    expect(guide.totalG).toBe(240)
    expect(guideTimelineEnd(guide)).toBe(190)
    expect(parseRecipeJSON(serializeRecipe(recipe))).toEqual(recipe)
    expect(recipeSchema.safeParse({ ...recipe, profile: [...recipe.profile, { type: 'reminder', text: '잘못된 시각', atSec: -1 }] }).success).toBe(false)
  })

  it('round-trips Korean text and rejects invalid imports without mutating the source', () => {
    const recipe = { ...dailyRecipe, name: '한 잔', prepNote: '뜨거운 물과 🫖' }
    const url = recipeLink('https://example.test/rill/#/recipes', recipe)!
    expect(url.startsWith('https://example.test/rill/#recipe=v4.')).toBe(true)
    expect(readRecipeFragment(new URL(url).hash)).toEqual(recipe)
    expect(parseRecipeJSON(serializeRecipe(recipe))).toEqual(recipe)
    expect(recipeLink('https://example.test/rill/', { ...recipe, prepNote: '물'.repeat(1500) })).toBeUndefined()
    expect(() => readRecipeFragment('#recipe=v4.invalid+')).toThrow()
    expect(() => readRecipeFragment('#recipe=v5.e30')).toThrow()
    expect(() => parseRecipeJSON('x'.repeat(FILE_LIMIT + 1))).toThrow()
    expect(recipeSchema.safeParse({ ...recipe, profile: [{ type: 'step', waterG: 0, pourSec: 0, waitSec: 15 }] }).success).toBe(false)
    expect(recipeSchema.safeParse({ ...recipe, waterTempC: 101 }).success).toBe(false)
    expect(recipeSchema.safeParse({ ...recipe, doseG: Infinity }).success).toBe(false)
    expect(recipeSchema.safeParse({ ...recipe, localId: 'private' }).success).toBe(false)
  })
})
