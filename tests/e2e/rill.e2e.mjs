import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { chromium, devices } from 'playwright'
import { build } from 'vite'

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
  const ctx = await browser.newContext({ ...mobile, ...options })
  t.after(() => ctx.close())
  return ctx
}

async function openBrew(page) {
  await page.goto(base)
  await page.getByRole('button', { name: '레시피 선택 · Daily brew' }).waitFor()
}

async function connectMock(page) {
  await page.getByRole('button', { name: '저울 연결 설정', exact: true }).click()
  await page.getByRole('button', { name: 'Mock 저울 연결' }).click()
  await page.getByRole('button', { name: '저울 연결 설정 · Mock 저울' }).waitFor()
}

async function library(page) {
  await page.getByRole('button', { name: /레시피 선택/ }).click()
  await page.getByRole('heading', { name: '레시피', exact: true }).waitFor()
}

async function waitText(locator, expected) {
  await locator.filter({ hasText: expected }).waitFor()
}

function recipeFragment(recipe) {
  return '#recipe=v1.' + Buffer.from(JSON.stringify(recipe)).toString('base64url')
}

test('mobile Mock brew, guide toggle, 53-second live window and manual completion', async (t) => {
  const ctx = await context(t, { reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await openBrew(page)
  const chart = page.getByRole('img', { name: /누적 물량/ })
  const controls = page.locator('.brew-actions')
  assert.equal((await controls.textContent()).trim(), '')
  assert.equal(await controls.getByRole('button', { name: '저울 연결', exact: true }).locator('.icon-bluetooth').count(), 1)
  assert.equal(await page.getByTestId('weight').textContent(), '—')
  await page.waitForFunction(() => document.querySelector('[data-actual]').getAttribute('d') === '')
  await page.clock.install()
  assert.equal(await page.getByRole('button', { name: '추출 시작', exact: true }).count(), 0)
  await page.getByRole('button', { name: '저울 연결', exact: true }).click()
  await page.getByRole('button', { name: 'Mock 저울 연결' }).click()
  await page.getByRole('button', { name: '저울 영점 조정' }).click()
  await page.getByRole('button', { name: '추출 시작' }).click()
  assert.equal(await page.getByRole('button', { name: '저울 영점 조정' }).count(), 0)
  await page.clock.fastForward(52000)
  await page.clock.runFor(400)
  await waitText(chart.locator('[data-clock]'), '00:52')
  assert.equal(await chart.locator('[data-needle]').getAttribute('x1'), '165.5')
  assert.ok(Number(await page.getByTestId('weight').textContent()) > 90)
  assert.match(await chart.locator('[data-actual]').getAttribute('d'), /L/)
  const endpoint = chart.locator('[data-endpoint]')
  const point = endpoint.locator('[data-point]')
  const pulse = endpoint.locator('[data-pulse]')
  assert.equal(await endpoint.evaluate((group) => group.parentElement.lastElementChild === group), true)
  assert.equal(await endpoint.getAttribute('data-state'), 'live')
  assert.equal(await endpoint.evaluate((group) => group.transform.baseVal.getItem(0).matrix.e), 165.5)
  assert.equal(await point.evaluate((circle) => getComputedStyle(circle).stroke), 'none')
  assert.equal(await point.evaluate((circle) => getComputedStyle(circle).animationName), 'none')
  assert.equal(await pulse.evaluate((circle) => getComputedStyle(circle).opacity), '0')
  assert.equal(await page.locator('.flow-gauge ellipse').getAttribute('visibility'), 'visible')
  if (process.env.RILL_SCREENSHOTS) await page.screenshot({ path: '/tmp/rill-live.png', scale: 'css' })
  await page.getByRole('button', { name: '전체 보기' }).click()
  await page.getByRole('button', { name: '확대 보기' }).waitFor()
  await page.waitForFunction(() => document.querySelector('[data-needle]').getAttribute('x1') !== '165.5')
  assert.equal(await endpoint.evaluate((group) => Math.abs(group.transform.baseVal.getItem(0).matrix.e -
    Number(group.ownerSVGElement.querySelector('[data-needle]').getAttribute('x1'))) < .001), true)
  if (process.env.RILL_SCREENSHOTS) await page.screenshot({ path: '/tmp/rill-overview.png', scale: 'css' })
  await page.getByRole('button', { name: '확대 보기' }).click()
  await page.getByRole('button', { name: /저울 연결 설정/ }).click()
  await page.getByRole('checkbox', { name: '레시피 가이드' }).uncheck()
  await page.getByRole('button', { name: '닫기' }).click()
  await page.waitForFunction(() => document.querySelector('[data-guide]').getAttribute('d') === '')
  await page.clock.fastForward(114000)
  await waitText(chart.locator('[data-clock]'), /^02:4[67]$/)
  await waitText(page.getByTestId('weight'), '239.7')
  await page.getByRole('button', { name: '추출 완료' }).click()
  await page.getByRole('button', { name: '확대 보기' }).waitFor()
  await page.clock.runFor(100)
  const finishClock = await chart.locator('[data-clock]').textContent()
  await page.clock.fastForward(2000)
  assert.equal(await chart.locator('[data-clock]').textContent(), finishClock)
  assert.equal(await page.getByTestId('weight').textContent(), '239.7')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '새 추출', exact: true }).click()
  await page.getByRole('button', { name: '추출 시작' }).waitFor()
  assert.equal(await page.getByRole('button', { name: '추출 완료' }).count(), 0)
  await page.getByRole('button', { name: '저울 영점 조정' }).waitFor()
  await library(page)
  await page.getByRole('button', { name: '자유 추출' }).click()
  await page.getByRole('button', { name: '레시피 선택 · 자유 추출' }).waitFor()
  assert.deepEqual(errors, [])
})

test('library and editor validate, derive, reorder and persist at 320px and in landscape', async (t) => {
  const ctx = await context(t, { viewport: { width: 320, height: 700 } })
  const page = await ctx.newPage()
  await openBrew(page)
  await library(page)
  await page.getByRole('button', { name: 'Daily brew 메뉴' }).click()
  await page.getByRole('button', { name: '편집', exact: true }).click()
  await page.getByLabel('레시피 이름').fill('아침 레시피')
  await page.getByLabel('원두 · g').fill('')
  await page.getByRole('button', { name: '저장' }).click()
  await page.getByRole('alert').getByText('표시된 입력값을 확인하세요.').waitFor()
  await page.getByLabel('원두 · g').fill('20')
  await waitText(page.getByLabel('브루잉 비율'), '1:12')
  await page.getByRole('button', { name: 'P1 단계 옵션' }).click()
  await page.getByLabel('참고 유량 · g/s').fill('4')
  await page.getByRole('button', { name: '유량 적용' }).click()
  assert.equal(await page.getByLabel('P1 붓기 (초)').inputValue(), '25')
  assert.equal(await page.getByLabel('P1 물 (g)').inputValue(), '100')
  await page.getByRole('button', { name: 'P1 단계 옵션' }).click()
  await page.getByRole('button', { name: '아래로 이동' }).click()
  assert.deepEqual(await page.locator('.stage-name').allTextContents(), ['블룸', 'P2', 'P1', '배수'])
  assert.equal(await page.getByLabel('P1 붓기 (초)').inputValue(), '25')
  await page.getByRole('button', { name: '블룸 단계 옵션' }).click()
  await page.getByLabel('단계 이름').fill('뜸 들이기')
  await page.getByRole('button', { name: '닫기' }).click()
  await page.getByRole('button', { name: '배수 단계 옵션' }).click()
  await page.getByLabel('단계 이름').fill('물 빠짐')
  assert.equal(await page.getByLabel('참고 유량 · g/s').count(), 0)
  await page.getByRole('button', { name: '닫기' }).click()
  assert.equal(await page.getByLabel('물 빠짐 물 (g)').inputValue(), '0')
  assert.equal(await page.getByLabel('물 빠짐 붓기 (초)').inputValue(), '0')
  await page.getByLabel('물 빠짐 대기 (초)').fill('45')
  await page.getByRole('button', { name: '뜸 들이기 단계 옵션' }).click()
  await page.getByRole('button', { name: '아래에 리마인더 추가' }).click()
  const reminderText = '드리퍼를 가볍게 돌려서 커피층을 고르게 정리하세요.'
  await page.getByLabel('리마인더 내용').fill(reminderText)
  await page.getByLabel('리마인더 시각 (추출 시작 기준 초)').fill('25')
  assert.deepEqual(await page.locator('.stage-name').allTextContents(), ['뜸 들이기', '리마인더', 'P2', 'P1', '물 빠짐'])
  await page.getByLabel('메모').fill('분쇄도를 다시 확인')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  if (process.env.RILL_SCREENSHOTS) await page.screenshot({ path: '/tmp/rill-editor.png', fullPage: true })
  await page.getByRole('button', { name: '저장' }).click()
  await page.getByRole('button', { name: '아침 레시피 메뉴' }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: '아침 레시피 메뉴' }).click()
  await page.getByRole('button', { name: '편집', exact: true }).click()
  await page.getByRole('button', { name: '뜸 들이기 단계 옵션' }).waitFor()
  assert.equal(await page.getByLabel('물 빠짐 대기 (초)').inputValue(), '45')
  assert.equal(await page.getByLabel('리마인더 시각 (추출 시작 기준 초)').inputValue(), '25')
  await page.getByRole('button', { name: '레시피 목록으로 돌아가기' }).click()
  await page.getByRole('button', { name: /아침 레시피.*20 g/ }).click()
  await page.getByRole('button', { name: '레시피 선택 · 아침 레시피' }).waitFor()
  await page.clock.install()
  await connectMock(page)
  await page.getByRole('button', { name: '추출 시작' }).click()
  const reminder = page.locator('.brew-meta .brew-reminder')
  await page.clock.fastForward(21000)
  assert.equal(await reminder.textContent(), '')
  await page.clock.fastForward(4500)
  await waitText(reminder, reminderText)
  assert.equal(await page.locator('.reminder-popup').count(), 0)
  await page.waitForFunction(() => document.querySelectorAll('[data-reminders] line').length === 1)
  await page.clock.fastForward(10000)
  await page.waitForFunction(() => document.querySelector('.brew-reminder').textContent === '')
  await page.getByRole('button', { name: '추출 완료' }).click()
  await page.setViewportSize({ width: 700, height: 320 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 700)
})

test('shared Korean recipe preview, copy, JSON export/import and offline launch under the Pages base', async (t) => {
  const ctx = await context(t, { viewport: { width: 430, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  await openBrew(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  const recipe = { version: 1, name: '제주 한 잔', doseG: 15, temperatureC: 93, notes: '테스트 🫖',
    stages: [{ type: 'pour', waterG: 240, pourSec: 48, waitSec: 0 }] }
  const exportedRecipe = { ...recipe, version: 3, stages: recipe.stages.map((item) => ({ ...item, type: 'step', name: 'P1' })) }
  const link = base + recipeFragment(recipe)
  await page.goto(link)
  await page.getByRole('heading', { name: recipe.name }).waitFor()
  await page.getByRole('button', { name: '취소', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: `${recipe.name} 메뉴` }).count(), 0)
  await page.goto(link)
  await page.getByRole('button', { name: '복사본 저장' }).click()
  await page.getByRole('button', { name: `${recipe.name} 메뉴` }).click()
  await page.getByRole('button', { name: '공유', exact: true }).click()
  await page.getByRole('status').getByText('공유 링크를 복사했습니다.').waitFor()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.deepEqual(JSON.parse(Buffer.from(new URL(copied).hash.slice('#recipe=v3.'.length), 'base64url')), exportedRecipe)
  assert.equal(new URL(copied).pathname, route)
  await page.getByRole('button', { name: `${recipe.name} 메뉴` }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'JSON 내보내기' }).click()
  const exported = await download
  assert.deepEqual(JSON.parse(await readFile(await exported.path(), 'utf8')), exportedRecipe)
  await page.locator('input[type=file]').setInputFiles(await exported.path())
  await page.getByRole('button', { name: '복사본 저장' }).click()
  await page.getByRole('button', { name: `${recipe.name} 메뉴` }).last().waitFor()
  assert.equal(await page.getByRole('button', { name: `${recipe.name} 메뉴` }).count(), 2)
  await page.goto(base + '#recipe=v1.damaged+')
  await page.getByRole('alert').getByText('레시피 링크가 손상되었습니다.').waitFor()
  await ctx.setOffline(true)
  await page.goto(link)
  await page.reload()
  await page.getByRole('heading', { name: recipe.name }).waitFor()
  await page.getByRole('button', { name: '취소', exact: true }).click()
  await page.getByRole('button', { name: 'Daily brew 메뉴' }).waitFor()
  assert.equal(await page.getByRole('button', { name: `${recipe.name} 메뉴` }).count(), 2)
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]')
    return { url: link.href, data: await fetch(link.href).then((response) => response.json()) }
  })
  assert.equal(new URL(manifest.data.start_url, manifest.url).href, base)
  assert.equal(manifest.data.name, 'rill')
  assert.equal(manifest.data.display, 'standalone')
  assert.equal(manifest.data.theme_color, '#15191C')
  assert.equal(manifest.data.background_color, '#15191C')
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
  await connectMock(page)
  await page.getByRole('button', { name: '추출 시작' }).click()
  update = true
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
  assert.equal(await page.getByText('rill 업데이트 가능').count(), 0)
  await page.getByRole('button', { name: '추출 완료' }).click()
  await page.getByText('rill 업데이트 가능').waitFor()
  page.once('dialog', (dialog) => dialog.accept())
  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: '적용' }).click()
  await reloaded
  await page.getByRole('button', { name: '저울 연결', exact: true }).waitFor()
})
