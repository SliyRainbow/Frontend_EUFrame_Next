import { expect, test, type Page, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })
const sections = [
  { path: 'video', type: 'VIDEO', category: 'animations' },
  { path: 'music', type: 'MUSIC', category: 'electronic' },
  { path: 'games', type: 'GAME', category: 'rpg-adventure' },
  { path: 'literature', type: 'LITERATURE', category: 'short-stories' },
  { path: 'gallery', type: 'GALLERY', category: 'comics' }
] as const
const ok = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

async function mockContent(page: Page, failShuffle = false) {
  const requests: Array<{ recommended: boolean; type: string; category: string | null; seed: string | null; sort: string | null }> = []
  await page.route('**/api/content/taxonomy**', route => ok(route, { dimensions: sections.map((section, index) => ({
    id: String(9900 + index), articleType: section.type, key: 'category',
    nameZh: '分类', nameEn: 'Category', description: null, selectionMode: 'SINGLE', active: true, position: index,
    terms: [{ id: String(9950 + index), dimensionId: String(9900 + index), key: section.category,
      nameZh: section.category, nameEn: section.category, description: null, parentId: null, active: true, position: 0 }]
  })) }))
  await page.route('**/sticky-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#74648b"/><circle cx="600" cy="160" r="120" fill="#d9bfdc"/><path d="M0 450L210 120L500 450" fill="#abc8bf"/></svg>' }))
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => {
    const url = new URL(route.request().url())
    const query = url.searchParams
    const type = query.get('type')!.toUpperCase()
    const recommended = url.pathname.endsWith('/recommendations')
    const category = query.get('category')
    const sort = query.get('sort')
    const seed = query.get('seed')
    requests.push({ recommended, type, category, seed, sort })
    if (seed && failShuffle) return route.fulfill({ status: 503, contentType: 'application/json', body: '{"code":503,"message":"Temporarily unavailable"}' })
    const offset = sections.findIndex(section => section.type === type) * 1000
      + (recommended ? 100 : sort === 'latest' ? 200 : 0) + (category ? 300 : 0)
    const count = Number(query.get('size') ?? 20)
    const items = Array.from({ length: count }, (_, index) => ({
      id: String(990000 + offset + index), authorId: '42', type,
      title: `${recommended ? '推荐' : sort === 'latest' ? '最新' : '热门'}作品 ${index + 1} · ${category ?? '全部'}`,
      summary: '作品介绍', cover: { id: '1', url: '/sticky-cover.svg', width: 800, height: 450 },
      author: { id: '42', displayName: '创作者', avatarUrl: null },
      stats: { views: 100, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z', tags: ['冒险', '友情'],
      preview: type === 'VIDEO' ? { kind: type, durationMs: 60000 }
        : type === 'MUSIC' ? { kind: type, artist: '', album: '', durationMs: 60000 }
          : type === 'LITERATURE' ? { kind: type, wordCount: 2000, readingMinutes: 7 }
            : type === 'GALLERY' ? { kind: type, layoutStyle: 'MASONRY', aspectRatio: '4:5' } : { kind: type, engine: '' }
    }))
    return ok(route, { items, hasMore: false, nextCursor: null, size: count, personalized: false, seed: Number(seed ?? 42), reasons: [] })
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
}

async function scrollIntoFeed(page: Page) {
  await page.getByTestId('content-discovery-feed').evaluate(element => {
    const main = element.closest<HTMLElement>('[data-testid="app-content"]')!
    main.scrollTop += element.getBoundingClientRect().top - main.getBoundingClientRect().top + 80
  })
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
    expect(refreshed).toHaveLength(2)
    expect(refreshed.every(request => request.type === section.type && request.category === null && request.seed !== null)).toBe(true)
    await expectPinned(page)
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

test('video shares its recommendation session across the six featured cards and the feed, with one page refresh', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 900 })
  const requests = await mockContent(page)
  await openSection(page, 'video')
  const main = page.getByTestId('content-discovery-grid')
  const side = page.getByTestId('video-hero-side-grid')
  if (info.project.name.includes('mobile')) {
    await expect(side).toBeHidden()
    await expect(main.getByTestId('video-card').filter({ visible: true })).toHaveCount(26)
  } else {
    await expect(side.getByTestId('video-card')).toHaveCount(6)
    await expect(side).toContainText('推荐作品')
    await expect(main.getByTestId('video-card').filter({ visible: true })).toHaveCount(20)
    const featured = await side.getByTestId('video-card-link').evaluateAll(links => links.map(link => link.getAttribute('href')))
    const visible = await main.getByTestId('video-card-link').filter({ visible: true }).evaluateAll(links => links.map(link => link.getAttribute('href')))
    expect(visible.some(href => featured.includes(href))).toBe(false)
    await page.setViewportSize({ width: 1024, height: 900 })
    await expect(side).toBeHidden()
    await expect(main.getByTestId('video-card').filter({ visible: true })).toHaveCount(26)
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(main.getByTestId('video-card').filter({ visible: true })).toHaveCount(20)
  }
  expect(requests.filter(request => request.recommended)).toHaveLength(1)
  await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
  await page.screenshot({ path: info.outputPath('video-featured-layout.png'), scale: 'css' })
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  expect(requests.filter(request => request.recommended)).toHaveLength(2)
  expect(requests.filter(request => !request.recommended)).toHaveLength(2)
  expect(requests.filter(request => request.recommended).at(-1)!.seed).not.toBeNull()
  expect(requests.filter(request => !request.recommended).at(-1)!.seed).not.toBeNull()
  await page.getByTestId('content-feed-order-latest').click()
  await expect(main).toContainText('最新作品')
  expect(requests.filter(request => request.recommended)).toHaveLength(2)
  await expect(main.getByTestId('video-card').filter({ visible: true })).toHaveCount(20)
})

test('a failed page shuffle preserves readable cards and releases the refresh control', async ({ page }) => {
  await mockContent(page, true)
  await openSection(page, 'video')
  const main = page.getByTestId('content-discovery-grid')
  const before = await main.textContent()
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  await expect(main).toHaveText(before!)
  await expect(page.getByTestId('video-hero-link')).toBeAttached()
})
