import { expect, test } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const scenarios = [
  { section: 'games', type: 'GAME', hero: 'game-feature-showcase', selectors: '[data-game-choice]', interval: 8000, outline: false },
  { section: 'video', type: 'VIDEO', hero: 'video-hero-carousel', selectors: '.video-feature-carousel__thumbnail[aria-pressed]', interval: 5000, outline: true },
  { section: 'music', type: 'MUSIC', hero: 'music-feature-carousel', selectors: '.ui-carousel-pagination__button', interval: 8000, outline: false },
  { section: 'gallery', type: 'GALLERY', hero: 'gallery-feature-showcase', selectors: '.ui-carousel-pagination__button', interval: 8000, outline: false },
  { section: 'literature', type: 'LITERATURE', hero: 'literature-feature-carousel', selectors: '[data-testid="literature-carousel-choice"]', interval: 8000, outline: false }
] as const

const heroActions = {
  games: { action: '[data-testid="game-showcase-link"]', cover: '[data-testid="game-showcase-title-link"]' },
  video: { action: '[data-testid="video-hero-link"]', cover: '[data-testid="video-hero-cover-link"]' },
  music: { action: '[data-testid="music-carousel-listen"]', cover: '[data-testid="music-carousel-cover-link"]' },
  gallery: { action: '[data-active="true"] [data-testid="gallery-feature-browse"]', cover: '[data-active="true"] [data-testid="gallery-feature-link"]' },
  literature: { action: '[data-testid="literature-carousel-read"]', cover: '[data-testid="literature-carousel-frame"]' }
} as const

for (const scenario of scenarios) {
  test(`${scenario.section} progress follows rotation and preserves elapsed time during interaction`, async ({ page }, info) => {
    await page.clock.install()
    await page.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'light' })
    const mobile = info.project.name.includes('mobile')
    await page.setViewportSize({ width: mobile ? 412 : 1440, height: 1000 })
    const items = Array.from({ length: 6 }, (_, index) => ({
      id: String(987400 + index), authorId: '42', type: scenario.type,
      title: `向着光与远方：一次奇妙的冒险 ${index + 1}`,
      summary: '与朋友一起寻找藏在群山中的故事，踏上关于勇气与友情的旅途。',
      editorRecommendation: '编辑推荐：与朋友一起寻找群山中的故事，在细腻的创作中重新发现勇气与友情。',
      cover: { id: String(index + 1), url: `/progress-art-${index}.svg`, width: 800, height: scenario.type === 'MUSIC' ? 800 : 450 },
      author: { id: '42', displayName: '作品发布者', avatarUrl: '/progress-author.svg' },
      stats: { views: 302, likes: 12, comments: 0, favorites: 0 },
      publishedAt: '2026-11-10T00:00:00Z', tags: ['冒险', '友情'], preview: { kind: scenario.type, engine: 'Unity', wordCount: 7166, readingMinutes: 15 }
    }))
    await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({ code: 200, data: { items, nextCursor: null, hasMore: false, size: 6 } })
    }))
    await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"dimensions":[]}}' }))
    await page.route('**/progress-*.svg', route => {
      const index = Number(route.request().url().match(/art-(\d)/)?.[1] ?? 0)
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${scenario.type === 'MUSIC' ? 800 : 450}"><rect width="100%" height="100%" fill="${['#486c81', '#81648c', '#42675f', '#a55c6b', '#87722f', '#6f6f88'][index]}"/><circle cx="600" cy="150" r="100" fill="#ecdcf1"/><path d="M0 800V450L260 150L800 800Z" fill="#9f8cb3"/><text x="600" y="180" text-anchor="middle" font-family="sans-serif" font-size="80" fill="#403245">${index + 1}</text></svg>` })
    })
    await gotoWithLoginDialog(page)
    await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
    const desktop = page.getByTestId('desktop-sidebar-region')
    if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${scenario.section}"]`).click()
    else {
      await page.getByTestId('topbar-mobile-menu').click()
      await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${scenario.section}"]`).click()
    }
    const hero = page.getByTestId(scenario.hero)
    await expect(hero).toBeVisible()
    await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
    const action = hero.locator(heroActions[scenario.section].action)
    if (mobile) await expect(action).toBeHidden()
    else await expect(action).toBeVisible()
    await page.mouse.move(0, 0)
    await page.clock.fastForward(scenario.interval / 2)
    const selectors = hero.locator(scenario.selectors)
    await expect(selectors.first()).toHaveAttribute('aria-pressed', 'true')
    const next = hero.locator('.ui-carousel-pagination > button').last()
    await next.focus()
    await next.press('Shift')
    const progress = hero.locator(scenario.section === 'literature' ? '.literature-feature__choice-progress' : '.carousel-progress')
    await expect(progress).toHaveAttribute('data-running', 'false')
    const snapshot = await progress.evaluate((element, outline) => {
      const style = getComputedStyle(element)
      const elapsed = -Number.parseFloat(style.getPropertyValue('--carousel-progress-delay'))
      const visual = element.querySelector(outline ? '.carousel-progress__stroke' : '.carousel-progress__fill')!
      const computed = getComputedStyle(visual)
      return {
        elapsed,
        running: computed.animationPlayState,
        fraction: outline ? 1 - Number.parseFloat(computed.strokeDashoffset) : new DOMMatrixReadOnly(computed.transform).a
      }
    }, scenario.outline)
    expect(snapshot.elapsed).toBeGreaterThanOrEqual(scenario.interval / 2)
    expect(snapshot.elapsed).toBeLessThan(scenario.interval)
    expect(snapshot.running).toBe('paused')
    if (await progress.isVisible()) expect(snapshot.fraction).toBeCloseTo(snapshot.elapsed / scenario.interval, 2)
    if (!mobile) {
      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme })
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
        if (scenario.section === 'games' || scenario.section === 'literature') {
          await expect(progress).toHaveCSS('color', theme === 'light' ? 'rgb(230, 224, 233)' : 'rgb(54, 52, 59)')
          await expect(selectors.first()).toHaveCSS('background-color', theme === 'light' ? 'rgb(243, 237, 247)' : 'rgb(33, 31, 38)')
        }
        if (scenario.section === 'video') {
          await expect(hero.locator('.video-feature-carousel__title-link')).toHaveCSS('color', theme === 'light' ? 'rgb(29, 27, 32)' : 'rgb(255, 255, 255)')
          await expect(progress).toHaveCSS('color', theme === 'light' ? 'rgb(79, 55, 139)' : 'rgb(208, 188, 255)')
        }
        await hero.screenshot({ path: info.outputPath(`${scenario.section}-progress-${theme}.png`), scale: 'css' })
      }
    }
    await page.clock.fastForward(scenario.interval * 2)
    await expect(selectors.first()).toHaveAttribute('aria-pressed', 'true')
    await next.evaluate(element => element.blur())
    await page.mouse.move(0, 0)
    await expect(progress).toHaveAttribute('data-running', 'true')
    await page.clock.fastForward(scenario.interval)
    await expect(selectors.nth(1)).toHaveAttribute('aria-pressed', 'true')
    if (scenario.section === 'gallery') await expect(hero.getByTestId('gallery-feature-card').nth(1)).toBeInViewport({ ratio: 0.98 })
    if (!mobile) {
      const last = await selectors.count() - 1
      await selectors.nth(last).click()
      await page.mouse.move(0, 0)
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.clock.fastForward(scenario.interval)
      await expect(selectors.first()).toHaveAttribute('aria-pressed', 'true')
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(progress).toHaveAttribute('data-running', 'false')
    const selected = await selectors.evaluateAll(elements => elements.findIndex(element => element.getAttribute('aria-pressed') === 'true'))
    await page.clock.fastForward(scenario.interval * 2)
    await expect(selectors.nth(selected)).toHaveAttribute('aria-pressed', 'true')
    await next.focus()
    await next.press('Enter')
    await expect(selectors.nth((selected + 1) % await selectors.count())).toHaveAttribute('aria-pressed', 'true')
    const cover = hero.locator(heroActions[scenario.section].cover)
    const href = await cover.getAttribute('href')
    if (mobile) await cover.tap()
    else await action.click()
    await expect(page).toHaveURL(url => url.pathname === href)
  })
}
