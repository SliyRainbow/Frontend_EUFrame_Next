import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import { selectCarouselItem } from '../fixtures/carousel-controls'

test.use({ locale: 'zh-CN' })
const sections = [
  { path: 'video', type: 'VIDEO', category: 'animations' },
  { path: 'music', type: 'MUSIC', category: 'electronic' },
  { path: 'games', type: 'GAME', category: 'rpg-adventure' },
  { path: 'literature', type: 'LITERATURE', category: 'short-stories' },
  { path: 'gallery', type: 'GALLERY', category: 'comics' }
] as const
const ok = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

async function mockContent(page: Page, options: { failShuffle?: boolean; paginated?: boolean; reorderExisting?: boolean } = {}) {
  const requests: Array<{ recommended: boolean; type: string; category: string | null; seed: string | null; sort: string | null }> = []
  await page.route('**/api/v1/content/taxonomy**', route => ok(route, { dimensions: sections.map((section, index) => ({
    id: String(9900 + index), articleType: section.type, key: 'category',
    nameZh: '分类', nameEn: 'Category', description: null, selectionMode: 'SINGLE', active: true, position: index,
    terms: [{ id: String(9950 + index), dimensionId: String(9900 + index), key: section.category,
      nameZh: section.category, nameEn: section.category, description: null, parentId: null, active: true, position: 0 }]
  })) }))
  await page.route('**/sticky-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#74648b"/><circle cx="600" cy="160" r="120" fill="#d9bfdc"/><path d="M0 450L210 120L500 450" fill="#abc8bf"/></svg>' }))
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => {
    const url = new URL(route.request().url())
    const query = url.searchParams
    const type = query.get('type')!.toUpperCase()
    const recommended = url.pathname.endsWith('/recommendations')
    const category = query.get('category')
    const sort = query.get('sort')
    const seed = query.get('seed')
    const pageIndex = Number(query.get('cursor') ?? 0)
    requests.push({ recommended, type, category, seed, sort })
    if (seed && options.failShuffle) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, "api.unavailable", "Temporarily unavailable") })
    const offset = (seed && !options.reorderExisting ? 10000 : 0) + sections.findIndex(section => section.type === type) * 1000
      + (recommended ? 100 : sort === 'latest' ? 200 : 0) + (category ? 300 : 0) + pageIndex * 50
    const count = Number(query.get('size') ?? 20)
    const items = Array.from({ length: count }, (_, position) => {
      const index = recommended && seed && options.reorderExisting ? (count + 4 - position) % count : position
      return {
        id: String(990000 + offset + index), authorId: '42', type,
        title: `${recommended ? '推荐' : sort === 'latest' ? '最新' : '热门'}作品 ${index + 1} · ${category ?? '全部'}`,
        summary: '作品介绍', cover: { id: '1', url: '/sticky-cover.svg', width: 800,
          height: options.reorderExisting ? [450, 800, 1200, 600, 1000][index % 5]! : 450 },
        author: { id: '42', displayName: '创作者', avatarUrl: null },
        stats: { views: 100, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z', tags: ['冒险', '友情'],
        preview: type === 'VIDEO' ? { kind: type, durationMs: 60000 }
          : type === 'MUSIC' ? { kind: type, artist: '', album: '', durationMs: 60000 }
            : type === 'LITERATURE' ? { kind: type, wordCount: 2000, readingMinutes: 7 }
              : type === 'GALLERY' ? { kind: type, layoutStyle: 'MASONRY', aspectRatio: '4:5' } : { kind: type, engine: '' }
      }
    })
    const hasMore = Boolean(recommended && options.paginated && !seed && pageIndex === 0)
    return ok(route, { items, hasMore, nextCursor: hasMore ? '1' : null, size: count, personalized: false, seed: Number(seed ?? 42), reasons: [] })
  })
  return requests
}

async function openSection(page: Page, path: string) {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator(`[data-nav-key="${path}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${path}"]`).click()
  }
  await expect(page.getByTestId('content-discovery-grid')).toBeVisible()
  await expect.poll(() => page.getByTestId('content-discovery-results').evaluate(element => element.closest('[inert]') === null)).toBe(true)
}

async function scrollIntoFeed(page: Page) {
  await page.getByTestId('content-feed-header').evaluate(element => {
    const main = element.closest<HTMLElement>('[data-testid="app-content"]')!
    main.scrollTop += element.getBoundingClientRect().top - main.getBoundingClientRect().top + 80
  })
}

async function firstRecommendation(page: Page) {
  return page.getByTestId('content-discovery-grid').locator(':scope > *').filter({ visible: true }).first()
}

async function expectPinned(page: Page) {
  await expect.poll(() => page.getByTestId('content-feed-header').evaluate(header => {
    const main = header.closest<HTMLElement>('[data-testid="app-content"]')!
    const topbar = document.querySelector<HTMLElement>('[data-testid="app-topbar"]')!
    const bounds = header.getBoundingClientRect()
    const mainBounds = main.getBoundingClientRect()
    const controls = header.querySelector('[data-testid="content-feed-ordering"]')!.getBoundingClientRect()
    const headerStyle = getComputedStyle(header)
    const topbarStyle = getComputedStyle(topbar)
    return {
      gap: Math.round(bounds.top - mainBounds.top),
      controlsVisible: controls.top >= mainBounds.top && controls.bottom <= mainBounds.bottom,
      surfaceMatch: headerStyle.backgroundColor === topbarStyle.backgroundColor,
      sealed: headerStyle.boxShadow !== 'none'
    }
  })).toEqual({ gap: 0, controlsVisible: true, surfaceMatch: true, sealed: true })
}

for (const section of sections) {
  test(`${section.type} keeps discovery controls accessible while scrolling and filtering`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const widths = info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]
    await page.setViewportSize({ width: widths[0]!, height: 650 })
    const requests = await mockContent(page)
    await openSection(page, section.path)
    const header = page.getByTestId('content-feed-header')
    for (const width of widths) {
      await page.setViewportSize({ width, height: 650 })
      await scrollIntoFeed(page)
      await expectPinned(page)
      expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`${section.path}-sticky-${width}.png`), scale: 'css' })
    }
    const beforeRefresh = requests.length
    await header.getByTestId('content-feed-refresh').click()
    await expect(header.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
    const refreshed = requests.slice(beforeRefresh)
    expect(refreshed).toHaveLength(1)
    expect(refreshed[0]).toMatchObject({ recommended: true, type: section.type, category: null })
    expect(refreshed[0]!.seed).not.toBeNull()
    await expect(await firstRecommendation(page)).toBeInViewport()
    await header.getByTestId('content-feed-order-latest').focus()
    await header.getByTestId('content-feed-order-latest').press('Enter')
    await expect(page.getByTestId('content-discovery-grid')).toContainText('最新作品')
    await expectPinned(page)
    await header.getByTestId(`content-feed-category-${section.category}`).click()
    await expect(page.getByTestId('content-discovery-grid')).toContainText(section.category)
    expect(requests.at(-1)).toMatchObject({ type: section.type, category: section.category, sort: 'latest' })
    await expect(header.getByTestId('content-feed-order-latest')).toBeVisible()
    await header.getByTestId('content-feed-category-all').click()
    await expect(page.getByTestId('content-discovery-grid')).toContainText('全部')
    await expectPinned(page)
  })
}

test('video exploration refreshes independently of its complete featured group', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  const requests = await mockContent(page)
  await openSection(page, 'video')
  const list = page.getByTestId('content-discovery-grid')
  await expect(list.getByTestId('video-card')).toHaveCount(20)
  const thumbnail = page.getByTestId('video-hero-thumbnail-1')
  if (await thumbnail.isVisible()) await thumbnail.click()
  else await selectCarouselItem(page, page.getByTestId('video-hero-carousel'), 1)
  const work = await page.getByTestId('video-hero-link').getAttribute('href')
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  expect(requests.filter(request => request.recommended)).toHaveLength(2)
  expect(requests.filter(request => !request.recommended)).toHaveLength(1)
  await expect(page.getByTestId('video-hero-link')).toHaveAttribute('href', work!)
  await page.getByTestId('content-feed-order-latest').click()
  await expect(list).toContainText('最新作品')
  const before = requests.length
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  expect(requests.slice(before)).toEqual([{ recommended: false, type: 'VIDEO', category: null, seed: null, sort: 'latest' }])
  await expect(page.getByTestId('video-hero-link')).toHaveAttribute('href', work!)
})

test('a failed page shuffle preserves readable cards and releases the refresh control', async ({ page }) => {
  await mockContent(page, { failShuffle: true })
  await openSection(page, 'video')
  const main = page.getByTestId('content-discovery-grid')
  const before = await main.textContent()
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  await expect(main).toHaveText(before!)
  await expect(page.getByTestId('video-hero-link')).toBeAttached()
})

async function scrollToLaterRecommendations(page: Page) {
  return page.getByTestId('app-content').evaluate(element => {
    element.scrollTop = element.scrollHeight - element.clientHeight - 40
    return element.scrollTop
  })
}

test('refresh returns smoothly before replacing a deep recommendation list', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 650 })
  const requests = await mockContent(page, { paginated: true })
  await openSection(page, 'video')
  const main = page.getByTestId('app-content')
  await page.getByTestId('infinite-scroll-sentinel').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('content-discovery-results').getByTestId('video-card')).toHaveCount(40)
  const before = await scrollToLaterRecommendations(page)
  expect(before).toBeGreaterThan(300)
  const motion = await main.evaluateHandle(element => {
    const grid = element.querySelector('[data-testid="content-discovery-grid"]')!
    const initialCount = grid.childElementCount
    const trace = { running: true, positions: [element.scrollTop], replacedAt: null as number | null }
    const observer = new MutationObserver(() => {
      if (grid.childElementCount < initialCount && trace.replacedAt === null) trace.replacedAt = element.scrollTop
    })
    observer.observe(grid, { childList: true })
    function sample() {
      if (!trace.running) return
      trace.positions.push(element.scrollTop)
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    return { trace, stop: () => { trace.running = false; observer.disconnect() } }
  })
  try {
    const button = page.getByTestId('content-feed-refresh')
    await button.click()
    await expect(button).toHaveAttribute('aria-busy', 'false')
    const after = await main.evaluate(element => element.scrollTop)
    const { positions, replacedAt } = await motion.evaluate(value => { value.stop(); return value.trace })
    expect(before - after).toBeGreaterThan(100)
    expect(new Set(positions.filter(position => position < before - 1 && position > after + 1)).size).toBeGreaterThan(2)
    await expect(page.getByTestId('content-discovery-results').getByTestId('video-card')).toHaveCount(20)
    expect(replacedAt).not.toBeNull()
    expect(Math.abs(replacedAt! - after)).toBeLessThanOrEqual(1)
    expect(requests.filter(request => request.recommended)).toHaveLength(3)
    expect(requests.filter(request => !request.recommended)).toHaveLength(1)
    await page.screenshot({ path: info.outputPath('refresh-recommendation-start.png'), scale: 'css' })
  } finally {
    await motion.evaluate(value => value.stop())
    await motion.dispose()
  }
})

test('refresh keeps the viewport still when the first recommendation is already readable', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1200 })
  const requests = await mockContent(page)
  await openSection(page, 'music')
  const main = page.getByTestId('app-content')
  await page.getByTestId('content-discovery-results').evaluate(element => {
    const main = element.closest<HTMLElement>('[data-testid="app-content"]')!
    main.scrollTop += element.getBoundingClientRect().top - main.getBoundingClientRect().top
  })
  await expect(await firstRecommendation(page)).toBeInViewport({ ratio: 1 })
  const before = await main.evaluate(element => element.scrollTop)
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  expect(await main.evaluate(element => element.scrollTop)).toBe(before)
  expect(requests.filter(request => request.recommended)).toHaveLength(2)
  expect(requests.filter(request => !request.recommended)).toHaveLength(1)
})

async function interruptRefresh(page: Page, before: number, action: 'wheel' | 'latest') {
  const main = page.getByTestId('app-content')
  await Promise.all([
    main.evaluate((el, options) => new Promise<void>(resolve => {
      function onScroll() {
        if (el.scrollTop >= options.before - 1 || el.scrollTop <= 100) return
        el.removeEventListener('scroll', onScroll)
        if (options.action === 'wheel') el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 120 }))
        else el.querySelector<HTMLButtonElement>('[data-testid="content-feed-order-latest"]')!.click()
        resolve()
      }
      el.addEventListener('scroll', onScroll)
    }), { before, action }),
    page.getByTestId('content-feed-refresh').click()
  ])
}

test('user scrolling interrupts the return without replacing the current recommendation batch', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 650 })
  const requests = await mockContent(page)
  await openSection(page, 'video')
  const before = await scrollToLaterRecommendations(page)
  const button = page.getByTestId('content-feed-refresh')
  await interruptRefresh(page, before, 'wheel')
  await expect(button).toHaveAttribute('aria-busy', 'false')
  expect(requests.filter(request => request.recommended)).toHaveLength(1)
  expect(await page.getByTestId('app-content').evaluate(element => element.scrollTop)).toBeGreaterThan(100)
})

test('keyboard refresh continues at the first new recommendation', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 650 })
  await mockContent(page)
  await openSection(page, 'video')
  await scrollToLaterRecommendations(page)
  const button = page.getByTestId('content-feed-refresh')
  await button.focus()
  await button.press('Enter')
  await expect(button).toHaveAttribute('aria-busy', 'false')
  const first = await firstRecommendation(page)
  await expect(first.getByTestId('video-card-link')).toBeFocused()
})

test('a pending refresh keeps keyboard focus, ignores repeated activation and respects a later focus move', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 650 })
  const requests = await mockContent(page)
  let releaseResponse!: () => void
  let pendingShuffles = 0
  const response = new Promise<void>(resolve => { releaseResponse = resolve })
  await page.route('**/api/v1/recommendations**', async route => {
    if (new URL(route.request().url()).searchParams.has('seed')) {
      pendingShuffles += 1
      await response
    }
    await route.fallback()
  })
  try {
    await openSection(page, 'video')
    await scrollToLaterRecommendations(page)
    const button = page.getByTestId('content-feed-refresh')
    await button.focus()
    await button.press('Enter')
    await expect.poll(() => pendingShuffles).toBe(1)
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await expect(button).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    expect(pendingShuffles).toBe(1)
    await page.keyboard.press('Tab')
    const nextControl = page.getByTestId('content-feed-category-all')
    await expect(nextControl).toBeFocused()
    releaseResponse()
    await expect(button).toHaveAttribute('aria-busy', 'false')
    await expect(nextControl).toBeFocused()
    expect(pendingShuffles).toBe(1)
    expect(requests.filter(request => request.recommended)).toHaveLength(2)
  } finally {
    releaseResponse()
  }
})

test('changing order during the return cancels the previous recommendation refresh', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 650 })
  const requests = await mockContent(page)
  await openSection(page, 'video')
  const before = await scrollToLaterRecommendations(page)
  const button = page.getByTestId('content-feed-refresh')
  await interruptRefresh(page, before, 'latest')
  await expect(page.getByTestId('content-discovery-grid')).toContainText('最新作品')
  await expect(button).toHaveAttribute('aria-busy', 'false')
  expect(requests.filter(request => request.recommended)).toHaveLength(1)
  await expectPinned(page)
})

test('reordering existing gallery cards preserves the refresh destination while the pointer moves', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mockContent(page, { reorderExisting: true })
  const widths = info.project.name.includes('mobile') ? [412, 320] : [2264, 1024]
  for (const width of widths) {
    await page.setViewportSize({ width, height: width >= 1280 ? 1105 : 650 })
    await openSection(page, 'gallery')
    const main = page.getByTestId('app-content')
    const cards = page.getByTestId('content-discovery-grid').getByTestId('gallery-card')
    const links = cards.getByTestId('gallery-card-link')
    const originalLinks = await links.evaluateAll(elements => elements.map(element => element.getAttribute('href')))
    const firstNode = await cards.first().elementHandle()
    try {
      await scrollToLaterRecommendations(page)
      const button = page.getByTestId('content-feed-refresh')
      await button.click()
      const viewport = (await main.boundingBox())!
      await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2, { steps: 20 })
      await expect(button).toHaveAttribute('aria-busy', 'false')
      await expect(links.first()).not.toHaveAttribute('href', originalLinks[0]!)
      const refreshedLinks = await links.evaluateAll(elements => elements.map(element => element.getAttribute('href')))
      expect(refreshedLinks.slice().sort()).toEqual(originalLinks.slice().sort())
      expect(await firstNode!.evaluate(element => element.isConnected)).toBe(true)
      const position = await page.getByTestId('app-content').evaluate(element => element.scrollTop)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await page.getByTestId('app-content').evaluate(element => element.scrollTop)).toBeCloseTo(position, 0)
      const firstCard = (await firstRecommendation(page)).getByTestId('gallery-card')
      await expect(firstCard).toBeInViewport()
      const readingArea = await firstCard.evaluate(element => {
        const main = element.closest<HTMLElement>('[data-testid="app-content"]')!.getBoundingClientRect()
        const header = element.closest('[data-testid="content-discovery-feed"]')!
          .querySelector('[data-testid="content-feed-header"]')!.getBoundingClientRect()
        const card = element.getBoundingClientRect()
        return { top: card.top, headerBottom: header.bottom, available: main.bottom - card.top,
          visible: Math.min(card.bottom, main.bottom) - Math.max(card.top, main.top), height: card.height }
      })
      expect(readingArea.top).toBeGreaterThanOrEqual(readingArea.headerBottom - 1)
      expect(readingArea.visible).toBeGreaterThanOrEqual(Math.min(readingArea.height, readingArea.available) - 1)
      await expect.poll(() => main.evaluate(element => element.style.getPropertyValue('overflow-anchor'))).toBe('')
      await page.screenshot({ path: info.outputPath(`gallery-reordered-${width}.png`), scale: 'css' })
    } finally {
      await firstNode?.dispose()
    }
  }
})
