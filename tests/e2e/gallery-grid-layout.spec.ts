import { expect, test, type Locator } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const dimensions = [[600, 800], [800, 450], [600, 600], [400, 1000]] as const
const items = Array.from({ length: 8 }, (_, index) => {
  const [width, height] = dimensions[index % dimensions.length]!
  return { id: String(997000 + index), authorId: '42', type: 'GALLERY', title: `画集 ${index + 1} · 光与城市`,
    summary: '这组插画记录了从清晨到夜晚的城市风景，呈现街道、建筑与行人之间的关系。',
    cover: { id: String(index + 1), url: `/gallery-grid-${index % 4}.svg`, width, height },
    author: { id: '42', displayName: '插画作者', avatarUrl: null },
    stats: { views: 159, likes: 3, comments: 0, favorites: 0 },
    publishedAt: '2026-11-16T00:00:00Z', tags: ['风景', '插画', '水彩', '城市', '旅行'],
    preview: { kind: 'GALLERY', layoutStyle: 'MASONRY', aspectRatio: '4:5' } }
})

async function checkColumns(grid: Locator, columns: number, cards = false) {
  expect(await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(columns)
  const geometry = await grid.evaluate((element, withCards) => {
    const children = [...element.children].map(child => child.getBoundingClientRect())
    return { overflow: element.scrollWidth > element.clientWidth + 1,
      columns: new Set(children.map(child => Math.round(child.left))).size,
      imageOnly: !withCards || [...element.querySelectorAll('[data-testid="gallery-card"]')].every(card => {
        const media = card.querySelector('[data-testid="gallery-card-media"]')!
        return Math.abs(card.getBoundingClientRect().height - media.getBoundingClientRect().height) < 1
      }) }
  }, cards)
  expect(geometry).toEqual({ overflow: false, columns, imageOnly: true })
}

test('gallery skeleton, exploration and search share responsive columns from narrow to wide screens', async ({ page }, info) => {
  const runtimeErrors: string[] = []
  page.on('pageerror', error => runtimeErrors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && /\[vite\]|postcss|Failed to fetch dynamically imported module/.test(message.text())) runtimeErrors.push(message.text())
  })
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).pathname.startsWith('/_nuxt/')) runtimeErrors.push(`${response.status()} ${new URL(response.url()).pathname}`)
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  const feed = { items, nextCursor: null, hasMore: false, size: 24, personalized: false, seed: 1 }
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/content/feed**', route => route.fulfill(fulfill(feed)))
  await page.route(/\/api\/recommendations(?:\?.*)?$/, async route => { await gate; await route.fulfill(fulfill(feed)) })
  await page.route('**/api/content/taxonomy**', route => route.fulfill(fulfill({ dimensions: [] })))
  await page.route('**/gallery-grid-*.svg', route => {
    const index = Number(route.request().url().match(/-(\d+)\.svg/)![1])
    const [width, height] = dimensions[index]!
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice"><rect width="800" height="600" fill="#746186"/><circle cx="560" cy="160" r="100" fill="#eee0f6"/><path d="M0 500L230 240 420 470 610 310 800 540V600H0Z" fill="#b797ce"/></svg>` })
  })
  await page.route('**/api/search/result?**', route => route.fulfill(fulfill({
    content: items.map(item => ({ ...item, coverUrl: item.cover.url, coverWidth: item.cover.width, coverHeight: item.cover.height,
      authorNickname: item.author.displayName, authorAvatar: null, viewCount: item.stats.views, likeCount: item.stats.likes,
      createdAt: item.publishedAt, updatedAt: item.publishedAt, rating: 'GENERAL' })),
    totalElements: items.length, totalPages: 1, number: 0, size: 20, first: true, last: true
  })))
  const mobile = info.project.name.includes('mobile')
  const sizes = mobile ? [[320, 1], [412, 2]] : [[768, 2], [1024, 2], [1440, 3], [1920, 5]]
  try {
    await gotoWithLoginDialog(page)
    await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
    const sidebar = page.getByTestId('desktop-sidebar-region')
    if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="gallery"]').click()
    else {
      await page.getByTestId('topbar-mobile-menu').click()
      await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="gallery"]').click()
    }
    const skeleton = page.getByTestId('content-discovery-skeleton')
    await expect(skeleton).toBeVisible()
    for (const [width, columns] of sizes) {
      await page.setViewportSize({ width: width!, height: 1000 })
      await checkColumns(skeleton, columns!)
    }
  } finally { release() }

  const grid = page.getByTestId('content-discovery-grid')
  await expect(grid.getByTestId('gallery-card')).toHaveCount(8)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const [width, columns] of sizes) {
      await page.setViewportSize({ width: width!, height: 1000 })
      await checkColumns(grid, columns!, true)
      await grid.getByTestId('gallery-card').first().scrollIntoViewIfNeeded()
      if (width === 412 || width === 1440 || width === 1920) await page.screenshot({ path: info.outputPath(`gallery-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
  await page.goto('/search?q=gallery-layout&tab=gallery')
  const search = page.getByTestId('search-gallery-list')
  await expect(search.getByTestId('gallery-card')).toHaveCount(8)
  for (const [width, columns] of sizes) {
    await page.setViewportSize({ width: width!, height: 1000 })
    await checkColumns(search, columns!, true)
  }
  expect(runtimeErrors).toEqual([])
})
