import { expect, test, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

test('local footer quotes stay readable in narrow layouts and retain their selection across navigation', async ({ page, isMobile }, info) => {
  const entries = [
    { text: '愿每一个被认真讲述的故事，都能遇见愿意倾听的人。'.repeat(4), source: '站内句库测试' },
    { text: '一段文字，一份热爱，一次新的相遇。'.repeat(5), source: '' }
  ]
  let enabled = true
  await page.route('**/api/v1/system/settings', route => fulfill(route, { quotes: { enabled, entries }, site: { copyright: '© 马国记忆' } }))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/content/documents/categories', route => fulfill(route, []))
  await page.route(/\/api\/v1\/content\/documents(?:\?.*)?$/, route => fulfill(route, { content: [], totalElements: 0, totalPages: 0, number: 0, size: 30 }))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const footer = page.getByTestId('app-footer')
  await expect(footer.getByTestId('footer-quote')).toBeVisible()
  await expect.poll(async () => {
    const text = await footer.getByTestId('footer-quote-text').innerText()
    return entries.some(entry => entry.text === text)
  }, {
    message: 'The browser fixture must replace the server-rendered site library'
  }).toBe(true)
  const first = await footer.getByTestId('footer-quote-text').innerText()
  await expect(footer.getByTestId('footer-quote-next')).toHaveCount(0)
  await footer.getByTestId('footer-quote').click()
  await expect(footer.getByTestId('footer-quote-text')).not.toHaveText(first)
  const selected = await footer.getByTestId('footer-quote-text').innerText()
  await footer.getByTestId('footer-quote').focus()
  await page.keyboard.press('Enter')
  await expect(footer.getByTestId('footer-quote-text')).toHaveText(first)
  await page.keyboard.press('Space')
  await expect(footer.getByTestId('footer-quote-text')).toHaveText(selected)
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) {
    await desktop.getByTestId('sidebar-docs').click()
  } else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').getByTestId('sidebar-docs').click()
  }
  await expect(page).toHaveURL(/\/docs$/)
  await expect(footer.getByTestId('footer-quote-text')).toHaveText(selected)
  const sizes = isMobile ? [412, 320] : [1440, 1024]
  for (const width of sizes) {
    await page.setViewportSize({ width, height: 900 })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /dark/ : /light/)
      expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      if (width >= 1024) {
        const footerBox = (await footer.boundingBox())!
        const copyrightBox = (await footer.getByTestId('footer-copyright').boundingBox())!
        const quoteBox = (await footer.getByTestId('footer-quote').boundingBox())!
        expect(copyrightBox.x).toBeLessThan(quoteBox.x)
        expect(Math.abs((footerBox.x + footerBox.width) - (quoteBox.x + quoteBox.width))).toBeLessThanOrEqual(32)
      }
      await footer.screenshot({ path: info.outputPath(`footer-quotes-${width}-${colorScheme}.png`), scale: 'css' })
    }
  }
  enabled = false
  await page.evaluate(() => {
    const channel = new BroadcastChannel('euframe-site-settings')
    channel.postMessage({ type: 'site-settings-changed', id: 'footer-quotes-disabled', changedAt: Date.now() })
    channel.close()
  })
  await expect(footer.getByTestId('footer-quote')).toHaveCount(0)
  await expect(footer.getByTestId('footer-copyright')).toBeVisible()
})
