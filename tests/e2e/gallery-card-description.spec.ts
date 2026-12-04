import { expect, test, type Page } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const summary = '这组作品记录了从清晨到夜晚的城市风景，用插画呈现街道、建筑与行人之间的关系。不同光线下，同一座城市展现出截然不同的面貌。最后一幅是雨后的车站。'
const tags = ['C++ & MLP', '城市风景', '插画', '水彩', '很长的标签WithoutSpaces', '旅行']
const items = [[600, 800], [900, 500], [600, 600], [600, 800]].map(([width, height], index) => ({
  id: String(996000 + index), authorId: '42', type: 'GALLERY',
  title: '城市漫游：从晨光到夜色的插画记录', summary: index >= 2 ? '' : summary,
  cover: { id: String(index + 1), url: `/gallery-description-${index}.svg`, width, height },
  author: { id: '42', displayName: '插画作者', avatarUrl: null },
  stats: { views: 159, likes: 3, comments: 0, favorites: 0 },
  publishedAt: '2026-11-16T00:00:00Z', tags: index === 3 ? [] : tags,
  preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '4:5' }
}))

async function openGallery(page: Page) {
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  const feed = { items, nextCursor: null, hasMore: false, size: 24, seed: 1, personalized: false }
  await page.route('**/api/content/feed**', route => route.fulfill(fulfill(feed)))
  await page.route(/\/api\/recommendations(?:\?.*)?$/, route => route.fulfill(fulfill(feed)))
  await page.route('**/api/content/taxonomy**', route => route.fulfill(fulfill({ dimensions: [] })))
  await page.route('**/gallery-description-*.svg', route => {
    const index = Number(route.request().url().match(/-(\d+)\.svg/)![1])
    const cover = items[index]!.cover
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${cover.width}" height="${cover.height}" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice"><rect width="800" height="600" fill="#746186"/><circle cx="560" cy="160" r="100" fill="#eee0f6"/><path d="M0 500L230 240 420 470 610 310 800 540V600H0Z" fill="#b797ce"/></svg>` })
  })
  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="gallery"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="gallery"]').click()
  }
  await expect(page.getByTestId('content-discovery-grid').getByTestId('gallery-card')).toHaveCount(4)
}

test('gallery details are visible on mobile and tags wrap without a nested scroll region', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openGallery(page)
  const grid = page.getByTestId('content-discovery-grid')
  const cards = grid.getByTestId('gallery-card')
  const mobile = info.project.name.includes('mobile')
  expect(await grid.locator('a button, button a, a a').count()).toBe(0)
  await expect(cards.nth(3).getByTestId('gallery-card-description')).toHaveCount(0)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of mobile ? [320, 412] : [1024, 1920]) {
      await page.setViewportSize({ width, height: 1100 })
      for (const index of [0, 1]) {
        const card = cards.nth(index)
        await card.scrollIntoViewIfNeeded()
        if (!mobile) await card.hover()
        const preview = card.getByTestId('gallery-card-description')
        await expect(preview).toBeVisible()
        await expect(preview.getByTestId('gallery-card-summary')).toHaveText(summary)
        const more = card.getByTestId('content-card-tags-more')
        await more.click()
        await expect(card.getByTestId('content-card-tags')).toHaveAttribute('data-expanded', 'true')
        await expect(card.getByTestId('content-card-tags').locator('a')).toHaveCount(tags.length)
        const geometry = await card.evaluate(element => {
          const box = element.getBoundingClientRect()
          const media = element.querySelector('[data-testid="gallery-card-media"]')!.getBoundingClientRect()
          const panel = element.querySelector('[data-testid="gallery-card-description"]')!
          const row = element.querySelector('[data-testid="content-card-tags"]')!
          return {
            imageFillsCard: Math.abs(media.height - box.height) < 1,
            fits: [...row.querySelectorAll('a, button')].every(node => {
              const bounds = node.getBoundingClientRect()
              return bounds.left >= box.left && bounds.right <= box.right + 1 && bounds.top >= box.top && bounds.bottom <= box.bottom + 1
                && node.scrollWidth <= node.clientWidth + 1
            }),
            nestedScroll: panel.scrollHeight > panel.clientHeight + 1,
            overflow: element.scrollWidth > element.clientWidth + 1
          }
        })
        expect(geometry).toEqual({ imageFillsCard: true, fits: true, nestedScroll: false, overflow: false })
        await page.screenshot({ path: info.outputPath(`gallery-tags-${index}-${width}-${theme}.png`), animations: 'disabled' })
        await more.press('Escape')
        await expect(more).toBeFocused()
        await expect(card.getByTestId('content-card-tags')).toHaveAttribute('data-expanded', 'false')
      }
    }
  }
  await cards.first().getByTestId('gallery-card-link').click({ position: { x: 16, y: 16 } })
  await expect(page).toHaveURL(/\/gallery\/996000$/)
})

test('gallery tags navigate to exact searches without opening the work', async ({ page }, info) => {
  await openGallery(page)
  const first = page.getByTestId('content-discovery-grid').getByTestId('gallery-card').first()
  if (!info.project.name.includes('mobile')) await first.hover()
  const tag = first.getByTestId('content-card-tags').locator('a').first()
  expect(new URL((await tag.getAttribute('href'))!, 'http://localhost').searchParams.get('tag')).toBe(tags[0])
  await tag.click()
  await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === tags[0])
})

test('a gallery without a summary still exposes its tags', async ({ page }, info) => {
  await openGallery(page)
  const card = page.getByTestId('content-discovery-grid').getByTestId('gallery-card').nth(2)
  if (!info.project.name.includes('mobile')) await card.hover()
  await expect(card.getByTestId('gallery-card-summary')).toHaveCount(0)
  await expect(card.getByTestId('content-card-tags')).toBeVisible()
  await card.getByTestId('content-card-tags-more').click()
  await expect(card.getByTestId('content-card-tags').locator('a')).toHaveCount(tags.length)
})
