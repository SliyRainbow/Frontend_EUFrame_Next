import { expect, test, type Page, type Route } from '@playwright/test'
import type { ApiContentArticleDetail } from '../../app/features/content/api/content-article'
import type { GalleryDetailDTO } from '../../app/features/content/model/gallery-detail'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })
const articleId = '984950'
const date = '2026-11-19T00:00:00Z'
const dimensions = [[800, 600], [600, 800], [800, 450], [600, 600], [400, 1000], [800, 600]] as const
const displayDimensions = (index: number) => index === 2 ? [240, 240] as const : dimensions[index % dimensions.length]!
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

function article(layoutStyle: GalleryDetailDTO['layoutStyle'], count = 8): ApiContentArticleDetail {
  return {
    id: articleId, authorId: '42', type: 'GALLERY', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL', slug: null,
    title: '晨光图集：旅途里的风景', summary: '记录清晨的天空与远方的山丘。', bodyHtml: '<p>与朋友一起发现沿途的风景。</p>',
    version: 1, publishedAt: date, updatedAt: date, tags: ['风景'], taxonomy: [],
    cover: { id: '984951', url: '/gallery-loading-cover.svg', mimeType: 'image/svg+xml', byteSize: 500, durationMs: null, width: 800, height: 600 },
    author: { id: '42', displayName: '图集发布者', avatarUrl: null }, stats: { views: 1280, likes: 36, comments: 0, favorites: 12 },
    content: { kind: 'GALLERY', layoutStyle, images: Array.from({ length: count }, (_, index) => {
      const [width, height] = dimensions[index % dimensions.length]!
      return { id: String(985000 + index), position: index, title: `风景 ${index + 1}`, caption: '', altText: `晨光风景 ${index + 1}`,
        thumbnail: index === 2 ? { id: '987002', url: '/gallery-loading-image-2-thumb.svg', mimeType: 'image/svg+xml', byteSize: 250, durationMs: null, width: 240, height: 240 } : null,
        source: { id: String(986000 + index), url: `/gallery-loading-image-${index}.svg`, mimeType: 'image/svg+xml', byteSize: 500, durationMs: null,
          width: index % 2 ? null : width, height: index % 2 ? null : height } }
    }) }
  }
}

async function openGallery(page: Page, detail: ApiContentArticleDetail, options: {
  gate?: Promise<void>
  delay?: (index: number, attempt: number) => boolean
  fail?: (index: number, attempt: number) => boolean
} = {}) {
  const requests = new Map<number, number>()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => fulfill(route, { items: [{ ...detail, preview: { kind: 'GALLERY', layoutStyle: 'MASONRY', aspectRatio: '4:5' } }], nextCursor: null, hasMore: false, size: 20 }))
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route(`**/api/content/articles/${articleId}`, route => fulfill(route, detail))
  await page.route(`**/api/interaction/articles/${articleId}/comments?**`, route => fulfill(route, { items: [], nextCursor: null, hasMore: false, size: 20 }))
  await page.route(`**/api/interaction/articles/${articleId}/status`, route => fulfill(route, { liked: false }))
  await page.route(`**/api/collections/articles/${articleId}/status`, route => fulfill(route, { collected: false }))
  await page.route(`**/api/recommendations/related/${articleId}?**`, route => fulfill(route, []))
  await page.route('**/api/users/42', route => fulfill(route, { id: '42', nickname: '图集发布者', role: 'USER', level: 1 }))
  await page.route('**/gallery-loading-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#40545e"/></svg>' }))
  await page.route('**/gallery-loading-image-*.svg', async route => {
    const index = Number(route.request().url().match(/gallery-loading-image-(\d+)/)![1])
    const attempt = (requests.get(index) ?? 0) + 1
    requests.set(index, attempt)
    if (options.fail?.(index, attempt)) return route.fulfill({ status: 404, headers: { 'cache-control': 'no-store' }, body: '' })
    if (options.delay?.(index, attempt)) await options.gate
    const [width, height] = route.request().url().includes('-thumb.svg') ? displayDimensions(index) : dimensions[index % dimensions.length]!
    await route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${['#40545e', '#6f648c', '#486d59'][index % 3]}"/><circle cx="70%" cy="25%" r="15%" fill="#eddaa7"/></svg>` })
  })
  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="gallery"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="gallery"]').click()
  }
  await page.locator(`a[href="/gallery/${articleId}"]`).filter({ visible: true }).first().click()
  await expect(page.getByTestId('gallery-detail-title')).toHaveText(detail.title)
  return { requests, errors }
}

for (const layout of ['MASONRY', 'GRID'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${layout} reserves visible skeletons while subsequent images load slowly (${theme})`, async ({ page }, info) => {
      test.setTimeout(60_000)
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme })
      let release!: () => void
      const gate = new Promise<void>(resolve => { release = resolve })
      const { requests, errors } = await openGallery(page, article(layout), { gate, delay: index => index > 0 })
      const pictures = page.getByTestId('gallery-detail-image')
      const widths = info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]
      const knownSizes = new Map<string, { width: number; height: number }>()
      try {
        await expect(pictures.first().locator('img')).toHaveJSProperty('naturalWidth', 800)
        await expect(pictures.first().getByTestId('gallery-image-skeleton')).toHaveCount(0)
        await expect(page.getByTestId('gallery-image-skeleton')).toHaveCount(7)
        await expect(page.getByTestId('gallery-image-count')).toHaveCount(0)
        await expect(page.getByTestId('gallery-detail-metadata').locator(':scope > *')).toHaveText(['GALLERY', '2026/11/19', '1280', '36'])
        for (const width of widths) {
          await page.setViewportSize({ width, height: 1000 })
          await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
          for (let index = 0; index < 8; index++) {
            const frame = (await pictures.nth(index).getByTestId('gallery-image-frame').boundingBox())!
            expect(frame.width).toBeGreaterThan(0)
            expect(frame.height).toBeGreaterThan(0)
            const [imageWidth, imageHeight] = displayDimensions(index)
            expect(frame.width / frame.height).toBeCloseTo(index % 2 ? 1 : imageWidth / imageHeight, 1)
            if (index % 2 === 0) knownSizes.set(`${width}:${index}`, frame)
            if (index > 0) {
              const skeleton = (await pictures.nth(index).getByTestId('gallery-image-skeleton').boundingBox())!
              expect(skeleton.height).toBeCloseTo(frame.height, 0)
            }
          }
          expect(await page.getByTestId('gallery-detail-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
          await page.screenshot({ path: info.outputPath(`loading-${width}.png`), scale: 'css', animations: 'disabled' })
        }
      } finally { release() }
      for (let index = 0; index < 8; index++) {
        await pictures.nth(index).scrollIntoViewIfNeeded()
        await expect(pictures.nth(index).locator('img')).toHaveJSProperty('naturalWidth', displayDimensions(index)[0])
      }
      await expect(page.getByTestId('gallery-image-skeleton')).toHaveCount(0)
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
        for (let index = 0; index < 8; index += 2) {
          const frame = (await pictures.nth(index).getByTestId('gallery-image-frame').boundingBox())!
          expect(frame.height).toBeCloseTo(knownSizes.get(`${width}:${index}`)!.height, 0)
        }
        await page.screenshot({ path: info.outputPath(`loaded-${width}.png`), scale: 'css', animations: 'disabled' })
      }
      expect([...requests.values()]).toEqual(Array(8).fill(1))
      expect(errors).toEqual([])
    })
  }
}

test('large galleries defer images beyond the first 24 until requested', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const { requests } = await openGallery(page, article('MASONRY', 30), { gate, delay: index => index > 0 })
  try {
    await expect(page.getByTestId('gallery-detail-image')).toHaveCount(24)
    await expect(page.getByTestId('gallery-load-more-images')).toHaveText('继续浏览剩余 6 张')
    expect([...requests.keys()].every(index => index < 24)).toBe(true)
    await page.getByTestId('gallery-load-more-images').click()
    await expect(page.getByTestId('gallery-detail-image')).toHaveCount(30)
    await expect(page.getByTestId('gallery-load-more-images')).toHaveCount(0)
    await expect(page.getByTestId('gallery-detail-image').last().getByTestId('gallery-image-skeleton')).toHaveCount(1)
  } finally { release() }
  await expect(page.getByTestId('gallery-detail-image').last().locator('img')).toHaveJSProperty('naturalWidth', dimensions[29 % dimensions.length]![0])
})

test('failed images retry in place while loaded neighbors remain available', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const { requests, errors } = await openGallery(page, article('GRID', 3), { gate, delay: (index, attempt) => index === 1 && attempt > 1, fail: (index, attempt) => index === 1 && attempt === 1 })
  const failed = page.getByTestId('gallery-detail-image').nth(1)
  try {
    await expect(failed.getByTestId('load-error-state')).toContainText('图片加载失败')
    await failed.getByTestId('gallery-image-retry-1').click()
    await expect(failed.getByTestId('gallery-image-skeleton')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByTestId('gallery-detail-image').first().locator('img')).toHaveJSProperty('naturalWidth', 800)
  } finally { release() }
  await expect(failed.locator('img')).toHaveJSProperty('naturalWidth', 600)
  await expect(failed.getByTestId('load-error-state')).toHaveCount(0)
  expect(requests.get(1)).toBe(2)
  expect(errors).toEqual([])
})

test('slideshow galleries advertise all images and open the complete lightbox', async ({ page }) => {
  await openGallery(page, article('SLIDESHOW', 3))
  await expect(page.getByTestId('gallery-detail-image')).toHaveCount(1)
  await expect(page.getByTestId('gallery-view-all-images')).toHaveText('查看全部 3 张图片')
  await page.getByTestId('gallery-view-all-images').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '下一张', exact: true }).click()
  await expect(dialog.getByRole('img')).toHaveAttribute('src', '/gallery-loading-image-1.svg')
  await expect(dialog.getByRole('img')).toHaveJSProperty('naturalWidth', 600)
})

test('lightbox filmstrip dock hugs thumbnail content and keeps tall artworks unobstructed', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openGallery(page, article('GRID', 5))
  const thirdCard = page.getByTestId('gallery-detail-image').nth(2)
  await thirdCard.scrollIntoViewIfNeeded()
  await expect(thirdCard.locator('img')).toHaveJSProperty('naturalWidth', 240)
  await thirdCard.click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const toggle = dialog.getByTestId('image-lightbox-toggle')
  await expect(toggle).toContainText('3 / 5')
  await toggle.click()

  const dock = dialog.getByTestId('image-lightbox-dock')
  await expect(dock).toBeVisible()
  const dockBounds = (await dock.boundingBox())!
  const mainImageBounds = (await dialog.locator('.image-lightbox__image').boundingBox())!
  const toggleBounds = (await toggle.boundingBox())!
  expect(dockBounds.width).toBeLessThan(420)
  expect(mainImageBounds.y + mainImageBounds.height).toBeLessThanOrEqual(toggleBounds.y)
  await page.screenshot({ path: info.outputPath('lightbox-filmstrip-5-1440.png'), scale: 'css', animations: 'disabled' })
})

test('lightbox filmstrip virtualizes large galleries and centers the active thumbnail', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openGallery(page, article('SLIDESHOW', 40))
  await page.getByTestId('gallery-view-all-images').click()

  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('image-lightbox-toggle').click()
  const strip = dialog.getByTestId('image-lightbox-strip')
  await expect(strip).toBeVisible()

  for (let step = 0; step < 18; step++) {
    await page.keyboard.press('ArrowRight')
  }
  await expect(dialog.getByTestId('image-lightbox-toggle')).toContainText('19 / 40')
  const renderedButtons = await strip.locator('button.image-lightbox__thumb').count()
  expect(renderedButtons).toBeLessThan(40)
  const activeThumb = strip.locator('button.image-lightbox__thumb[aria-pressed="true"]')
  await expect(activeThumb).toBeVisible()
  const stripBounds = (await strip.boundingBox())!
  const activeBounds = (await activeThumb.boundingBox())!
  const stripCenter = stripBounds.x + stripBounds.width / 2
  const activeCenter = activeBounds.x + activeBounds.width / 2
  expect(Math.abs(activeCenter - stripCenter)).toBeLessThan(40)
  await page.screenshot({ path: info.outputPath('lightbox-filmstrip-40-1440.png'), scale: 'css', animations: 'disabled' })
})
