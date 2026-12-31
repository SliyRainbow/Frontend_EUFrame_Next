import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })
const sections = [
  { type: 'VIDEO', path: 'video', card: 'video-card' },
  { type: 'MUSIC', path: 'music', card: 'music-mini-card' },
  { type: 'GAME', path: 'games', card: 'game-card' },
  { type: 'LITERATURE', path: 'literature', card: 'literature-book-card' },
  { type: 'GALLERY', path: 'gallery', card: 'gallery-card' }
] as const
const fulfill = (route: Route, data: unknown) => route.fulfill({
  contentType: 'application/json', body: JSON.stringify({ data })
})

async function enterSection(page: Page, path: string) {
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${path}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${path}"]`).click()
  }
}

for (const section of sections) {
  test(`${section.type} uses the shared failure state and recovers through a keyboard retry`, async ({ page }, info) => {
    test.setTimeout(60_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const externalIcons: string[] = []
    page.on('request', (request) => { if (/iconify\.(design|net)/.test(request.url())) externalIcons.push(request.url()) })
    await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
    await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
    await page.route('**/api/v1/forum/boards**', route => fulfill(route, []))
    await page.route('**/api/v1/content/feed**', route => fulfill(route, { items: [], hasMore: false, nextCursor: null, size: 20 }))
    let requests = 0
    let failing = true
    await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, (route) => {
      requests++
      if (failing) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', 'Unavailable') })
      const type = section.type
      const preview = type === 'VIDEO'
        ? { kind: type, durationMs: 60000 }
        : type === 'MUSIC'
          ? { kind: type, artist: '', album: '', durationMs: 60000 }
          : type === 'LITERATURE'
            ? { kind: type, wordCount: 2000, readingMinutes: 7 }
            : type === 'GALLERY'
              ? { kind: type, layoutStyle: 'MASONRY', aspectRatio: '16:9' }
              : { kind: type, engine: '' }
      return fulfill(route, { items: [{
        id: '987654', authorId: '42', type, title: '恢复后的作品', summary: '作品介绍', cover: null,
        author: { id: '42', displayName: '作品作者', avatarUrl: null },
        stats: { views: 100, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z', tags: [], preview
      }], hasMore: false, nextCursor: null, size: 1, personalized: false, seed: 1, reasons: [] })
    })
    await enterSection(page, section.path)
    const failure = page.getByTestId('content-discovery-error')
    await expect(failure).toHaveAttribute('role', 'alert')
    await expect(failure.getByRole('heading')).toHaveText('暂时无法加载')
    await expect(page.getByTestId('content-discovery-skeleton')).toHaveCount(0)
    await expect(page.locator('.md3-toast')).toHaveCount(0)
    const widths = info.project.name.includes('mobile') ? [390] : [1440, 1024]
    for (const width of widths) {
      await page.setViewportSize({ width, height: 960 })
      for (const theme of ['light', 'dark', 'custom']) {
        await page.evaluate((theme) => {
          document.documentElement.classList.toggle('dark', theme === 'dark')
          if (theme === 'custom') document.documentElement.style.setProperty('--md-sys-color-primary', '#6c386f')
          else document.documentElement.style.removeProperty('--md-sys-color-primary')
        }, theme)
        await failure.scrollIntoViewIfNeeded()
        const retry = failure.getByRole('button', { name: '重试', exact: true })
        await expect(retry).toBeVisible()
        const button = await retry.boundingBox()
        const bounds = await failure.boundingBox()
        expect(button!.width).toBeGreaterThanOrEqual(48)
        expect(button!.x).toBeGreaterThanOrEqual(bounds!.x)
        expect(button!.x + button!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        await page.screenshot({ path: info.outputPath(`${section.path}-load-error-${width}-${theme}.png`), scale: 'css' })
      }
    }
    expect(requests).toBe(1)
    expect(externalIcons).toEqual([])
    failing = false
    await failure.getByRole('button', { name: '重试', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(failure).toHaveCount(0)
    await expect(page.getByTestId('content-discovery-grid').getByTestId(section.card)).toHaveCount(1)
    expect(requests).toBe(2)
  })
}
