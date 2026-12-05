import assert from 'node:assert/strict'
import { writeScreenshotZip } from './screenshotZip.mjs'

export async function captureReviewScreenshots(page, { library, importUrl }) {
  const shots = new Map()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const shot = async (name) => {
    const png = await page.screenshot({ scale: 'device', animations: 'disabled', caret: 'hide' })
    assert.equal(png.readUInt32BE(16), 1170, name)
    assert.equal(png.readUInt32BE(20), 2532, name)
    shots.set(name + '.png', png)
  }
  const captureScroll = async (name) => {
    const { height, bottom, current } = await page.evaluate(() => ({
      height: innerHeight,
      bottom: document.scrollingElement.scrollHeight - innerHeight,
      current: scrollY,
    }))
    if (bottom <= 0) return shot(name)
    const scrollTo = (top) => page.evaluate((value) => window.scrollTo(0, value), top)
    const stride = height - 96
    try {
      for (let index = 0; ; index++) {
        const top = Math.min(index * stride, bottom)
        await scrollTo(top)
        await shot(`${name}-${String(index + 1).padStart(2, '0')}`)
        if (top === bottom) break
      }
    } finally {
      await scrollTo(current)
    }
  }
  await button('레시피 선택 · Daily brew').waitFor()
  await shot('01-brew-disconnected')
  await button('저울 연결').tap()
  const chooser = page.getByRole('dialog', { name: '저울 연결', exact: true })
  await chooser.waitFor()
  await shot('02-scale-connection')
  await chooser.getByRole('button', { name: '닫기', exact: true }).tap()

  await button('설정').tap()
  const settings = page.getByRole('dialog', { name: '설정', exact: true })
  await settings.waitFor()
  await shot('03-settings')
  await settings.getByRole('checkbox', { name: '붓기 감지로 시작', exact: true }).uncheck()
  await settings.getByRole('button', { name: '닫기', exact: true }).tap()
  await page.clock.install({ time: new Date('2025-01-01T09:00:00+09:00') })
  await button('저울 연결').tap()
  await chooser.getByRole('button', { name: 'Mock 저울 연결', exact: true }).tap()
  await button('추출 시작').waitFor()
  await shot('04-brew-ready')
  await button('추출 시작').tap()
  await page.clock.runFor(53_000)
  await page.waitForFunction(() => document.querySelector('[data-actual]')?.getAttribute('d')?.includes('L'))
  await shot('05-brew-live')
  await button('전체 보기').tap()
  await button('확대 보기').waitFor()
  await page.clock.runFor(200)
  await shot('06-brew-overview')
  await page.clock.runFor(107_000)
  await button('추출 완료').tap()
  await page.getByRole('status').getByText('추출 완료', { exact: true }).waitFor()
  await shot('07-brew-finished')

  await page.reload()
  await library(page)
  await button('두 잔 · 3푸어 메뉴').waitFor()
  await shot('08-recipe-library')
  await button('Daily brew 메뉴').tap()
  await page.getByRole('dialog', { name: 'Daily brew', exact: true }).waitFor()
  await shot('09-recipe-menu')
  await button('삭제').tap()
  const deletion = page.getByRole('dialog', { name: '레시피 삭제', exact: true })
  await deletion.waitFor()
  await shot('10-recipe-delete-confirmation')
  await deletion.getByRole('button', { name: '취소', exact: true }).tap()
  await button('편집').tap()
  const profile = page.getByRole('region', { name: '추출 프로파일' })
  await profile.getByLabel('P2 대기 (초)').waitFor()
  await captureScroll('11-recipe-editor-time')
  await profile.getByRole('button', { name: '유량으로 편집', exact: true }).tap()
  const rate = profile.getByLabel('P1 유량 (g/s)')
  await rate.fill('4')
  await profile.locator('.preview-step-range').waitFor()
  await captureScroll('12-recipe-editor-flow')
  await rate.fill('0')
  await button('저장').tap()
  await profile.locator('.field-error').waitFor()
  await captureScroll('13-recipe-editor-validation')
  await rate.fill('5')
  await profile.getByRole('button', { name: '유량으로 편집', exact: true }).tap()
  await button('P2 단계 삭제').tap()
  const stageDeletion = page.getByRole('dialog', { name: '단계 삭제', exact: true })
  await stageDeletion.waitFor()
  await shot('14-stage-delete-confirmation')
  await stageDeletion.getByRole('button', { name: '취소', exact: true }).tap()
  await button('레시피 목록으로 돌아가기').tap()
  await button('새 레시피').tap()
  await page.getByRole('heading', { name: '새 레시피', exact: true }).waitFor()
  await captureScroll('15-recipe-new')
  await button('레시피 목록으로 돌아가기').tap()
  await page.goto(importUrl)
  await page.getByRole('heading', { name: '레시피 가져오기', exact: true }).waitFor()
  await captureScroll('16-recipe-import-preview')
  await writeScreenshotZip(shots)
}
