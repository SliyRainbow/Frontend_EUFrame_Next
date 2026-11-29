import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable backend and actual broker')

async function play(page: Page, time = 2) {
  const video = page.locator('video').first()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2)
  await video.evaluate(async (element: HTMLVideoElement, start) => {
    element.muted = true
    element.currentTime = start
    await element.play()
  }, time)
}

test('danmaku is delivered to another viewer and survives reload as literal text', async ({ page, browser, baseURL }, info) => {
  test.setTimeout(90_000)
  const mobile = info.project.name.endsWith('mobile')
  const articleId = mobile ? '976059' : '976058'
  const text = `弹幕验收 ${mobile ? 'mobile' : 'desktop'} & <b>原文</b> &lt;`
  const context = await browser.newContext({ baseURL, locale: 'zh-CN', viewport: page.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    const observer = await context.newPage()
    observer.on('pageerror', error => errors.push(error.message))
    await loginLiveFixture(page)
    await page.goto(`/video/${articleId}`)
    const history = observer.waitForResponse(response => /\/api\/v1\/content\/videos\/episodes\/\d+\/danmaku$/.test(new URL(response.url()).pathname))
    await observer.goto(`/video/${articleId}`)
    const historyPath = new URL((await history).url()).pathname
    await expect(observer.getByTestId('watching-count')).toHaveText(/^\s*2\s/, { timeout: 25_000 })
    await expect(observer.getByTestId('danmaku-input-guest')).toBeVisible()
    await play(observer, 10)
    await play(page, 5)
    await page.getByTestId('danmaku-style-toggle').click()
    await page.getByTestId('danmaku-mode-1').click()
    await page.getByTestId('danmaku-color-#13abec').click()
    await page.getByTestId('danmaku-input').fill(text)
    await page.getByTestId('danmaku-send-button').click()
    await expect.poll(async () => {
      const payload = await (await observer.request.get(historyPath)).json()
      return payload.data.items.filter((item: { text: string }) => item.text.includes('弹幕验收')).length
    }).toBe(1)
    const remote = observer.locator('.art-danmuku [data-mode="1"]').filter({ hasText: '弹幕验收' })
    await expect(remote.first()).toHaveText(text, { timeout: 10_000 })
    await expect(remote.first()).toHaveCSS('color', 'rgb(19, 171, 236)')
    await expect(remote.locator('b')).toHaveCount(0)
    await expect(page.locator('.art-danmuku [data-mode="1"]').filter({ hasText: '弹幕验收' })).toHaveCount(1)

    await observer.reload()
    await play(observer, 0)
    await expect(observer.locator('.art-danmuku [data-mode="1"]').filter({ hasText: '弹幕验收' }).first())
      .toHaveText(text, { timeout: 15_000 })
    const currentUrl = observer.url()
    await observer.getByTestId('danmaku-send-button').click()
    await expect(observer.getByTestId('auth-dialog')).toBeVisible()
    await expect(observer).toHaveURL(currentUrl)
    expect(errors).toEqual([])
  } finally { await context.close() }
})
