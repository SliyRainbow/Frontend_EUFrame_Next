import { expect, test, type Page, type Route } from '@playwright/test'
import { signInRecommendationViewer } from '../fixtures/recommendation-viewer'

test.use({ locale: 'zh-CN' })
const types = [
  { type: 'VIDEO', category: 'animations', path: 'video', heading: '探索视频', card: 'video-card' },
  { type: 'MUSIC', category: 'electronic', path: 'music', heading: '探索音乐', card: 'music-mini-card' },
  { type: 'GAME', category: 'rpg-adventure', path: 'games', heading: '探索游戏', card: 'game-card' },
  { type: 'LITERATURE', category: 'short-stories', path: 'literature', heading: '探索文学', card: 'literature-book-card' },
  { type: 'GALLERY', category: 'comics', path: 'gallery', heading: '探索图集', card: 'gallery-card' }
] as const
const catalog = { dimensions: types.map((kind, index) => ({
  id: String(index + 1), articleType: kind.type, key: 'genre', nameZh: '分类', nameEn: 'Category',
  active: true, selectionMode: 'MULTI', position: 0, description: null,
  terms: [kind.category, 'second'].map((key, position) => ({ id: String(index * 10 + position + 1), dimensionId: String(index + 1), key,
    nameZh: position ? '第二分类' : '第一分类', nameEn: key, active: true, position, description: null, parentId: null }))
})) }
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

async function mockFeeds(page: Page, personalized = false, tags = ['冒险', '友情', '同人']) {
  const requests: Array<{ type: string | null; category: string | null; sort: string | null }> = []
  await page.route('**/api/content/taxonomy**', route => fulfill(route, catalog))
  await page.route('**/discovery-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#6c597e"/><circle cx="270" cy="190" r="145" fill="#d6b1d8"/><path d="M470 450V130L790 450" fill="#a6cbbe"/></svg>' }))
  const respond = (route: Route) => {
    const url = new URL(route.request().url())
    const query = url.searchParams
    const type = query.get('type')!.toUpperCase()
    const category = query.get('category')
    const sort = url.pathname === '/api/recommendations' ? 'recommended' : query.get('sort')
    requests.push({ type, category, sort })
    const offset = category === 'second' ? 200 : category ? 100 : 0
    const sortOffset = sort === 'trending' ? 50 : sort === 'recommended' ? 300 : 0
    const count = category ? 2 : Number(query.get('size'))
    const items = Array.from({ length: count }, (_, index) => ({
      id: String(987000 + offset + sortOffset + index), authorId: '42', type,
      title: category ? `${category}-${sort}-${index}` : `${sort} 【作品】一段比较长的作品标题与没有空格的英文VeryLongTitleWithoutSpaces ${index}`,
      summary: '作品介绍', cover: { id: '1', url: '/discovery-cover.svg', width: 800, height: 450 },
      author: { id: '42', displayName: '作品作者', avatarUrl: null },
      stats: { views: 100, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z', tags,
      preview: type === 'VIDEO' ? { kind: type, durationMs: 60000 }
        : type === 'MUSIC' ? { kind: type, artist: '', album: '', durationMs: 60000 }
          : type === 'LITERATURE' ? { kind: type, wordCount: 2000, readingMinutes: 7 }
            : type === 'GALLERY' ? { kind: type, layoutStyle: 'MASONRY', aspectRatio: '16:9' }
              : { kind: type, engine: '' }
    }))
    return fulfill(route, { items, hasMore: false, nextCursor: null, size: count, personalized: personalized && sort === 'recommended',
      seed: 1, reasons: personalized && sort === 'recommended' ? items.map(item => ({ articleId: item.id, channel: 'INTEREST', subject: '冒险' })) : [] })
  }
  await page.route('**/api/content/feed**', respond)
  await page.route(/\/api\/recommendations(?:\?.*)?$/, respond)
  return requests
}

async function navigate(page: Page, path: string) {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${path}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${path}"]`).click()
  }
}

for (const kind of types) {
  test(`${kind.type} shares feed controls, keeps mobile content compact and applies category sorting on the server`, async ({ page }, info) => {
    test.setTimeout(60_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const requests = await mockFeeds(page)
    await navigate(page, kind.path)
    const header = page.getByTestId('content-feed-header')
    await expect(header.getByTestId('content-feed-order-recommended')).toHaveAttribute('aria-current', 'true')
    await expect(header.getByTestId('content-feed-heading')).toHaveText(kind.heading)
    await expect(header.getByTestId(`content-feed-category-${kind.category}`)).toBeVisible()
    const widths = info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        await header.scrollIntoViewIfNeeded()
        await expect(header.getByTestId('content-feed-heading')).toHaveCSS('font-size', '18px')
        await expect(header.locator('p')).toHaveCSS('font-size', '12px')
        expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        if (kind.type === 'VIDEO') {
          const hero = page.getByTestId('video-hero-carousel')
          await hero.scrollIntoViewIfNeeded()
          const frame = await hero.getByTestId('video-hero-frame').boundingBox()
          const title = await hero.getByTestId('video-hero-title').boundingBox()
          expect(title!.y).toBeGreaterThanOrEqual(frame!.y + frame!.height)
          if (width < 1280) expect(frame!.width / frame!.height).toBeCloseTo(16 / 9, 2)
          else {
            const side = page.getByTestId('video-hero-side-grid')
            await expect(side.getByTestId('video-card')).toHaveCount(6)
            const rows = await side.getByTestId('video-card').evaluateAll(cards => {
              const counts = new Map<number, number>()
              cards.forEach(card => {
                const top = Math.round(card.getBoundingClientRect().top)
                counts.set(top, (counts.get(top) ?? 0) + 1)
              })
              return [...counts.values()]
            })
            expect(rows).toEqual([3, 3])
            expect((await hero.boundingBox())!.y).toBeCloseTo((await side.boundingBox())!.y, 0)
            await expect.poll(async () => Math.abs((await hero.boundingBox())!.height - (await side.boundingBox())!.height)).toBeLessThan(1)
          }
          await expect(hero).not.toContainText('编辑精选')
          await expect(hero).not.toContainText('每日更新')
          if (width < 1280) await expect(page.getByTestId('video-hero-side-grid')).toBeHidden()
          const before = await hero.getByTestId('video-hero-link').getAttribute('href')
          await hero.getByTestId('video-hero-indicator-1').click()
          await expect(hero.getByTestId('video-hero-link')).not.toHaveAttribute('href', before!)
          await hero.getByTestId('video-hero-indicator-0').click()
        }
        if (kind.type === 'GALLERY') {
          const scroll = page.getByTestId('gallery-ranking-scroll')
          await scroll.scrollIntoViewIfNeeded()
          const geometry = await scroll.evaluate(element => {
            const bounds = [...element.children].map(child => child.getBoundingClientRect())
            return { height: element.clientHeight, topRows: new Set(bounds.map(bound => Math.round(bound.top))).size, scroll: element.scrollWidth > element.clientWidth }
          })
          expect(geometry.height).toBeLessThan(270)
          expect(geometry.topRows).toBe(1)
          if (width < 1280) {
            expect(geometry.scroll).toBe(true)
            await scroll.evaluate(element => { element.scrollLeft = element.scrollWidth })
            await expect.poll(() => scroll.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
            await scroll.evaluate(element => { element.scrollLeft = 0 })
          }
        }
        await header.scrollIntoViewIfNeeded()
        await page.screenshot({ path: info.outputPath(`${kind.path}-feed-${width}-${theme}.png`), scale: 'css' })
      }
    }
    await header.getByTestId('content-feed-order-trending').click()
    await expect(page).toHaveURL(url => url.searchParams.get('sort') === 'trending')
    await expect.poll(() => requests.at(-1)).toMatchObject({ type: kind.type, sort: 'trending', category: null })
    await expect(page.getByTestId('content-discovery-grid').getByTestId(kind.card).first()).toContainText('trending')
    await header.getByTestId(`content-feed-category-${kind.category}`).click()
    await expect(page).toHaveURL(url => url.searchParams.get('category') === kind.category && url.searchParams.get('sort') === 'trending')
    const list = page.getByTestId('content-discovery-grid')
    await expect(list.getByTestId(kind.card)).toHaveCount(2)
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-trending`)
    expect(requests.at(-1)).toMatchObject({ type: kind.type, sort: 'trending', category: kind.category })
    await header.getByTestId('content-feed-order-latest').click()
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-latest`)
    await page.goBack()
    await expect(header.getByTestId('content-feed-order-trending')).toHaveAttribute('aria-current', 'true')
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-trending`)
    await header.getByTestId('content-feed-category-all').click()
    await expect(page).toHaveURL(url => !url.searchParams.has('category') && url.searchParams.get('sort') === 'trending')
    await expect(list.getByTestId(kind.card).first()).toContainText('trending')
    await header.getByTestId('content-feed-order-recommended').click()
    await expect(list.getByTestId(kind.card).first()).toContainText('recommended')
    expect(requests.findLast(request => request.sort === 'recommended')).toMatchObject({ type: kind.type, sort: 'recommended', category: null })
    await header.getByTestId(`content-feed-category-${kind.category}`).click()
    await expect(list.getByTestId(kind.card)).toHaveCount(2)
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-recommended`)
    expect(requests.at(-1)).toMatchObject({ type: kind.type, sort: 'recommended', category: kind.category })
  })
}

test('video hero stays the same size while side tags expand and collapse', async ({ page }, info) => {
  test.skip(info.project.name.includes('mobile'), 'Side recommendations are displayed on wide desktop screens.')
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockFeeds(page, false, Array.from({ length: 26 }, (_, index) => `内容标签 ${index + 1}`))
  let releaseFeed!: () => void
  const feedGate = new Promise<void>(resolve => { releaseFeed = resolve })
  await page.route('**/api/content/feed**', async route => {
    await feedGate
    await route.fallback()
  })
  const widths = [1920, 1440, 1280, 1024, 320]
  const loadingSizes = new Map<number, { width: number; height: number; frameHeight: number; cardHeight: number }>()
  await page.setViewportSize({ width: 1440, height: 1000 })
  try {
    await navigate(page, 'video')
    const skeleton = page.getByTestId('video-hero-skeleton')
    await expect(skeleton).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      if (width >= 1280) {
        await expect.poll(async () => Math.abs((await skeleton.getByTestId('video-hero-skeleton-carousel').boundingBox())!.height
          - (await skeleton.getByTestId('video-hero-skeleton-side-grid').boundingBox())!.height)).toBeLessThan(1)
      }
      const carousel = (await skeleton.getByTestId('video-hero-skeleton-carousel').boundingBox())!
      const frame = (await skeleton.getByTestId('video-hero-skeleton-frame').boundingBox())!
      const card = await skeleton.getByTestId('video-card-skeleton').first().boundingBox()
      loadingSizes.set(width, { width: carousel.width, height: carousel.height, frameHeight: frame.height, cardHeight: card?.height ?? 0 })
    }
  } finally {
    releaseFeed()
  }
  const hero = page.getByTestId('video-hero-carousel')
  const frame = hero.getByTestId('video-hero-frame')
  const side = page.getByTestId('video-hero-side-grid')
  const cards = side.getByTestId('video-card')
  await expect(cards).toHaveCount(6)
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 })
    if (width >= 1280) {
      await expect.poll(async () => Math.abs((await hero.boundingBox())!.height - (await side.boundingBox())!.height)).toBeLessThan(1)
    }
    const carousel = (await hero.boundingBox())!
    const cover = (await frame.boundingBox())!
    const loading = loadingSizes.get(width)!
    expect(carousel.width).toBeCloseTo(loading.width, 0)
    expect(carousel.height).toBeCloseTo(loading.height, 0)
    expect(cover.height).toBeCloseTo(loading.frameHeight, 0)
    if (width >= 1280) {
      expect((await cards.first().boundingBox())!.height).toBeCloseTo(loading.cardHeight, 0)
      await hero.scrollIntoViewIfNeeded()
      await page.screenshot({ path: info.outputPath(`video-hero-collapsed-${width}.png`), scale: 'css' })
    }
  }
  const measureCards = () => cards.evaluateAll(elements => {
    const gridTop = elements[0]!.closest('[data-testid="video-hero-side-grid"]')!.getBoundingClientRect().top
    return elements.map(element => {
      const rect = element.getBoundingClientRect()
      return { top: rect.top - gridTop, height: rect.height, bottom: rect.bottom - gridTop }
    })
  })
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of [1920, 1440, 1280]) {
      await page.setViewportSize({ width, height: 1000 })
      await hero.scrollIntoViewIfNeeded()
      await expect.poll(async () => Math.abs((await hero.boundingBox())!.height - (await side.boundingBox())!.height)).toBeLessThan(1)
      const heroBefore = (await hero.boundingBox())!
      const frameBefore = (await frame.boundingBox())!
      for (const index of [0, 4]) {
        const before = await measureCards()
        const card = cards.nth(index)
        const more = card.getByTestId('content-card-tags-more')
        await more.click()
        await expect(more).toHaveAttribute('aria-expanded', 'true')
        await expect(card.getByTestId('content-card-tags').locator('a')).toHaveCount(26)
        await expect.poll(async () => (await measureCards())[index]!.height).toBeGreaterThan(before[index]!.height)
        await expect.poll(async () => Math.abs((await frame.boundingBox())!.height - frameBefore.height)).toBeLessThan(1)
        expect((await hero.boundingBox())!.height).toBeCloseTo(heroBefore.height, 0)
        await expect.poll(async () => {
          const after = await measureCards()
          return [0, 1, 2].every(column => Math.abs(after[column + 3]!.top - after[column]!.bottom - 12) < 1.5)
        }).toBe(true)
        const expanded = await measureCards()
        for (let other = 0; other < expanded.length; other++) {
          if (other % 3 !== index % 3) {
            expect(expanded[other]!.height).toBeCloseTo(before[other]!.height, 0)
            expect(expanded[other]!.top).toBeCloseTo(before[other]!.top, 0)
          }
        }
        const section = (await page.getByTestId('video-hero').boundingBox())!
        const feed = (await page.getByTestId('content-discovery-feed').boundingBox())!
        expect(feed.y).toBeGreaterThanOrEqual(section.y + section.height)
        expect(await side.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        if (index === 0) {
          await hero.scrollIntoViewIfNeeded()
          await page.screenshot({ path: info.outputPath(`video-hero-expanded-${width}-${theme}.png`), scale: 'css' })
        }
        await more.press('Escape')
        await expect(more).toHaveAttribute('aria-expanded', 'false')
        await expect.poll(async () => Math.abs((await measureCards())[index]!.height - before[index]!.height)).toBeLessThan(1)
        expect((await frame.boundingBox())!.height).toBeCloseTo(frameBefore.height, 0)
      }
    }
  }
  await cards.first().getByTestId('content-card-tags-more').click()
  await cards.nth(4).getByTestId('content-card-tags-more').click()
  for (const width of [1440, 1920, 1024, 320, 1280]) {
    await page.setViewportSize({ width, height: 1000 })
    await expect.poll(async () => Math.abs((await hero.boundingBox())!.height - loadingSizes.get(width)!.height)).toBeLessThan(1)
    await expect(cards.first().getByTestId('content-card-tags-more')).toHaveAttribute('aria-expanded', 'true')
  }
})

test('section feedback is shared by all three orders, supports keyboard and undo, and preserves card geometry', async ({ page }, info) => {
  await mockFeeds(page, true)
  const writes: string[] = []
  let optionsLoaded = 0
  await page.route('**/api/recommendations/feedback-targets/*', route => {
    optionsLoaded++
    return fulfill(route, { articleId: route.request().url().split('/').at(-1), author: { id: '42', name: '作品作者' }, tags: [] })
  })
  await page.route('**/api/recommendations/feedback/articles/*', route => {
    writes.push(route.request().method())
    return fulfill(route, null)
  })
  await signInRecommendationViewer(page, '/literature')
  const feed = page.getByTestId('content-discovery-feed')
  await expect(feed.getByTestId('content-feedback-card').first()).toBeVisible()
  expect(optionsLoaded).toBe(0)
  for (const order of ['recommended', 'latest', 'trending']) {
    await page.getByTestId(`content-feed-order-${order}`).click()
    const card = feed.getByTestId('content-feedback-card').first()
    await expect(card).toContainText(order)
    const id = await card.getAttribute('data-article-id')
    const menu = card.getByTestId(`recommended-card-menu-${id}`)
    await menu.scrollIntoViewIfNeeded()
    const before = await card.boundingBox()
    await menu.focus()
    await menu.press('Enter')
    const option = page.getByTestId(`recommended-card-menu-${id}-item-article:${id}`)
    await expect(option).toBeVisible()
    await expect(page.getByTestId(`recommended-card-menu-${id}-item-author:42`)).toBeVisible()
    const bounds = await option.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await option.click()
    await expect(card.getByTestId('content-feedback-body')).toHaveAttribute('inert', '')
    await expect(card.getByTestId(`recommended-card-dismissed-${id}`)).toBeVisible()
    expect((await card.boundingBox())!.height).toBeCloseTo(before!.height, 0)
    await card.screenshot({ path: info.outputPath(`feedback-${order}.png`) })
    await card.getByTestId(`recommended-card-undo-${id}`).click()
    await expect(card.getByTestId(`recommended-card-dismissed-${id}`)).toHaveCount(0)
  }
  expect(writes).toEqual(['PUT', 'DELETE', 'PUT', 'DELETE', 'PUT', 'DELETE'])
})
