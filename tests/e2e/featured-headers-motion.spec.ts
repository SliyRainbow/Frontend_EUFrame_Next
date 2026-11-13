import { expect, test, type Page } from '@playwright/test'

test.use({ locale: 'zh-CN' })

async function mockFeatured(page: Page, type: 'GAME' | 'GALLERY') {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"dimensions":[]}}' }))
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, async route => {
    await gate
    const size = Number(new URL(route.request().url()).searchParams.get('size') ?? 20)
    const items = Array.from({ length: size }, (_, index) => ({
      id: String(986000 + index), authorId: '42', type, title: `向着光与远方：一次奇妙的冒险 ${index + 1}`,
      summary: '与朋友一起寻找藏在群山中的故事，踏上关于勇气与友情的旅途。',
      cover: index === 5 ? null : { id: String(index + 1), url: `/featured-art-${index % 5}.svg`, width: 800, height: 450 },
      author: { id: '42', displayName: '创作者', avatarUrl: null }, publishedAt: '2026-11-10T00:00:00Z',
      stats: { views: 302, likes: 12, comments: 0, favorites: 0 }, tags: ['冒险', '友情', '同人', '创作', '社区'],
      preview: type === 'GAME' ? { kind: type, engine: 'Unity' } : { kind: type, layoutStyle: 'MASONRY', aspectRatio: '1:1' }
    }))
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { items, nextCursor: null, hasMore: false, size } }) })
  })
  await page.route('**/featured-art-*.svg', route => {
    const index = Number(route.request().url().match(/featured-art-(\d)/)![1])
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="${['#65577d', '#486c81', '#42675f', '#a55c6b', '#87722f'][index]}"/><circle cx="600" cy="120" r="70" fill="#eedbb0"/><path d="M0 420L300 100L630 450H0" fill="#9f8cb3"/><path d="M420 450L650 240L800 360V450" fill="#4e525f"/></svg>` })
  })
  return release
}

async function openSection(page: Page, section: 'games' | 'gallery') {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true', { timeout: 10000 })
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${section}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${section}"]`).click()
  }
}

test('game covers overlap smoothly and keep keyboard focus through reverse navigation', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GAME')
  release()
  await openSection(page, 'games')
  const hero = page.getByTestId('game-feature-showcase')
  await expect(hero).toBeVisible()
  const pagination = hero.getByTestId('game-showcase-pagination')
  const first = await pagination.isVisible() ? hero.getByTestId('game-showcase-pagination-dot').first() : hero.getByTestId('game-showcase-thumbnail').first()
  await first.click()
  const link = hero.getByTestId('game-showcase-cover-link')
  const originalLink = await link.elementHandle()
  await link.focus()
  await page.keyboard.press('ArrowRight')
  await expect(link).toHaveAttribute('href', '/games/986001')
  const frames = await hero.evaluate(async element => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const incoming = element.querySelector('.game-cover-enter-active')!
    const outgoing = element.querySelector('.game-cover-leave-active')!
    const transitions = element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition
      && (animation.effect as KeyframeEffect).target?.classList.contains('game-showcase__visual'))
    if (!incoming || !outgoing || !transitions.length) throw new Error('Missing overlapping game covers')
    transitions.forEach(animation => animation.pause())
    const samples = [0, 100, 600].map(time => {
      transitions.forEach(animation => { animation.currentTime = time })
      return { incoming: Number(getComputedStyle(incoming).opacity), outgoing: Number(getComputedStyle(outgoing).opacity) }
    })
    transitions.forEach(animation => animation.finish())
    return samples
  })
  expect(frames[0]).toEqual({ incoming: 0, outgoing: 1 })
  expect(frames[1]!.incoming).toBeGreaterThan(0)
  expect(frames[1]!.incoming).toBeLessThan(1)
  expect(frames[1]!.outgoing).toBeGreaterThan(0)
  expect(frames[1]!.outgoing).toBeLessThan(1)
  expect(frames[2]).toEqual({ incoming: 1, outgoing: 0 })
  expect(await link.evaluate((node, original) => node === original, originalLink)).toBe(true)
  await expect(link).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await expect(link).toHaveAttribute('href', '/games/986001')
  await expect(link).toBeFocused()
  await expect.poll(() => hero.getByTestId('game-showcase-visual').evaluateAll(visuals => visuals.filter(visual => getComputedStyle(visual).display !== 'none').length)).toBe(1)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    await hero.screenshot({ path: info.outputPath(`games-${theme}.png`), scale: 'css' })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sixth = await pagination.isVisible() ? hero.getByTestId('game-showcase-pagination-dot').nth(5) : hero.getByTestId('game-showcase-thumbnail').nth(5)
  await sixth.click()
  await expect(hero.locator('[data-testid="game-showcase-visual"][data-active="true"]').getByTestId('content-cover-placeholder')).toBeVisible()
  await first.click()
  await expect(link).toHaveAttribute('href', '/games/986000')
  await expect(hero.getByTestId('game-showcase-cover')).toHaveCSS('transform', 'none')
  expect(await hero.getByTestId('game-showcase-visual').evaluateAll(visuals => visuals.filter(visual => getComputedStyle(visual).display !== 'none').map(visual => getComputedStyle(visual).opacity))).toEqual(['1'])
})

test('gallery previews enter in sequence and scroll with accessible controls', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GALLERY')
  await openSection(page, 'gallery')
  const hero = page.getByTestId('gallery-ranking-section')
  const row = hero.getByTestId('gallery-ranking-scroll')
  await expect(hero).toHaveAttribute('aria-busy', 'true')
  const widths = info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]
  const loading = new Map<number, { width: number; height: number }>()
  try {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      const bounds = (await row.locator(':scope > div').first().boundingBox())!
      loading.set(width, bounds)
      await hero.screenshot({ path: info.outputPath(`gallery-skeleton-${width}.png`), animations: 'disabled', scale: 'css' })
    }
  } finally { release() }
  const cards = hero.getByTestId('gallery-mini-card')
  await expect(cards).toHaveCount(6)
  const opacity = await cards.first().evaluate(element => {
    const animations = element.getAnimations().filter(animation => animation instanceof CSSAnimation && animation.animationName.startsWith('gallery-card-enter'))
    if (!animations.length) throw new Error('Missing gallery entrance animation')
    animations.forEach(animation => animation.pause())
    const samples = [0, 150, 450].map(time => {
      animations.forEach(animation => { animation.currentTime = time })
      return Number(getComputedStyle(element).opacity)
    })
    return samples
  })
  expect(opacity[0]).toBe(0)
  expect(opacity[1]).toBeGreaterThan(0)
  expect(opacity[1]).toBeLessThan(1)
  expect(opacity[2]).toBe(1)
  await hero.evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSAnimation && animation.animationName.startsWith('gallery-card-enter')).forEach(animation => animation.finish()))
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await row.evaluate(element => { element.scrollLeft = 0 })
      const bounds = (await cards.first().boundingBox())!
      expect(bounds.width).toBeCloseTo(loading.get(width)!.width, 0)
      expect(bounds.height).toBeCloseTo(loading.get(width)!.height, 0)
      expect(await hero.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      if (await row.evaluate(element => element.scrollWidth > element.clientWidth + 1)) {
        const previous = hero.getByTestId('gallery-ranking-previous')
        await expect(previous).toBeDisabled()
        await hero.getByTestId('gallery-ranking-next').click()
        await expect.poll(() => row.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
        await expect(previous).toBeEnabled()
        await previous.focus()
        await page.keyboard.press('Enter')
        await expect.poll(() => row.evaluate(element => element.scrollLeft)).toBeLessThan(1)
        await expect(page).toHaveURL(/\/gallery$/)
      }
      await hero.scrollIntoViewIfNeeded()
      await hero.screenshot({ path: info.outputPath(`gallery-${width}-${theme}.png`), scale: 'css' })
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await cards.first().hover()
  await expect(cards.first()).toHaveCSS('animation-name', 'none')
  await expect(cards.first().locator('.gallery-mini-card__image')).toHaveCSS('transform', 'none')
})
