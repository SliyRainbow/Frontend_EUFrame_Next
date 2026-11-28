import { expect, test, type Locator, type Page, type Route } from '@playwright/test'
import { signInRecommendationViewer } from '../fixtures/recommendation-viewer'

test.use({ locale: 'zh-CN' })

const tag = 'C++ & MLP'
const batchId = 'bf68825f-9129-42dd-8de1-ae290a8b315c'
const cover = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#6a5e8c"/><circle cx="260" cy="90" r="60" fill="#d9c9f0"/></svg>'
const kinds = [
  { type: 'VIDEO', card: 'video-card', route: 'video' },
  { type: 'MUSIC', card: 'music-mini-card', route: 'music' },
  { type: 'LITERATURE', card: 'literature-book-card', route: 'literature' },
  { type: 'GAME', card: 'game-card', route: 'games' }
] as const
const items = [...kinds, { type: 'VIDEO' as const }, { type: 'GALLERY' as const }].map((kind, index) => ({
  id: String(982000 + index), authorId: '42', type: kind.type,
  title: `${kind.type} 友情与冒险的故事`, summary: '',
  cover: { id: '1', url: '/card-tags-cover.svg', width: 400, height: 300 },
  author: { id: '42', displayName: '作品发布者', avatarUrl: '/card-tags-cover.svg' },
  stats: { views: 120, likes: 8, comments: 0, favorites: 0 },
  publishedAt: '2026-11-10T00:00:00Z', tags: index === 4 ? [] : [tag, '冒险', '奇幻', '友情', '日常', '很长很长的标签LongTagWithoutAnyWordBreaks'],
  preview: kind.type === 'VIDEO' ? { kind: kind.type, durationMs: 60_000 }
    : kind.type === 'MUSIC' ? { kind: kind.type, artist: '音乐人', album: '专辑', durationMs: 60_000 }
      : kind.type === 'LITERATURE' ? { kind: kind.type, wordCount: 2000, readingMinutes: 7 }
        : kind.type === 'GALLERY' ? { kind: kind.type, layoutStyle: 'GRID', aspectRatio: '4:5' }
          : { kind: kind.type, engine: '' }
}))
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

async function mockContent(page: Page, personalized = false) {
  const feed = { items, nextCursor: null, hasMore: false, size: 20 }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/card-tags-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: cover }))
  const scopedItems = (route: Route) => {
    const query = new URL(route.request().url()).searchParams
    const type = query.get('type')?.toUpperCase()
    if (!type) return items
    const source = items.find(item => item.type === type)!
    return Array.from({ length: Math.min(Number(query.get('size') ?? 8), 8) }, (_, index) => ({
      ...source, id: String(Number(source.id) + index * 10), title: `${source.title} ${index + 1}`
    }))
  }
  await page.route('**/api/v1/content/feed**', route => fulfill(route, { ...feed, items: scopedItems(route) }))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, route => fulfill(route, {
    ...feed, items: scopedItems(route), seed: 1, personalized, batchId: personalized ? batchId : null, reasons: items.map(item => ({ articleId: item.id, channel: 'INTEREST', subject: tag }))
  }))
  await page.route('**/api/v1/search/result?**', route => fulfill(route, {
    content: items.map(item => ({ ...item, coverUrl: item.cover.url, authorNickname: item.author.displayName,
      authorAvatar: item.author.avatarUrl, viewCount: item.stats.views, likeCount: item.stats.likes,
      createdAt: item.publishedAt, updatedAt: item.publishedAt, rating: 'GENERAL' })),
    totalElements: items.length, totalPages: 1, number: 0, size: 20, first: true, last: true
  }))
}

async function navigateHome(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('[data-nav-key="home"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="home"]').click()
  }
}

test('card tags navigate independently from the work link with pointer and keyboard', async ({ page }) => {
  await mockContent(page)
  for (const [index, kind] of kinds.entries()) {
    await page.goto('/search?q=card-tags')
    const card = page.getByTestId('search-content-feed').getByTestId(kind.card).first()
    await expect(card.getByTestId('content-card-tags')).toBeVisible()
    expect(await card.locator('a a').count()).toBe(0)
    const tagLink = card.getByTestId('content-card-tags').locator('a').first()
    expect(new URL((await tagLink.getAttribute('href'))!, 'https://example.test').searchParams.get('tag')).toBe(tag)
    if (index % 2) {
      await tagLink.focus()
      await tagLink.press('Enter')
    } else await tagLink.click()
    await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === tag)
    await expect(page.getByTestId('search-tag-filter')).toContainText(tag)
    const workLink = page.getByTestId('search-content-feed').getByTestId(kind.card).first().getByTestId(`${kind.card}-link`)
    await expect(workLink).toHaveAttribute('href', `/${kind.route}/${items[index]!.id}`)
    await workLink.click({ position: { x: 32, y: 32 } })
    await expect(page).toHaveURL(url => url.pathname === `/${kind.route}/${items[index]!.id}`)
  }
})

test('home cards wrap tags naturally and reduce their count in narrow columns', async ({ page }, info) => {
  await mockContent(page)
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await navigateHome(page)
  const feed = page.getByTestId('home-card-waterfall-recommended')
  await expect(feed).toHaveAttribute('data-layout-ready', 'true')
  const widths = info.project.name.includes('mobile') ? [320, 412] : [1024, 1440]
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      for (const kind of kinds) {
        const card = feed.getByTestId(kind.card).first()
        await expect(card.getByTestId('content-card-tags')).toBeVisible()
        await expect(async () => {
          const geometry = await card.evaluate(element => {
            const row = element.querySelector('[data-testid="content-card-tags"]')!
            const links = [...row.querySelectorAll('a')]
            const controls = [...row.querySelectorAll('a, button')]
            const bounds = row.getBoundingClientRect()
            const meta = element.querySelector('[data-testid$="-meta"]')!
            const metaBounds = meta.getBoundingClientRect()
            const stats = meta.querySelector('[data-testid$="-stats"]')?.getBoundingClientRect()
            return { width: bounds.width, height: bounds.height, count: links.length,
              more: row.querySelector('[data-testid="content-card-tags-more"]')?.textContent?.trim(),
              overflow: row.scrollWidth > row.clientWidth + 1,
              metaOverflow: meta.scrollWidth > meta.clientWidth + 1,
              statsRightGap: stats ? metaBounds.right - stats.right : 0,
              linksFit: controls.every(link => {
                const rect = link.getBoundingClientRect()
                return rect.left >= bounds.left && rect.right <= bounds.right + 1 && rect.top >= bounds.top && rect.bottom <= bounds.bottom + 1
              }) }
          })
          expect(geometry.count).toBe(geometry.width >= 336 ? 4 : geometry.width >= 256 ? 3 : geometry.width >= 176 ? 2 : 1)
          expect(geometry.more).toBe(`+${6 - geometry.count}`)
          expect(geometry.height).toBeGreaterThanOrEqual(24)
          expect(geometry.overflow).toBe(false)
          expect(geometry.metaOverflow).toBe(false)
          expect(Math.abs(geometry.statsRightGap)).toBeLessThan(1)
          expect(geometry.linksFit).toBe(true)
        }).toPass({ timeout: 5000 })
        expect(await card.locator('a a').count()).toBe(0)
      }
      await expect(feed.getByTestId('video-card').nth(1).getByTestId('content-card-tags')).toBeHidden()
      await expect(feed.getByTestId('gallery-card').getByTestId('content-card-tags')).toHaveCount(1)
      await page.screenshot({ path: info.outputPath(`card-tags-${width}-${theme}.png`) })
    }
  }
  const expanded = feed.getByTestId('video-card').first()
  await expanded.getByTestId('content-card-tags-more').click()
  await expect(expanded.getByTestId('content-card-tags')).toHaveAttribute('data-expanded', 'true')
  await expectTagsContained(expanded)
  await expectNoOverlaps(feed)
  await expanded.screenshot({ path: info.outputPath('home-tags-expanded-dark.png'), scale: 'css' })
  await expanded.getByTestId('content-card-tags-more').click()
  await expectNoOverlaps(feed)
})

async function expectNoOverlaps(feed: Locator, selector = '[data-masonry-cell]') {
  await expect.poll(() => feed.evaluate((element, cells) => {
    const bounds = [...element.querySelectorAll(cells)].map(cell => cell.getBoundingClientRect()).filter(rect => rect.width && rect.height)
    return bounds.some((a, index) => bounds.slice(index + 1).some(b => Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1
      && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1))
  }, selector)).toBe(false)
}

async function expectTagsContained(card: Locator) {
  expect(await card.evaluate(element => {
    const bounds = element.getBoundingClientRect()
    const row = element.querySelector('[data-testid="content-card-tags"]')!
    return row.scrollWidth <= row.clientWidth + 1 && [...row.querySelectorAll('a, button')].every(link => {
      const rect = link.getBoundingClientRect()
      return rect.left >= bounds.left && rect.right <= bounds.right + 1 && rect.top >= bounds.top && rect.bottom <= bounds.bottom + 1
        && link.scrollWidth <= link.clientWidth + 1
    })
  })).toBe(true)
}

test('tags expand inside masonry cards, reflow neighbours and support collapsing and navigation', async ({ page }, info) => {
  await mockContent(page)
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 320 : 1440, height: 900 })
  await page.goto('/search?q=card-tags')
  for (const kind of kinds) {
    const feed = page.getByTestId('search-content-feed')
    const card = feed.getByTestId(kind.card).first()
    const more = card.getByTestId('content-card-tags-more')
    await more.scrollIntoViewIfNeeded()
    expect(await card.getByTestId('content-card-tags').locator('a').evaluateAll(links => links
      .filter(link => ['冒险', '奇幻', '友情'].includes(link.textContent?.trim() ?? ''))
      .every(link => {
        const label = link.querySelector('span')!
        return label.scrollWidth <= label.clientWidth + 1
      }))).toBe(true)
    const before = await card.boundingBox()
    await more.focus()
    await more.press('Enter')
    const row = card.getByTestId('content-card-tags')
    await expect(row).toHaveAttribute('data-expanded', 'true')
    await expect(row.locator('a')).toHaveCount(6)
    await expect(page.getByTestId('content-card-tags-panel')).toHaveCount(0)
    await expect.poll(async () => (await card.boundingBox())!.height).toBeGreaterThan(before!.height)
    await expectTagsContained(card)
    await expectNoOverlaps(feed)
    await card.screenshot({ path: info.outputPath(`all-tags-${kind.type}.png`), scale: 'css' })
    await page.keyboard.press('Escape')
    await expect(row).toHaveAttribute('data-expanded', 'false')
    await expect(more).toBeFocused()
    await expect.poll(async () => Math.abs((await card.boundingBox())!.height - before!.height)).toBeLessThan(1)
    await expectNoOverlaps(feed)
    await more.click()
    const hiddenTag = items[0]!.tags.at(-1)!
    await row.getByRole('link', { name: `浏览标签「${hiddenTag}」` }).click()
    await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === hiddenTag)
    await page.goto('/search?q=card-tags')
  }
})

for (const kind of kinds) {
  test(`${kind.type} section grid grows for inline tags and retains responsive columns`, async ({ page }, info) => {
    await mockContent(page)
    const widths = info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]
    await page.goto('/auth/login')
    await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
    const sidebar = page.getByTestId('desktop-sidebar-region')
    if (await sidebar.isVisible()) await sidebar.locator(`[data-nav-key="${kind.route}"]`).click()
    else {
      await page.getByTestId('topbar-mobile-menu').click()
      await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${kind.route}"]`).click()
    }
    const grid = page.getByTestId('content-discovery-grid')
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 })
      const visibleCards = grid.getByTestId(kind.card).filter({ visible: true })
      const card = visibleCards.first()
      const media = card.locator('[data-testid$="-thumb"], [data-testid="music-mini-card-cover"], [data-testid="literature-book-card-cover"]').first()
      const more = card.getByTestId('content-card-tags-more')
      await more.scrollIntoViewIfNeeded()
      const before = await media.boundingBox()
      const cols = await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length)
      const panelWidth = await grid.evaluate(element => element.clientWidth)
      const expectedCols = panelWidth >= 1464 ? 5 : panelWidth >= 1168 ? 4 : panelWidth >= 872 ? 3 : panelWidth >= 304 ? 2 : 1
      expect(cols).toBe(expectedCols)
      const measureGridCards = () => grid.evaluate((gridEl, cardTestId) => {
        const gridTop = gridEl.getBoundingClientRect().top
        return [...gridEl.querySelectorAll<HTMLElement>(`[data-testid="${cardTestId}"]`)]
          .filter(el => el.offsetParent !== null)
          .map(el => {
            const r = el.getBoundingClientRect()
            return { top: r.top - gridTop, left: r.left, height: r.height }
          })
      }, kind.card)
      const beforeBoxes = await measureGridCards()
      await more.click()
      await expect(more).toHaveAttribute('aria-expanded', 'true')
      await expect(card.getByTestId('content-card-tags').locator('a')).toHaveCount(6)
      await expectTagsContained(card)
      expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await expectNoOverlaps(grid, ':scope > [data-testid="mixed-content-card"]')
      expect((await media.boundingBox())!.height).toBeCloseTo(before!.height, 0)
      expect(await grid.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      const afterBoxes = await measureGridCards()
      const delta = afterBoxes[0]!.height - beforeBoxes[0]!.height
      expect(delta).toBeGreaterThan(20)
      for (let c = 1; c < Math.min(cols, afterBoxes.length); c++) {
        expect(Math.abs(afterBoxes[c]!.height - beforeBoxes[c]!.height)).toBeLessThan(1)
        expect(Math.abs(afterBoxes[c]!.top - beforeBoxes[c]!.top)).toBeLessThan(1)
      }
      if (afterBoxes.length > cols) {
        expect(Math.abs((afterBoxes[cols]!.top - beforeBoxes[cols]!.top) - delta)).toBeLessThan(1.5)
        for (let i = cols + 1; i < Math.min(cols * 2, afterBoxes.length); i++) {
          expect(Math.abs(afterBoxes[i]!.top - beforeBoxes[i]!.top)).toBeLessThan(1.5)
        }
      }
      await card.screenshot({ path: info.outputPath(`${kind.type}-grid-expanded-${width}.png`), scale: 'css' })
      if (kind.type === 'VIDEO') await page.screenshot({ path: info.outputPath(`video-responsive-columns-${width}.png`), scale: 'css' })
      await more.click()
      await expect(more).toHaveAttribute('aria-expanded', 'false')
      await expectNoOverlaps(grid, ':scope > [data-testid="mixed-content-card"]')
      if (afterBoxes.length > cols) {
        const collapsedBoxes = await measureGridCards()
        expect(Math.abs(collapsedBoxes[cols]!.top - beforeBoxes[cols]!.top)).toBeLessThan(1.5)
      }
    }
  })
}

test('mobile video skeleton and loaded cards both use one column without overflowing', async ({ page }, info) => {
  await mockContent(page)
  await page.setViewportSize({ width: 320, height: 900 })
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const videos = Array.from({ length: 8 }, (_, index) => ({ ...items[0]!, id: String(983000 + index) }))
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, async route => {
    await gate
    return fulfill(route, { items: videos, hasMore: false, nextCursor: null, size: 8, seed: 1, personalized: false })
  })
  try {
    await page.goto('/auth/login')
    await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="video"]').click()
    const skeleton = page.getByTestId('content-discovery-skeleton')
    await expect(skeleton).toBeVisible()
    expect(await skeleton.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(1)
    expect(await skeleton.getByTestId('video-card-skeleton').evaluateAll(cards => cards.every(card => card.scrollWidth <= card.clientWidth + 1))).toBe(true)
  } finally { release() }
  const grid = page.getByTestId('content-discovery-grid')
  await expect(grid.getByTestId('video-card')).toHaveCount(8)
  expect(await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(1)
  const first = grid.getByTestId('video-card').first()
  await first.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('video-mobile-one-column.png'), scale: 'css' })

  await page.setViewportSize({ width: 390, height: 900 })
  await expect.poll(() => grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(2)
  expect(await grid.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('video-mobile-two-columns.png'), scale: 'css' })
})

test('recommendation feedback covers tag links and only work navigation records an open', async ({ page }) => {
  await mockContent(page, true)
  const clicks: Array<{ batchId: string, articleIds: string[] }> = []
  await page.route('**/api/v1/recommendations/exposures', route => {
    const report = route.request().postDataJSON()
    if (report.clicked) clicks.push({ batchId: report.batchId, articleIds: report.articleIds })
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/v1/recommendations/targets/*', route => fulfill(route, { articleId: items[0]!.id, author: null, tags: [] }))
  await page.route('**/api/v1/recommendations/feedback/articles/*', route => route.fulfill({ status: 204 }))
  await signInRecommendationViewer(page, '/')
  const card = page.getByTestId('content-feedback-card').filter({ has: page.getByTestId('video-card-link') }).first()
  const menu = card.getByTestId(`recommended-card-menu-${items[0]!.id}`)
  await menu.focus()
  await menu.click()
  await page.getByTestId(`recommended-card-menu-${items[0]!.id}-item-article:${items[0]!.id}`).click()
  const dismissed = page.getByTestId(`recommended-card-dismissed-${items[0]!.id}`)
  await expect(dismissed).toBeVisible()
  await expect(card.getByTestId('content-feedback-body')).toHaveAttribute('inert', '')
  await dismissed.scrollIntoViewIfNeeded()
  expect(await card.getByTestId('content-card-tags').locator('a').first().evaluate(element => {
    const bounds = element.getBoundingClientRect()
    return Boolean(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest('[data-testid^="recommended-card-dismissed-"]'))
  })).toBe(true)
  await page.getByTestId(`recommended-card-undo-${items[0]!.id}`).click()
  await expect(dismissed).toHaveCount(0)
  await card.getByTestId('content-card-tags').locator('a').first().click()
  await expect(page.getByTestId('search-tag-filter')).toContainText(tag)
  expect(clicks).toEqual([])
  await navigateHome(page)
  await page.getByTestId('home-card-waterfall-recommended').getByTestId('video-card-link').first().click({ position: { x: 32, y: 32 } })
  await expect.poll(() => clicks).toEqual([{ batchId, articleIds: [items[0]!.id] }])
})
