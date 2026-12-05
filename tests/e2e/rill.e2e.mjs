import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { chromium, devices } from 'playwright'
import { build } from 'vite'
import { captureReviewScreenshots } from './screenshots.mjs'

const route = '/rill/'
const mobile = { ...devices['Pixel 7'], defaultBrowserType: undefined, viewport: { width: 390, height: 844 } }
const contentType = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' }
let server
let browser
let base
let update = false

before(async () => {
  await build({ base: route, logLevel: 'error' })
  server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname
    const file = path === route ? 'index.html' : path.slice(route.length)
    if (!path.startsWith(route) || !/^(assets\/)?[\w.-]+$/.test(file)) {
      response.writeHead(404).end()
      return
    }
    try {
      const body = await readFile(new URL(`../../dist/${file}`, import.meta.url))
      response.writeHead(200, { 'Content-Type': contentType[file.split('.').at(-1)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
      response.end(update && file === 'sw.js' ? Buffer.concat([body, Buffer.from('\n// Playwright update fixture\n')]) : body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://localhost:${server.address().port}${route}`
  browser = await chromium.launch()
})

after(async () => {
  await browser?.close()
  server?.close()
})

async function context(t, options = {}) {
  const ctx = await browser.newContext({ ...mobile, locale: 'en-US', ...options })
  t.after(() => ctx.close())
  return ctx
}

async function openBrew(page) {
  await page.goto(base)
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  await page.getByRole('button', { name: 'Select recipe · Daily brew' }).waitFor()
}

test('uses Korean for ko-KR browsers and keeps shared recipe data unchanged', async (t) => {
  const ctx = await context(t, { locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(base)
  await page.getByRole('button', { name: '레시피 선택 · 데일리 브루' }).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'ko')
  await page.getByRole('button', { name: '설정', exact: true }).click()
  await page.getByRole('checkbox', { name: '붓기 감지로 시작' }).waitFor()

  const recipe = { version: 4, name: 'Guest recipe', doseG: 15, prepNote: 'Keep this note', profile: [
    { type: 'step', name: 'Pour A', waterG: 60, pourSec: 12, waitSec: 10 },
  ] }
  await page.goto(base + recipeFragment(recipe))
  await page.getByRole('heading', { name: recipe.name, exact: true }).waitFor()
  await page.getByText(recipe.prepNote, { exact: true }).waitFor()
  await page.getByRole('button', { name: '복사본 저장', exact: true }).click()
  await page.getByRole('button', { name: 'Guest recipe 메뉴', exact: true }).waitFor()

  await page.goto(base + 'dot-spike.html')
  await page.getByRole('button', { name: '배터리 확인', exact: true }).waitFor()
  assert.equal(await page.title(), 'rill · TIMEMORE 진단')
  assert.equal(await page.locator('html').getAttribute('lang'), 'ko')
})

test('uses English for unsupported browser languages', async (t) => {
  const ctx = await context(t, { locale: 'fr-FR' })
  await openBrew(await ctx.newPage())
})

test('recovers from picker cancellation and requires disconnecting before switching scales', async (t) => {
  const ctx = await context(t)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'bluetooth', {
      value: { async requestDevice() { throw new DOMException('Cancelled', 'NotFoundError') } },
    })
  })
  const page = await ctx.newPage()
  await openBrew(page)
  await page.getByRole('button', { name: 'Connect scale', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Connect scale' })
  await dialog.getByRole('button', { name: 'Connect TIMEMORE scale' }).click()
  await dialog.getByText('Scale selection was cancelled or no device was found.').waitFor()
  await dialog.getByRole('button', { name: 'Connect mock scale' }).click()
  await dialog.waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Manage scale/ }).click()
  const management = page.getByRole('dialog', { name: 'Manage scale' })
  await management.getByRole('button', { name: 'Disconnect', exact: true }).waitFor()
  assert.equal(await management.getByRole('button', { name: /^Connect / }).count(), 0)

  await management.getByRole('button', { name: 'Disconnect', exact: true }).click()
  await management.getByRole('button', { name: 'Connect TIMEMORE scale' }).waitFor()
  await management.getByRole('button', { name: 'Connect mock scale' }).waitFor()
})

async function connectMockForManualStart(page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true })
  await settings.getByRole('checkbox', { name: 'Start on pour', exact: true }).uncheck()
  assert.equal(await settings.getByRole('button', { name: /Manage scale/ }).count(), 0)
  await settings.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Connect scale', exact: true }).click()
  await page.getByRole('dialog', { name: 'Connect scale' }).getByRole('button', { name: 'Connect mock scale' }).click()
  await page.getByRole('button', { name: 'Start brew', exact: true }).waitFor()
}

async function library(page) {
  await page.getByRole('button', { name: /Select recipe/ }).click()
  await page.getByRole('heading', { name: 'Recipes', exact: true }).waitFor()
}

async function seedLibrary(page, version, recipes, preferences) {
  await page.goto(base + 'missing')
  await page.evaluate(async ({ version, recipes, preferences }) => {
    const open = indexedDB.open('rill', version)
    open.onupgradeneeded = () => {
      const db = open.result
      db.createObjectStore('recipes', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt')
      db.createObjectStore('preferences', { keyPath: 'id' })
    }
    const db = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const store = db.transaction(['recipes', 'preferences'], 'readwrite')
    await new Promise((resolve, reject) => {
      store.oncomplete = resolve
      store.onabort = () => reject(store.error)
      for (const [id, recipe] of Object.entries(recipes)) {
        store.objectStore('recipes').put({ id, recipe, createdAt: 1, updatedAt: 1 })
      }
      store.objectStore('preferences').put({ id: 'app', showGuide: true, ...preferences })
    })
    db.close()
  }, { version, recipes, preferences })
}

async function waitText(locator, expected) {
  await locator.filter({ hasText: expected }).waitFor()
}

function recipeFragment(recipe) {
  return `#recipe=v${recipe.version}.` + Buffer.from(JSON.stringify(recipe)).toString('base64url')
}

test('mobile Mock brew, guide toggle, 53-second live window and manual completion', async (t) => {
  const ctx = await context(t, { reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await openBrew(page)
  const chart = page.getByRole('img', { name: /Cumulative weight/ })
  const controls = page.locator('.brew-actions')
  await controls.getByText('Connect scale', { exact: true }).waitFor()
  assert.equal(await controls.getByRole('button', { name: 'Connect scale', exact: true }).locator('.icon-bluetooth').count(), 1)
  assert.equal(await page.getByTestId('weight').textContent(), '—')
  await page.waitForFunction(() => document.querySelector('[data-actual]').getAttribute('d') === '')
  await page.waitForFunction(() => {
    const labels = [...document.querySelectorAll('[data-y] text')].map((label) => Number(label.textContent))
    return labels.length > 1 && Math.max(...labels) <= 120
  })
  const axis = await chart.evaluate((svg) => {
    const clip = svg.querySelector('[data-plot-clip]')
    const left = clip.x.baseVal.value
    const width = clip.width.baseVal.value
    return { left, width, center: left + width / 2, viewWidth: svg.viewBox.baseVal.width }
  })
  await page.clock.install()
  assert.equal(await page.getByRole('button', { name: 'Start brew', exact: true }).count(), 0)
  const settingsButton = page.getByRole('button', { name: 'Settings', exact: true })
  assert.equal(await settingsButton.locator('.icon-settings').count(), 1)
  await settingsButton.click()
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true })
  await settings.getByRole('checkbox', { name: 'Start on pour', exact: true }).uncheck()
  await settings.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Connect scale', exact: true }).click()
  const chooser = page.getByRole('dialog', { name: 'Connect scale', exact: true })
  assert.equal(await chooser.getByRole('checkbox', { name: 'Recipe guide' }).count(), 0)
  await chooser.getByRole('button', { name: 'Connect mock scale' }).click()
  await page.getByRole('button', { name: 'Tare scale' }).click()
  await page.getByRole('button', { name: 'Start brew' }).filter({ has: page.locator('.icon-play') }).click()
  assert.equal(await page.getByRole('button', { name: 'Tare scale' }).count(), 0)
  await page.clock.fastForward(52000)
  await page.clock.runFor(400)
  await waitText(chart.locator('[data-clock]'), '00:52')
  assert.equal(Number(await chart.locator('[data-needle]').getAttribute('x1')), axis.center)
  assert.ok(Number(await page.getByTestId('weight').textContent()) > 90)
  assert.match(await chart.locator('[data-actual]').getAttribute('d'), /L/)
  const endpoint = chart.locator('[data-endpoint]')
  const point = endpoint.locator('[data-point]')
  const pulse = endpoint.locator('[data-pulse]')
  assert.equal(await endpoint.evaluate((group) => group.parentElement.lastElementChild === group), true)
  assert.equal(await endpoint.getAttribute('data-state'), 'live')
  assert.equal(await endpoint.evaluate((group) => group.transform.baseVal.getItem(0).matrix.e), axis.center)
  assert.equal(await point.evaluate((circle) => getComputedStyle(circle).stroke), 'none')
  assert.equal(await point.evaluate((circle) => getComputedStyle(circle).animationName), 'none')
  assert.equal(await pulse.evaluate((circle) => getComputedStyle(circle).opacity), '0')
  assert.equal(await page.locator('.flow-gauge ellipse').getAttribute('visibility'), 'visible')
  await page.getByRole('button', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).waitFor()
  await page.waitForFunction((center) => Number(document.querySelector('[data-needle]').getAttribute('x1')) !== center, axis.center)
  assert.equal(await endpoint.evaluate((group) => Math.abs(group.transform.baseVal.getItem(0).matrix.e -
    Number(group.ownerSVGElement.querySelector('[data-needle]').getAttribute('x1'))) < .001), true)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await settings.getByRole('button', { name: /Manage scale.*Mock scale/ }).waitFor()
  await settings.getByRole('checkbox', { name: 'Recipe guide' }).uncheck()
  await page.getByRole('button', { name: 'Close' }).click()
  await page.waitForFunction(() => document.querySelector('[data-guide]').getAttribute('d') === '')
  await page.clock.fastForward(114000)
  await waitText(chart.locator('[data-clock]'), /^02:4[67]$/)
  await waitText(page.getByTestId('weight'), '239.7')
  await page.getByRole('button', { name: 'Finish brew' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).waitFor()
  await page.clock.runFor(100)
  const finishClock = await chart.locator('[data-clock]').textContent()
  await page.clock.fastForward(2000)
  assert.equal(await chart.locator('[data-clock]').textContent(), finishClock)
  assert.equal(await page.getByTestId('weight').textContent(), '239.7')
  const scrubber = page.getByRole('slider', { name: 'Brew position' })
  const bounds = await chart.boundingBox()
  const duration = Number(await scrubber.getAttribute('aria-valuemax'))
  const x = (seconds) => bounds.x + bounds.width * (axis.left + axis.width * seconds / duration) / axis.viewWidth
  const y = bounds.y + bounds.height / 2
  await page.mouse.click(x(52.3), y)
  await waitText(chart.locator('[data-clock]'), '00:52')
  assert.ok(Number(await page.getByTestId('weight').textContent()) > 90)
  assert.notEqual(await page.locator('.flow-value > span').first().textContent(), '—')
  await page.mouse.move(x(52.3), y)
  await page.mouse.down()
  await page.mouse.move(x(30), y, { steps: 5 })
  await page.mouse.up()
  await waitText(chart.locator('[data-clock]'), '00:30')
  assert.equal(await page.getByTestId('weight').textContent(), '—')
  await scrubber.press('ArrowRight')
  await waitText(chart.locator('[data-clock]'), '00:31')
  const selectedSec = Number(await scrubber.getAttribute('aria-valuenow'))
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const needle = chart.locator('[data-needle]')
  await page.waitForFunction((center) => Number(document.querySelector('[data-needle]').getAttribute('x1')) === center, axis.center)
  await waitText(chart.locator('[data-clock]'), '00:31')
  const panCenterX = bounds.x + bounds.width * axis.center / axis.viewWidth
  await page.mouse.click(panCenterX + 15, y)
  assert.equal(Number(await scrubber.getAttribute('aria-valuenow')), selectedSec)
  await page.mouse.move(panCenterX, y)
  await page.mouse.down()
  await page.mouse.move(panCenterX - (52.3 - selectedSec) * bounds.width * axis.width / (axis.viewWidth * 53), y, { steps: 8 })
  await page.mouse.up()
  await waitText(chart.locator('[data-clock]'), '00:52')
  assert.equal(Number(await needle.getAttribute('x1')), axis.center)
  assert.ok(Number(await page.getByTestId('weight').textContent()) > 90)
  await page.getByRole('button', { name: 'Overview' }).click()
  await page.waitForFunction((center) => Number(document.querySelector('[data-needle]').getAttribute('x1')) !== center, axis.center)
  await waitText(chart.locator('[data-clock]'), '00:52')
  await scrubber.press('End')
  await waitText(chart.locator('[data-clock]'), finishClock)
  assert.match(await scrubber.getAttribute('aria-valuetext'), /End of brew$/)
  await scrubber.press('ArrowLeft')
  await page.getByRole('button', { name: 'End of brew', exact: true }).click()
  await waitText(chart.locator('[data-clock]'), finishClock)
  assert.equal(await page.getByTestId('weight').textContent(), '239.7')
  const newBrew = page.getByRole('button', { name: 'New brew', exact: true })
  const confirmation = page.getByRole('dialog', { name: 'New brew', exact: true })
  await newBrew.click()
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await page.getByTestId('weight').textContent(), '239.7')
  await newBrew.click()
  await confirmation.getByRole('button', { name: 'New brew', exact: true }).click()
  await page.getByRole('button', { name: 'Start brew' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Finish brew' }).count(), 0)
  await page.getByRole('button', { name: 'Tare scale' }).waitFor()
  await library(page)
  await page.getByRole('button', { name: 'Free brew' }).click()
  await page.getByRole('button', { name: 'Select recipe · Free brew' }).waitFor()
  assert.deepEqual(errors, [])
})

test('guided flow clamps large deviations and centers a stopped pour during a wait', async (t) => {
  const ctx = await context(t, { reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const recipe = { version: 4, name: 'Flow check', doseG: 15, profile: [
    { type: 'step', waterG: 3, pourSec: 3, waitSec: 0 },
    { type: 'step', waterG: 65, pourSec: 13, waitSec: 20 },
  ] }
  await page.goto(base + recipeFragment(recipe))
  await page.getByRole('button', { name: 'Save copy', exact: true }).click()
  await page.locator('.recipe-row-main').filter({ hasText: recipe.name }).click()
  await page.clock.install()
  await connectMockForManualStart(page)
  await page.getByRole('button', { name: 'Start brew', exact: true }).click()

  const flow = page.locator('.flow-value > span').first()
  const gauge = page.locator('.flow-gauge ellipse')
  const activePour = page.locator('[data-timeline] .phase-pour.phase-active')
  const otherPour = page.locator('[data-timeline] .phase-pour:not(.phase-active)')
  await page.clock.runFor(1800)
  assert.ok(Number(await flow.textContent()) > 4)
  assert.equal(await gauge.getAttribute('cx'), '145.00')
  assert.equal(await activePour.getAttribute('height'), '7')
  assert.equal(await otherPour.getAttribute('height'), '5')
  const activeFill = await activePour.evaluate((bar) => getComputedStyle(bar).fill)
  assert.notEqual(activeFill, await otherPour.evaluate((bar) => getComputedStyle(bar).fill))

  await page.clock.fastForward(8300)
  await page.clock.runFor(650)
  assert.equal(await flow.textContent(), '0.0')
  assert.equal(await gauge.getAttribute('cx'), '5.00')

  await page.clock.fastForward(6000)
  await page.clock.runFor(650)
  assert.equal(await activePour.count(), 0)
  const activeWait = page.locator('[data-timeline] .phase-active')
  assert.equal(await activeWait.getAttribute('height'), '7')
  assert.equal(await activeWait.evaluate((bar) => getComputedStyle(bar).fill), activeFill)
  assert.equal(await flow.textContent(), '0.0')
  assert.equal(await gauge.getAttribute('cx'), '75.00')
})

test('a disconnected brew distinguishes the last weight from unavailable flow and resumes on reconnect', async (t) => {
  const ctx = await context(t, { reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await openBrew(page)
  await page.clock.install()
  await connectMockForManualStart(page)
  await page.getByRole('button', { name: 'Start brew', exact: true }).click()
  await page.clock.fastForward(2400)
  await page.clock.runFor(350)
  const flow = page.locator('.flow-value > span').first()
  const gauge = page.locator('.flow-gauge ellipse')
  const endpoint = page.locator('[data-endpoint]')
  assert.ok(Number(await flow.textContent()) > 0)
  assert.equal(await gauge.getAttribute('visibility'), 'visible')
  const manage = async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Manage scale/ }).click()
    return page.getByRole('dialog', { name: 'Manage scale', exact: true })
  }
  const scale = await manage()
  await scale.getByRole('button', { name: 'Disconnect' }).click()
  await scale.getByRole('button', { name: 'Close' }).click()
  await page.getByText('Last weight', { exact: true }).waitFor()
  assert.ok(Number(await page.getByTestId('weight').textContent()) > 0)
  assert.equal(await flow.textContent(), '—')
  await page.waitForFunction(() => document.querySelector('.flow-gauge ellipse').getAttribute('visibility') === 'hidden'
    && document.querySelector('[data-endpoint]').getAttribute('data-state') === 'stale')
  await (await manage()).getByRole('button', { name: 'Connect mock scale' }).click()
  await page.clock.runFor(500)
  await page.getByText('Brewing', { exact: true }).waitFor()
  assert.ok(Number(await flow.textContent()) > 0)
  assert.equal(await gauge.getAttribute('visibility'), 'visible')
  assert.equal(await endpoint.getAttribute('data-state'), 'live')
})

test('pour detection is on by default, can be cancelled and remembers when disabled', async (t) => {
  const ctx = await context(t, { reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await openBrew(page)
  const settingsButton = page.getByRole('button', { name: 'Settings', exact: true })
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true })
  const detect = settings.getByRole('checkbox', { name: 'Start on pour', exact: true })
  await settingsButton.click()
  assert.equal(await detect.isChecked(), true)
  await settings.getByRole('button', { name: 'Close' }).click()
  await page.clock.install()
  await page.getByRole('button', { name: 'Connect scale', exact: true }).click()
  await page.getByRole('button', { name: 'Connect mock scale' }).click()
  const arm = page.getByRole('button', { name: 'Wait for a pour', exact: true }).filter({ has: page.locator('.icon-play') })
  const cancel = page.getByRole('button', { name: 'Cancel pour detection', exact: true })
  const clock = page.locator('[data-clock]')
  await arm.click()
  await page.clock.runFor(1500)
  await page.getByRole('status').getByText('Waiting for a pour').waitFor()
  assert.equal(await clock.textContent(), '00:00')
  assert.equal(await cancel.locator('.icon-close').count(), 1)
  await cancel.click()
  await page.clock.runFor(3500)
  assert.equal(await clock.textContent(), '00:00')
  assert.equal(await page.getByRole('button', { name: 'Finish brew', exact: true }).count(), 0)
  await arm.click()
  await page.clock.runFor(4700)
  await page.getByRole('button', { name: 'Finish brew', exact: true }).waitFor()
  await waitText(clock, '00:01')
  assert.match(await page.locator('[data-actual]').getAttribute('d'), /L/)
  await page.getByRole('button', { name: 'Finish brew', exact: true }).click()
  await page.getByRole('status').getByText('Brew complete', { exact: true }).waitFor()
  await settingsButton.click()
  await detect.uncheck()
  await settings.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Select recipe · Daily brew' }).waitFor()
  await settingsButton.click()
  assert.equal(await detect.isChecked(), false)
})

test('brewing controls follow the viewport and the plot takes the remaining height', async (t) => {
  const ctx = await context(t, { viewport: { width: 390, height: 720 } })
  const page = await ctx.newPage()
  await openBrew(page)

  async function layout(height) {
    await page.setViewportSize({ width: 390, height })
    await page.waitForFunction(() => {
      const chart = document.querySelector('.live-chart')
      const bounds = chart.getBoundingClientRect()
      const { width, height } = chart.viewBox.baseVal
      return Math.abs(width * bounds.height / bounds.width - height) < 1
    })
    return page.evaluate(() => ({
      plotHeight: Number(document.querySelector('[data-plot-clip]').getAttribute('height')),
      controlsBottomGap: innerHeight - document.querySelector('.brew-actions').getBoundingClientRect().bottom,
      documentHeight: document.documentElement.scrollHeight,
    }))
  }
  const compact = await layout(720)
  const tall = await layout(900)
  assert.ok(tall.plotHeight > compact.plotHeight + 140)
  assert.ok(Math.abs(compact.controlsBottomGap - 30) <= 1)
  assert.ok(Math.abs(tall.controlsBottomGap - 30) <= 1)
  assert.equal(tall.documentHeight, 900)

  for (const [width, height] of [[480, 850], [700, 320], [800, 1280], [1280, 800]]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(() => {
      const svg = document.querySelector('.live-chart')
      return Math.abs(svg.viewBox.baseVal.width - svg.getBoundingClientRect().width) < 1
    })
    const wide = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect()
      const plot = document.querySelector('[data-plot-clip]')
      const ticks = document.querySelector('[data-time-clip]')
      return {
        chartWidth: box('.live-chart').width,
        stacked: box('.metrics').bottom <= box('.live-chart-area').top && box('.live-chart-area').bottom <= box('.brew-actions').top,
        plotHeight: plot.height.baseVal.value,
        trackAligned: plot.width.baseVal.value === ticks.width.baseVal.value,
        plotInset: document.querySelector('.live-chart').viewBox.baseVal.width - plot.x.baseVal.value - plot.width.baseVal.value,
        labelsInside: [...document.querySelectorAll('[data-y] text')].every((label) =>
          label.x.baseVal.getItem(0).value < plot.x.baseVal.value + plot.width.baseVal.value),
        scrollWidth: document.documentElement.scrollWidth,
      }
    })
    if (width >= 600 && height >= 480) assert.ok(wide.chartWidth >= width - 64 && wide.chartWidth <= width - 40)
    else assert.equal(wide.chartWidth, Math.min(520, width) - 40)
    assert.equal(wide.stacked, true)
    assert.ok(wide.plotHeight >= 90)
    assert.equal(wide.trackAligned, true)
    assert.ok(wide.plotInset <= 8)
    assert.equal(wide.labelsInside, true)
    assert.equal(wide.scrollWidth, width)
  }
  const connect = page.getByRole('button', { name: 'Connect scale', exact: true })
  await connect.scrollIntoViewIfNeeded()
  assert.ok((await connect.boundingBox()).height >= 44)
  await connect.click()
  await page.getByRole('dialog', { name: 'Connect scale', exact: true }).waitFor()
})

test('installed layout stays within the viewport when the dynamic height grows after reload', async (t) => {
  const ctx = await context(t, { viewport: { width: 390, height: 720 }, serviceWorkers: 'block' })
  let reloaded = false
  await ctx.route('**/*.css', async (route) => {
    const response = await route.fetch()
    // Model the standalone media match and the incorrect dvh value on Android after a reload.
    const css = (await response.text()).replace(/@media\s*\(\s*display-mode:\s*standalone\s*\)/g, '@media all')
    const body = reloaded ? css.replace(/min-height:\s*100dvh\b/g, 'min-height:calc(100svh + 48px)') : css
    await route.fulfill({ response, body })
  })
  const page = await ctx.newPage()
  await openBrew(page)
  const layout = () => page.evaluate(() => ({
    height: document.scrollingElement.scrollHeight,
    controlsBottom: document.querySelector('.brew-actions').getBoundingClientRect().bottom,
  }))
  const initial = await layout()
  assert.equal(initial.height, 720)
  assert.ok(Math.abs(initial.controlsBottom - 690) <= 1)

  reloaded = true
  await page.reload()
  await page.getByRole('button', { name: 'Connect scale', exact: true }).waitFor()
  assert.deepEqual(await layout(), initial)

  await library(page)
  await page.getByRole('button', { name: 'Daily brew menu', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight > innerHeight))
})

test('library and editor validate, derive, reorder and persist at 320px and in landscape', async (t) => {
  const ctx = await context(t, { viewport: { width: 320, height: 700 } })
  const page = await ctx.newPage()
  await openBrew(page)
  await library(page)
  assert.equal(await page.getByRole('button', { name: /Daily brew.*15 g/ }).getAttribute('aria-current'), 'true')
  await page.getByRole('button', { name: 'Daily brew menu' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Recipe name').fill('아침 레시피')
  const profile = page.getByRole('region', { name: 'Brew profile' })
  const preview = profile.getByRole('img', { name: 'Recipe weight preview' })
  const guideEnd = preview.locator('.preview-time-end')
  const dividers = preview.locator('.preview-step-divider')
  const stepTimes = preview.locator('.preview-step-time')
  const p2Start = profile.getByRole('button', { name: 'Reorder P2' }).locator('.stage-start')
  await waitText(p2Start, '1:20')
  await waitText(guideEnd, '2:40')
  assert.equal(await guideEnd.textContent(), '2:40')
  assert.deepEqual(await stepTimes.allTextContents(), ['0:40', '1:20'])
  assert.deepEqual(await dividers.locator('title').allTextContents(), ['0:40', '1:20'])
  assert.equal(await dividers.first().evaluate((line) => getComputedStyle(line).strokeDasharray), '2px, 4px')
  assert.equal(await preview.getAttribute('aria-describedby'), await preview.locator('desc').getAttribute('id'))
  const p1Wait = profile.getByLabel('P1 Wait (s)')
  await p1Wait.focus()
  await preview.locator('.preview-step-range').waitFor()
  assert.equal(await preview.evaluate((svg) => {
    const range = svg.querySelector('.preview-step-range')
    const firstPhase = svg.querySelector('.phase[data-active]')
    return range.x.baseVal.value === firstPhase.x.baseVal.value && svg.querySelectorAll('.phase[data-active]').length === 2
  }), true)
  await p1Wait.fill('')
  await waitText(p2Start, '—')
  await waitText(guideEnd, '—')
  assert.equal(await dividers.count(), 0)
  await p1Wait.fill('30')
  await waitText(p2Start, '1:30')
  await waitText(guideEnd, '2:50')
  assert.deepEqual(await stepTimes.allTextContents(), ['0:40', '1:30'])
  await p1Wait.fill('20')
  await p1Wait.blur()
  assert.equal(await preview.locator('.preview-step-range').count(), 0)
  const plot = await preview.evaluate((svg) => {
    const right = svg.querySelector('.grid-line').x2.baseVal.value
    const curve = svg.querySelector('.profile-line')
    const timeline = [...svg.querySelectorAll('.phase')].at(-1)
    return {
      edge: svg.viewBox.baseVal.width - right,
      curveGap: right - curve.getPointAtLength(curve.getTotalLength()).x,
      timelineGap: right - timeline.x.baseVal.value - timeline.width.baseVal.value,
      labelsInside: [...svg.querySelectorAll('.chart-weight-labels text')].every((label) => label.x.baseVal[0].value < right),
    }
  })
  assert.ok(plot.edge <= 8)
  assert.ok(Math.abs(plot.curveGap) < 0.01)
  assert.ok(plot.timelineGap <= 3)
  assert.equal(plot.labelsInside, true)
  const dose = page.getByLabel('Coffee · g')
  await dose.fill('15g')
  assert.equal(await dose.inputValue(), '15')
  await dose.fill('15,5')
  assert.equal(await dose.inputValue(), '15,5')
  await dose.fill('')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByText('Enter a value.', { exact: true }).waitFor()
  assert.equal(await dose.evaluate((input) => input === document.activeElement), true)
  await dose.fill('20')
  const ratio = profile.getByLabel('Brew ratio')
  const total = profile.getByLabel('Total water')
  await waitText(ratio, '1:12')
  const firstPourWater = profile.getByLabel('P1 Water (g)')
  await firstPourWater.fill('110')
  await waitText(total, '250 g')
  await waitText(ratio, '1:12.5')
  await firstPourWater.fill('100')
  const p1Name = profile.getByLabel('Step 2 name', { exact: true })
  await p1Name.fill('임시 이름')
  assert.equal(await profile.getByLabel('임시 이름 Pour (s)').inputValue(), '20')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await p1Name.fill('P1')
  assert.equal(await page.getByLabel('P1 Pour (s)').inputValue(), '20')
  const flowToggle = profile.getByRole('button', { name: 'Edit by flow' })
  const lastWater = profile.getByLabel('P2 Water (g)')
  const lastPour = profile.getByLabel('P2 Pour (s)')
  assert.equal(await profile.getByLabel('P2 Wait (s)').inputValue(), '60')
  await lastWater.fill('0')
  await lastPour.fill('0')
  assert.equal(await flowToggle.getAttribute('aria-pressed'), 'false')
  const toggleBounds = await flowToggle.boundingBox()
  assert.ok(toggleBounds.width >= 44 && toggleBounds.height >= 44)
  await flowToggle.press('Enter')
  assert.equal(await flowToggle.getAttribute('aria-pressed'), 'true')
  const rate = profile.getByLabel('P1 Flow (g/s)')
  assert.equal(await rate.inputValue(), '5')
  await rate.fill('4..5')
  assert.equal(await rate.inputValue(), '5')
  await rate.fill('-4')
  assert.equal(await rate.inputValue(), '5')
  assert.equal(await profile.getByLabel('P2 Flow (g/s)').count(), 0)
  assert.equal(await profile.locator('.stage-no-flow').textContent(), '—')
  await lastWater.fill('100')
  await profile.getByLabel('P2 Flow (g/s)').fill('5')
  await rate.fill('0')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  assert.equal(await rate.getAttribute('aria-invalid'), 'true')
  assert.equal(await rate.evaluate((input) => {
    const error = document.getElementById(input.getAttribute('aria-describedby') ?? '')
    const field = input.getBoundingClientRect()
    const header = document.querySelector('.screen-header').getBoundingClientRect()
    return input === document.activeElement && error && error.getBoundingClientRect().width > field.width * 2 &&
      field.top >= header.bottom && error.getBoundingClientRect().bottom <= innerHeight
  }), true)
  await waitText(guideEnd, '—')
  const curve = preview.locator('.profile-line')
  const previousPath = await curve.getAttribute('d')
  assert.equal(await dividers.count(), 0)
  await rate.fill('4')
  assert.notEqual(await curve.getAttribute('d'), previousPath)
  await waitText(p2Start, '1:25')
  await waitText(guideEnd, '2:45')
  assert.deepEqual(await stepTimes.allTextContents(), ['0:40', '1:25'])
  await firstPourWater.fill('120')
  assert.equal(await rate.inputValue(), '4.8')
  await firstPourWater.fill('100')
  assert.equal(await rate.inputValue(), '4')
  await flowToggle.click()
  assert.equal(await page.getByLabel('P1 Pour (s)').inputValue(), '25')
  assert.equal(await page.getByLabel('P1 Water (g)').inputValue(), '100')
  const firstGrip = page.getByRole('button', { name: 'Reorder P1' })
  const secondGrip = page.getByRole('button', { name: 'Reorder P2' })
  await secondGrip.scrollIntoViewIfNeeded()
  await firstGrip.scrollIntoViewIfNeeded()
  const from = await firstGrip.boundingBox()
  const to = await secondGrip.boundingBox()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height * .75, { steps: 6 })
  await page.locator('[data-drop="after"]').waitFor()
  await page.mouse.up()
  const stageNames = profile.getByRole('textbox', { name: /^Step \d+ name$/ })
  const names = () => stageNames.evaluateAll((inputs) => inputs.map((input) => input.value))
  assert.deepEqual(await names(), ['Bloom', 'P2', 'P1'])
  await waitText(p2Start, '0:40')
  await firstGrip.press('ArrowUp')
  assert.deepEqual(await names(), ['Bloom', 'P1', 'P2'])
  await firstGrip.press('ArrowDown')
  assert.deepEqual(await names(), ['Bloom', 'P2', 'P1'])
  assert.equal(await page.getByLabel('P1 Pour (s)').inputValue(), '25')
  const stageName = profile.getByLabel('Step 1 name', { exact: true })
  await stageName.clear()
  await stageName.pressSequentially('a'.repeat(40))
  assert.equal(await stageName.inputValue(), 'a'.repeat(32))
  await stageName.blur()
  assert.equal(await stageName.evaluate((input) => getComputedStyle(input).textOverflow), 'ellipsis')
  await stageName.fill('뜸 들이기')
  await profile.getByLabel('P1 Wait (s)').fill('45')
  const reminders = page.getByRole('region', { name: 'Reminders' })
  await reminders.getByRole('button', { name: 'Add reminder' }).click()
  const reminderText = '드리퍼를 가볍게 돌려서 커피층을 고르게 정리하세요.'
  const reminderContent = page.getByLabel('Reminder text')
  const reminderTime = page.getByLabel('Reminder time (seconds from brew start)')
  const reminderPreview = page.locator('.reminder-text-preview')
  assert.equal(await reminderContent.evaluate((input) => input === document.activeElement), true)
  await reminderContent.blur()
  const compactHeight = (await reminderContent.boundingBox()).height
  await reminderContent.fill(reminderText)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('Enter a value.', { exact: true }).waitFor()
  assert.equal(await reminderTime.evaluate((input) => {
    const { top, bottom } = input.closest('.field').getBoundingClientRect()
    return input === document.activeElement && top >= 0 && bottom <= innerHeight
  }), true)
  await reminderContent.focus()
  assert.ok((await reminderContent.boundingBox()).height > compactHeight)
  assert.equal(await reminderPreview.isVisible(), false)
  await reminderTime.fill('3600')
  const activeReminder = preview.locator('.reminder-mark[data-active="true"]')
  await activeReminder.waitFor({ state: 'attached' })
  assert.equal(await activeReminder.locator('title').textContent(), reminderText)
  const markerBounds = () => preview.locator('.reminder-mark').evaluate((bar) => [bar.getAttribute('y'), bar.getAttribute('height')])
  const markerSize = (marker) => marker.evaluate((bar) => {
    const { width, height } = bar.getBoundingClientRect()
    return [width, height].map((value) => Math.round(value * 10) / 10)
  })
  const markerFill = (marker) => marker.evaluate((bar) => getComputedStyle(bar).fill)
  assert.deepEqual(await markerSize(activeReminder), [4.5, 15])
  await page.setViewportSize({ width: 1000, height: 844 })
  await page.waitForFunction(() => Math.abs(document.querySelector('.reminder-mark').getBoundingClientRect().height - 15) < 0.05)
  assert.deepEqual(await markerSize(activeReminder), [4.5, 15])
  await page.setViewportSize({ width: 320, height: 700 })
  await page.waitForFunction(() => Math.abs(document.querySelector('.reminder-mark').getBoundingClientRect().height - 15) < 0.05)
  const editorActiveFill = await markerFill(activeReminder)
  const focusedMarkerBounds = await markerBounds()
  await reminderContent.focus()
  assert.equal(await activeReminder.count(), 1)
  await reminderTime.blur()
  await reminderContent.blur()
  assert.equal(await activeReminder.count(), 0)
  assert.deepEqual(await markerBounds(), focusedMarkerBounds)
  assert.ok(await preview.evaluate((svg) =>
    svg.querySelector('.preview-time-end').x.baseVal.getItem(0).value < svg.querySelector('.reminder-mark').x.baseVal.value))
  assert.ok(await reminderTime.evaluate((input) => {
    const style = getComputedStyle(input)
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.font = style.fontSize + ' ' + style.fontFamily
    return input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= ctx.measureText(input.value).width
  }))
  await reminderTime.fill('25')
  const compactReminder = await reminderContent.boundingBox()
  assert.equal(compactReminder.height, compactHeight)
  assert.equal(compactReminder.y, (await reminderTime.boundingBox()).y)
  assert.equal(await reminderPreview.isVisible(), true)
  assert.deepEqual(await names(), ['뜸 들이기', 'P2', 'P1'])
  await profile.getByRole('button', { name: '+ Step', exact: true }).click()
  const deleteStep = profile.getByRole('button', { name: 'Delete step · Step 4', exact: true })
  const removeStep = page.getByRole('dialog', { name: 'Delete step', exact: true })
  await deleteStep.click()
  await removeStep.getByRole('button', { name: 'Cancel' }).click()
  assert.equal(await stageNames.count(), 4)
  await deleteStep.click()
  await removeStep.getByRole('button', { name: 'Delete', exact: true }).click()
  assert.equal(await stageNames.count(), 3)
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Reorder P1')
  await reminders.getByRole('button', { name: 'Add reminder' }).click()
  await reminders.getByRole('button', { name: 'Delete reminder 2' }).click()
  const removeReminder = page.getByRole('dialog', { name: 'Delete reminder', exact: true })
  assert.equal(await removeReminder.getByRole('button', { name: 'Close' }).count(), 0)
  await removeReminder.getByRole('button', { name: 'Delete', exact: true }).click()
  assert.equal(await reminderContent.count(), 1)
  await page.getByRole('textbox', { name: 'Notes', exact: true }).fill('분쇄도를 다시 확인')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: '아침 레시피 menu' }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: '아침 레시피 menu' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  assert.equal(await stageName.inputValue(), '뜸 들이기')
  assert.equal(await page.getByLabel('P1 Wait (s)').inputValue(), '45')
  assert.equal(await reminderTime.inputValue(), '25')
  assert.equal(await reminderContent.inputValue(), reminderText)
  await page.getByRole('button', { name: 'Back to recipes' }).click()
  await page.getByRole('button', { name: /아침 레시피.*20 g/ }).click()
  await page.getByRole('button', { name: 'Select recipe · 아침 레시피' }).waitFor()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await connectMockForManualStart(page)
  await page.getByRole('button', { name: 'Start brew' }).click()
  const status = page.locator('.brew-status')
  const liveMarker = page.locator('[data-reminders] .reminder-mark')
  const highlightedMarker = page.locator('[data-reminders] .reminder-mark[data-active="true"]')
  await page.clock.fastForward(21000)
  assert.equal(await status.textContent(), 'Brewing')
  assert.equal(await liveMarker.getAttribute('data-active'), 'false')
  const normalWeight = await status.evaluate((element) => Number(getComputedStyle(element).fontWeight))
  await page.clock.fastForward(4500)
  await waitText(status, reminderText)
  assert.ok(await status.locator('.brew-reminder').evaluate((element) => Number(getComputedStyle(element).fontWeight)) > normalWeight)
  assert.equal(await page.locator('.brew-meta').getByText(reminderText).count(), 0)
  await highlightedMarker.waitFor({ state: 'attached' })
  assert.deepEqual(await markerSize(highlightedMarker), [4.5, 15])
  assert.equal(await markerFill(highlightedMarker), editorActiveFill)
  assert.equal(await markerFill(page.locator('[data-timeline] .phase-active')), editorActiveFill)
  await page.clock.fastForward(10000)
  await waitText(status, 'Brewing')
  await highlightedMarker.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Finish brew' }).click()
  const review = page.getByRole('slider', { name: 'Brew position' })
  await review.press('Home')
  await review.press('PageUp')
  await review.press('PageUp')
  assert.equal(await liveMarker.getAttribute('data-active'), 'false')
  await review.press('PageUp')
  await highlightedMarker.waitFor({ state: 'attached' })
  assert.deepEqual(await markerSize(highlightedMarker), [4.5, 15])
  await waitText(status, reminderText)
  await review.press('End')
  await highlightedMarker.waitFor({ state: 'detached' })
  assert.equal(await status.locator('.brew-reminder').count(), 0)
  await page.setViewportSize({ width: 700, height: 320 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 700)
})

test('unsaved recipe changes survive cancelling in-app and browser navigation', async (t) => {
  const ctx = await context(t, { viewport: { width: 700, height: 320 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await openBrew(page)
  await library(page)
  const libraryURL = page.url()
  await page.getByRole('button', { name: 'Daily brew menu' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('heading', { name: 'Edit recipe' }).waitFor()
  const editorURL = page.url()

  await page.getByRole('button', { name: 'Delete step · Bloom' }).click()
  const remove = page.getByRole('dialog', { name: 'Delete step' })
  const confirm = await remove.getByRole('button', { name: 'Delete', exact: true }).boundingBox()
  const cancel = await remove.getByRole('button', { name: 'Cancel', exact: true }).boundingBox()
  const scrollBody = await remove.locator('.sheet-body').boundingBox()
  assert.ok(Math.abs(confirm.width - cancel.width) < 1 && confirm.y === cancel.y)
  assert.ok(confirm.y >= scrollBody.y + scrollBody.height)
  assert.ok(confirm.y + confirm.height <= 320)
  await remove.getByRole('button', { name: 'Cancel', exact: true }).click()
  const stageName = page.getByLabel('Step 1 name', { exact: true })
  await stageName.fill('편집 중인 단계')
  const leave = page.getByRole('dialog', { name: 'Leave recipe editor?' })
  await page.evaluate(() => history.back())
  await leave.getByRole('button', { name: 'Cancel' }).click()
  await page.waitForURL(editorURL)
  assert.equal(await stageName.inputValue(), '편집 중인 단계')

  const name = page.getByLabel('Recipe name')
  await name.fill('편집 중인 레시피')
  await page.getByRole('button', { name: 'Back to recipes' }).click()
  await leave.getByRole('button', { name: 'Cancel' }).click()
  assert.equal(await name.inputValue(), '편집 중인 레시피')
  await page.evaluate(() => history.back())
  await leave.getByRole('button', { name: 'Discard changes' }).click()
  await page.waitForURL(libraryURL)
  await page.getByRole('button', { name: 'Daily brew menu' }).waitFor()
  await page.evaluate(() => history.forward())
  await page.waitForURL(editorURL)
  assert.equal(await name.inputValue(), 'Daily brew')
})

test('recipe deletion uses an in-app confirmation and supports Escape', async (t) => {
  const ctx = await context(t)
  const page = await ctx.newPage()
  await openBrew(page)
  await library(page)
  const starterNames = ['One cup · 1 pour', 'Two cups · 3 pours']
  for (const name of starterNames) await page.getByRole('button', { name: `${name} menu`, exact: true }).waitFor()
  assert.equal(await page.locator('.recipe-row').count(), 4)
  const menuButton = page.getByRole('button', { name: 'Daily brew menu' })
  await menuButton.click()
  const menu = page.getByRole('dialog', { name: 'Daily brew', exact: true })
  await menu.getByRole('button', { name: 'Delete', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: 'Delete recipe', exact: true })
  const cancel = confirmation.getByRole('button', { name: 'Cancel', exact: true })
  assert.equal(await cancel.evaluate((button) => document.activeElement === button), true)
  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Delete', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click()
  await menuButton.waitFor({ state: 'detached' })
  await page.reload()
  for (const name of starterNames) {
    await page.getByRole('button', { name: `${name} menu`, exact: true }).click()
    await page.getByRole('dialog', { name, exact: true }).getByRole('button', { name: 'Delete', exact: true }).click()
    await confirmation.getByRole('button', { name: 'Delete', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Add default recipe' }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: 'Add default recipe' }).waitFor()
  assert.equal(await page.locator('.recipe-row').count(), 1)
  assert.equal(await menuButton.count(), 0)
})

test('upgrades saved v3 recipes to the current editor fields without losing preparation details', async (t) => {
  const ctx = await context(t)
  const page = await ctx.newPage()
  const recipe = {
    version: 3, name: '기존 한 잔', doseG: 18, temperatureC: 94,
    grind: '가'.repeat(120), dripper: '나'.repeat(120), filter: '다'.repeat(120), water: '라'.repeat(120), notes: '마'.repeat(4000),
    stages: [{ type: 'step', name: '첫 붓기', waterG: 270, pourSec: 48, waitSec: 0 }],
  }
  await seedLibrary(page, 10, { existing: recipe }, { selectedId: 'existing' })
  await page.goto(base)
  await page.getByRole('button', { name: `Select recipe · ${recipe.name}` }).waitFor()
  await library(page)
  await page.getByRole('button', { name: 'One cup · 1 pour menu', exact: true }).waitFor()
  assert.equal(await page.locator('.recipe-row').count(), 4)
  await page.getByRole('button', { name: `${recipe.name} menu` }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  assert.equal(await page.getByLabel('Water temp · °C').inputValue(), '94')
  assert.equal(await page.getByLabel('첫 붓기 Water (g)').inputValue(), '270')
  assert.equal(await page.getByLabel('Notes').inputValue(), [
    `분쇄도: ${recipe.grind}`, `드리퍼: ${recipe.dripper}`, `필터: ${recipe.filter}`, `사용한 물: ${recipe.water}`, '', recipe.notes,
  ].join('\n'))
})

test('updates previously installed examples and preserves a modified example', async (t) => {
  const ctx = await context(t)
  const page = await ctx.newPage()
  const step = (name, waterG, pourSec, waitSec) => ({ type: 'step', name, waterG, pourSec, waitSec })
  const daily = {
    version: 4, name: 'Daily brew', doseG: 15, waterTempC: 93,
    profile: [step('블룸', 40, 8, 32), step('P1', 100, 20, 20), step('P2', 100, 20, 0), step('배수', 0, 0, 60)],
    prepNote: '드리퍼: V60 02\n필터: Cafec Abaca\n사용한 물: 정수기 물',
  }
  const single = {
    version: 4, name: '한 잔 · 1푸어', doseG: 12, waterTempC: 92,
    profile: [step('블룸', 36, 8, 30), step('P1', 156, 32, 0), step('배수', 0, 0, 55)],
  }
  const retired = {
    version: 4, name: '균등 3푸어', doseG: 15, waterTempC: 93,
    profile: [step('블룸', 45, 9, 31), step('P1', 65, 15, 15), step('P2', 65, 15, 15), step('P3', 65, 15, 0), step('배수', 0, 0, 55)],
  }
  const modified = { ...retired, prepNote: '직접 작성한 메모' }
  await seedLibrary(page, 20, { daily, single, retired, modified }, { selectedId: 'retired', starterRecipesAdded: true })
  await openBrew(page)
  await library(page)
  assert.equal(await page.locator('.recipe-row').count(), 4)

  for (const [name, last, wait, end, rows] of [
    ['Daily brew', 'P2', '60', '2:40', 3],
    ['One cup · 1 pour', 'P1', '55', '2:05', 2],
  ]) {
    await page.getByRole('button', { name: `${name} menu`, exact: true }).click()
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    assert.equal(await page.getByLabel(`${last} Wait (s)`).inputValue(), wait)
    assert.equal(await page.getByRole('textbox', { name: /^Step \d+ name$/ }).count(), rows)
    assert.equal(await page.locator('.preview-time-end').textContent(), end)
    await page.getByRole('button', { name: 'Back to recipes' }).click()
  }
  await page.getByRole('button', { name: `${retired.name} menu`, exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  assert.equal(await page.getByLabel('Notes').inputValue(), modified.prepNote)
  assert.equal(await page.getByLabel('배수 Wait (s)').inputValue(), '55')
})

test('shared Korean recipe preview, copy, JSON export/import and offline launch under the Pages base', async (t) => {
  const ctx = await context(t, { viewport: { width: 430, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  await openBrew(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  const recipe = { version: 4, name: '제주 한 잔', doseG: 15, waterTempC: 93,
    profile: [{ type: 'step', name: 'P1', waterG: 240, pourSec: 48, waitSec: 0 },
      { type: 'reminder', text: '드리퍼를 가볍게 돌려주세요.', atSec: 35 },
      { type: 'reminder', text: '기존 자동 시각' }],
    prepNote: 'C40 22클릭 · V60 · 아바카\n테스트 🫖' }
  const link = base + recipeFragment(recipe)
  await page.goto(link)
  await page.getByRole('heading', { name: recipe.name }).waitFor()
  await page.getByRole('listitem').getByText(recipe.profile[1].text, { exact: true }).waitFor()
  await page.getByText('테스트 🫖', { exact: false }).waitFor()
  await page.getByRole('button', { name: 'Cancel import', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: `${recipe.name} menu` }).count(), 0)
  await page.goto(link)
  await page.getByRole('button', { name: 'Save copy' }).click()
  await page.getByRole('button', { name: `${recipe.name} menu` }).click()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('status').getByText('Link copied.').waitFor()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.equal(copied, link)
  assert.equal(new URL(copied).pathname, route)
  await page.getByRole('button', { name: `${recipe.name} menu` }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const exported = await download
  assert.deepEqual(JSON.parse(await readFile(await exported.path(), 'utf8')), recipe)
  await page.locator('input[type=file]').setInputFiles(await exported.path())
  await page.getByRole('button', { name: 'Save copy' }).click()
  const originalMenus = page.getByRole('button', { name: `${recipe.name} menu` })
  await originalMenus.nth(1).waitFor()
  await originalMenus.first().click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const prepNote = page.getByRole('textbox', { name: 'Notes', exact: true })
  assert.equal(await prepNote.inputValue(), recipe.prepNote)
  const legacyReminder = page.locator('.reminder-row').filter({ has: page.getByText('기존 자동 시각', { exact: true }) })
  assert.equal(await legacyReminder.getByLabel('Reminder time (seconds from brew start)').inputValue(), '48')
  const editedName = '제주 한 잔 복사본'
  await page.getByLabel('Recipe name').fill(editedName)
  await prepNote.clear()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const editedMenu = page.getByRole('button', { name: `${editedName} menu` })
  await editedMenu.click()
  const editedDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const edited = await editedDownload
  const expected = { ...recipe, name: editedName, profile: recipe.profile.map((entry) => entry.text === '기존 자동 시각' ? { ...entry, atSec: 48 } : entry) }
  delete expected.prepNote
  assert.deepEqual(JSON.parse(await readFile(await edited.path(), 'utf8')), expected)
  await page.goto(base + '#recipe=v4.damaged+')
  await page.getByRole('alert').getByText('The recipe link is invalid.').waitFor()
  await ctx.setOffline(true)
  await page.goto(link)
  await page.reload()
  await page.getByRole('heading', { name: recipe.name }).waitFor()
  await page.getByRole('button', { name: 'Cancel import', exact: true }).click()
  await page.getByRole('button', { name: 'Daily brew menu' }).waitFor()
  assert.equal(await originalMenus.count(), 1)
  assert.equal(await editedMenu.count(), 1)
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]')
    return { url: link.href, data: await fetch(link.href).then((response) => response.json()) }
  })
  assert.equal(new URL(manifest.data.start_url, manifest.url).href, base)
  assert.equal(manifest.data.name, 'rill')
  assert.equal(manifest.data.lang, 'en')
  assert.equal(manifest.data.description, await page.locator('meta[name="description"]').getAttribute('content'))
  assert.equal(manifest.data.display, 'standalone')
  const theme = await page.evaluate(() => ({
    canvas: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim(),
    meta: document.querySelector('meta[name="theme-color"]').content,
  }))
  assert.match(theme.canvas, /^#[\da-f]{6}$/i)
  assert.equal(theme.meta, theme.canvas)
  assert.equal(manifest.data.theme_color, theme.canvas)
  assert.equal(manifest.data.background_color, theme.canvas)
  assert.deepEqual(manifest.data.icons.map(({ purpose, sizes }) => [purpose, sizes]), [
    ['any', '192x192'], ['any', '512x512'], ['maskable', '512x512'],
  ])
  const iconWidths = await page.evaluate(async ({ url, data }) => {
    const urls = [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((link) => link.href)
    urls.push(...data.icons.map((icon) => new URL(icon.src, url).href))
    return Promise.all(urls.map(async (src) => {
      const response = await fetch(src)
      if (!response.ok) throw new Error('Missing icon ' + src)
      const bitmap = await createImageBitmap(await response.blob())
      return bitmap.width
    }))
  }, manifest)
  assert.deepEqual(iconWidths, [32, 180, 192, 512, 512])
})

test('an installed update waits during brewing and applies after manual completion', async (t) => {
  const ctx = await context(t)
  t.after(() => { update = false })
  const page = await ctx.newPage()
  await openBrew(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await connectMockForManualStart(page)
  await page.getByRole('button', { name: 'Start brew' }).click()
  update = true
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
  assert.equal(await page.getByText('rill update available').count(), 0)
  await page.getByRole('button', { name: 'Finish brew' }).click()
  await page.getByText('rill update available').waitFor()
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: 'Apply update', exact: true })
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'New brew', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  const reloaded = page.waitForEvent('load')
  await confirmation.getByRole('button', { name: 'Apply', exact: true }).click()
  await reloaded
  await page.getByRole('button', { name: 'Connect scale', exact: true }).waitFor()
})

test('captures and archives the mobile screens', async (t) => {
  const ctx = await context(t, { deviceScaleFactor: 3, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await ctx.newPage()
  const sample = JSON.parse(await readFile(new URL('../../recipe.example.json', import.meta.url), 'utf8'))
  const importUrl = base + recipeFragment({ ...sample, name: 'Jeju pour-over' })
  await page.goto(base + 'dot-spike.html')
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.equal(await page.title(), 'rill · TIMEMORE diagnostics')
  await page.getByRole('button', { name: 'Read battery' }).waitFor()
  await openBrew(page)
  await captureReviewScreenshots(page, { library, importUrl })
  t.diagnostic('test-results/rill-screenshots.zip')
})
