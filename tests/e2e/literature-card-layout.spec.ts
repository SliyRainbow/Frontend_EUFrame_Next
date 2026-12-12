import { expect, test, type Locator, type Page, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })

const cover = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#65577d"/><circle cx="205" cy="110" r="52" fill="#eedbb0"/><path d="M0 330L140 185L300 340V400H0" fill="#9f8cb3"/></svg>'
const books = Array.from({ length: 8 }, (_, i) => ({
  id: String(981000 + i), authorId: '42', type: 'LITERATURE',
  title: i === 1 ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZWithoutSpaces' : '【长篇·翻译】在月光之外，写给未来的一封很长很长的信',
  summary: i % 2 ? '这一段介绍也比较长，用来确认简介能够在不同宽度的卡片中正确省略。' : '',
  cover: i === 2 ? null : { id: '1', url: '/literature-cover.svg', width: 300, height: 400 },
  author: { id: '42', displayName: '名字比较长的小说作者', avatarUrl: i % 2 ? null : '/literature-avatar.svg' },
  stats: { views: 113, likes: 12, comments: 0, favorites: 0 },
  publishedAt: '2026-11-09T00:00:00Z', tags: i === 1 ? ['一个非常非常长的题材标签', '2026', 'MLP'] : ['MLP', 'OC', '人类'],
  preview: { kind: 'LITERATURE', wordCount: i % 2 ? 315 : 7166, readingMinutes: i % 2 ? 1 : 15 }
}))
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

async function navigate(page: Page, key: string) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${key}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${key}"]`).click()
  }
}

async function checkCard(card: Locator) {
  const geometry = await card.evaluate(element => {
    const cover = element.querySelector<HTMLElement>('[data-testid="literature-book-card-cover"]')!.getBoundingClientRect()
    const title = element.querySelector<HTMLElement>('[data-testid="literature-book-card-title"]')!.getBoundingClientRect()
    const bounds = element.getBoundingClientRect()
    const meta = element.querySelector<HTMLElement>('[data-testid="literature-book-card-meta"]')!.getBoundingClientRect()
    const author = element.querySelector<HTMLElement>('[data-testid="literature-book-card-author"]')!.getBoundingClientRect()
    const nickname = element.querySelector<HTMLElement>('[data-testid="literature-book-card-author-name"]')!
    const avatar = element.querySelector<HTMLElement>('[data-testid="literature-book-card-avatar"], [data-testid="literature-book-card-avatar-fallback"]')!.getBoundingClientRect()
    const stats = element.querySelector<HTMLElement>('[data-testid="literature-book-card-stats"]')!.getBoundingClientRect()
    const image = element.querySelector<HTMLImageElement>('[data-testid="literature-book-card-cover"] img')
    const imageStyle = image ? getComputedStyle(image) : null
    const regions = [...element.querySelectorAll<HTMLElement>('[data-testid="literature-book-card-facts"], [data-testid="literature-book-card-meta"], [data-testid="content-card-tags"]')]
    return { narrow: bounds.width < 312, compact: element.clientWidth <= 232, stacked: title.top >= cover.bottom, beside: title.left >= cover.right,
      titleWidth: title.width, coverWidth: cover.width, coverHeight: cover.height, overflow: element.scrollWidth > element.clientWidth + 1,
      regionOverflow: regions.some(region => region.scrollWidth > region.clientWidth + 1),
      statsRightGap: meta.right - stats.right, authorLeftGap: author.left - meta.left,
      sameMetaRow: Math.abs((author.top + author.bottom) / 2 - (stats.top + stats.bottom) / 2) < 1,
      metaWidth: meta.width, nicknameVisible: nickname.getBoundingClientRect().width > 0,
      avatarWidth: avatar.width, authorStatsGap: stats.left - author.right,
      coverFit: imageStyle?.objectFit,
      coverFilled: !imageStyle || (Math.abs(Number.parseFloat(imageStyle.width) - cover.width) < 1 && Math.abs(Number.parseFloat(imageStyle.height) - cover.height) < 1),
      titleHeight: title.height, lineHeight: Number.parseFloat(getComputedStyle(element.querySelector('h3')!).lineHeight) }
  })
  expect(geometry.overflow).toBe(false)
  expect(geometry.regionOverflow).toBe(false)
  expect(Math.abs(geometry.statsRightGap)).toBeLessThan(1)
  expect(Math.abs(geometry.authorLeftGap)).toBeLessThan(1)
  expect(geometry.sameMetaRow).toBe(true)
  expect(geometry.avatarWidth).toBe(geometry.compact ? 16 : 20)
  expect(geometry.authorStatsGap).toBeGreaterThanOrEqual(geometry.compact ? 4 : 5)
  expect(geometry.nicknameVisible).toBe(true)
  if (geometry.coverFit) expect(geometry.coverFit).toBe('cover')
  expect(geometry.coverFilled).toBe(true)
  expect(geometry.narrow ? geometry.stacked : geometry.beside).toBe(true)
  expect(geometry.titleWidth).toBeGreaterThan(100)
  if (geometry.compact) {
    // 移动端双列恢复完整 3:4 竖版书封比例（不再裁成 4:3 横框）
    expect(geometry.coverHeight).toBeGreaterThan(geometry.coverWidth * 1.2)
    expect(geometry.coverHeight).toBeLessThanOrEqual(320)
  } else if (geometry.narrow) {
    expect(geometry.coverHeight).toBeLessThanOrEqual(260)
  } else {
    expect(geometry.coverHeight).toBeLessThanOrEqual(161)
  }
  expect(geometry.titleHeight).toBeLessThanOrEqual(geometry.lineHeight * 2 + 1)
}

test('literature cards adapt to narrow home columns and wider category lists', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const feed = { items: books, nextCursor: null, hasMore: false, size: 20 }
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, route => fulfill(route, { ...feed, seed: 1, personalized: true,
    reasons: books.map(book => ({ articleId: book.id, channel: 'INTEREST', subject: '日常' })) }))
  await page.route('**/api/v1/recommendations/targets/*', route => fulfill(route, { articleId: books[0]!.id, author: null, tags: [] }))
  await page.route('**/api/v1/content/feed**', route => fulfill(route, feed))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/literature-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: cover }))
  await page.route('**/literature-avatar.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: cover }))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await navigate(page, 'home')
  const waterfall = page.getByTestId('home-card-waterfall-recommended')
  await expect(waterfall).toHaveAttribute('data-layout-ready', 'true')
  await expect(waterfall.getByTestId('literature-book-card')).toHaveCount(8)
  const widths = info.project.name.includes('mobile') ? [500, 412, 360, 320] : [1440, 900]
  for (const width of widths) {
    await page.emulateMedia({ colorScheme: width === 500 ? 'dark' : 'light' })
    await page.setViewportSize({ width, height: 950 })
    await expect.poll(() => waterfall.evaluate(element => element.clientWidth)).toBeGreaterThan(200)
    for (const card of await waterfall.getByTestId('literature-book-card').all()) await checkCard(card)
    const first = waterfall.getByTestId('content-feedback-card').first()
    await first.scrollIntoViewIfNeeded()
    await first.screenshot({ path: info.outputPath(`literature-card-${width}.png`), scale: 'css' })
    const overlaps = await waterfall.evaluate(element => {
      const bounds = [...element.querySelectorAll('[data-masonry-cell]')].map(cell => cell.getBoundingClientRect())
      return bounds.some((a, i) => bounds.slice(i + 1).some(b => Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1))
    })
    expect(overlaps).toBe(false)
  }
  await navigate(page, 'literature')
  const list = page.getByTestId('content-discovery-grid')
  await expect(list.getByTestId('literature-book-card')).toHaveCount(8)
  for (const card of await list.getByTestId('literature-book-card').all()) await checkCard(card)
  await list.getByTestId('literature-book-card').first().screenshot({ path: info.outputPath('literature-category-card.png'), scale: 'css' })
})
