import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const categories = [
  { id: '10', parentId: null, slug: 'accessories', displayName: '饰品/挂件', description: null },
  { id: '14', parentId: null, slug: 'prints', displayName: '印刷品', description: null },
  { id: '18', parentId: null, slug: 'fashion-daily', displayName: '服装日用', description: null },
  { id: '19', parentId: null, slug: 'trendy-toys', displayName: '潮流玩具', description: null },
  { id: '24', parentId: null, slug: 'books-creative', displayName: '图书文创', description: null },
  { id: '29', parentId: null, slug: 'tickets', displayName: '票务抢购', description: null }
]
function product(index: number) {
  return { id: String(995100 + index), categoryId: categories[index % categories.length]!.id,
    title: ['FoE系列角色吧唧', 'FoE系列挂件', '【琴糖】光栅亚克力色纸', '【预售】辐射小马国 纪念手办模型'][index % 4],
    subtitle: index % 3 ? '收藏一份喜欢，留下自己的故事' : null, description: null,
    coverUrl: `/storefront-layout-${index}.svg`, imageUrls: [], attributes: [], listedAt: '2026-11-20T00:00:00Z',
    merchantId: '995200', merchantName: '夜流的小铺', merchantAvatarUrl: null, skuCount: index % 2 ? 7 : 1, skus: [],
    soldOut: index === 3, minPriceAmount: index < 2 ? null : '39.90', minPricePoints: index < 2 ? 1500 : null,
    originalAmount: null, originalPoints: index < 2 ? 3000 : null,
    productDiscount: index < 2 ? { name: '消费立减', rate: '0.50', endsAt: null } : null }
}
const products = Array.from({ length: 20 }, (_, index) => product(index))

async function background(page: Page) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, categories))
  await page.route('**/api/v1/commerce/storefront/discovery', route => fulfill(route, {
    arrivals: [products[4], products[5], products[6]],
    promotions: [...products.slice(0, 2), { ...products[2], productDiscount: { name: '消费立减', rate: '0.50', endsAt: null },
      minPriceAmount: null, minPricePoints: 499, originalAmount: null, originalPoints: 998 }],
    departments: categories.slice(0, 4).map((category, index) => ({ category, products: index === 3 ? [products[index + 4]] : [products[index + 4], products[index + 10]] }))
  }))
  await page.route('**/api/v1/commerce/storefront/products?**', (route) => {
    const query = new URL(route.request().url()).searchParams
    const list = query.has('categoryId') ? products.filter(product => product.categoryId === query.get('categoryId')) : products
    return fulfill(route, { content: list, totalElements: list.length, totalPages: 1, number: 0, size: 20 })
  })
  await page.route('**/storefront-layout-*.svg', (route) => {
    const index = Number(/storefront-layout-(\d+)/.exec(route.request().url())?.[1] ?? 0)
    const colors = ['#b4c9e0', '#dcc1c9', '#bfd4c5', '#d8c5a4']
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${colors[index % colors.length]}"/><circle cx="300" cy="285" r="210" fill="#faf6ee"/><path d="M170 380L270 170L440 410Z" fill="#8774ac"/><circle cx="350" cy="245" r="72" fill="#dba790"/></svg>` })
  })
  return errors
}

async function openMarket(page: Page) {
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  if (await page.getByTestId('desktop-sidebar-region').isVisible()) {
    await page.getByTestId('desktop-sidebar-region').locator('[data-nav-key="market"]').click()
  } else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="market"]').click()
  }
  await expect(page.getByTestId('market-page')).toBeVisible()
}

test('storefront keeps compact aligned cards, authentic promotion prices and responsive columns', async ({ page }, info) => {
  const errors = await background(page)
  await openMarket(page)
  const catalog = page.getByTestId('storefront-catalog')
  const grid = page.getByTestId('market-grid')
  await expect(grid.getByTestId('product-card')).toHaveCount(20)
  await expect(page.getByTestId('storefront-promotion-product')).toHaveCount(3)
  await expect(page.getByTestId('storefront-promotion-price').first().locator('[data-price-amount="points"]')).toHaveText('1500')
  await expect(page.getByTestId('storefront-promotion-original').first().locator('[data-price-amount="points"]')).toHaveText('3000')
  await expect(page.getByTestId('storefront-department')).toHaveCount(4)
  await expect(page.getByTestId('market-result-count')).toHaveText('共 20 件')
  await expect(page.getByTestId('market-page').getByRole('heading', { level: 1 })).toHaveClass('sr-only')
  const discounted = grid.getByTestId('product-card').first()
  await expect(discounted.getByTestId('product-card-product-discount')).toContainText('消费立减')
  await expect(discounted.getByTestId('product-card-original-price').locator('[data-price-amount="points"]')).toHaveText('3000')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [2160, 1440, 1024]) {
      await page.setViewportSize({ width, height: 1080 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      expect(await catalog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      const promotion = page.getByTestId('storefront-promotion-product').first()
      await expect(promotion.getByTestId('storefront-promotion-discount')).toBeVisible()
      await expect(promotion.getByTestId('storefront-promotion-original')).toBeVisible()
      await expect(promotion.getByTestId('storefront-promotion-original').locator('[data-price-amount="points"]')).toHaveCSS('text-decoration-line', 'line-through')
      expect(await page.getByTestId('storefront-promotions').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      if (width < 640) {
        const allShown = await page.getByTestId('storefront-promotion-product').evaluateAll(cards => cards.every((card) => {
          const box = card.getBoundingClientRect()
          const image = card.querySelector('img')?.getBoundingClientRect()
          const text = card.querySelector('p')?.getBoundingClientRect()
          return box.left >= 0 && box.right <= window.innerWidth && (!image || !text || text.top >= image.bottom)
        }))
        expect(allShown).toBe(true)
      }
      const columnCount = await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)
      expect(columnCount).toBeGreaterThanOrEqual(width >= 2160 ? 6 : width >= 1440 ? 4 : 2)
      const cover = (await discounted.getByTestId('product-card-thumb').boundingBox())!
      expect(cover.width).toBeCloseTo(cover.height, 0)
      const alignment = await grid.getByTestId('product-card').evaluateAll((cards, count) => cards.slice(0, count).map(card => ({
        price: card.querySelector('[data-testid="product-card-price"]')!.getBoundingClientRect().top,
        title: card.querySelector('[data-testid="product-card-title"]')!.getBoundingClientRect().height
      })), columnCount)
      expect(Math.max(...alignment.map(a => a.title)) - Math.min(...alignment.map(a => a.title))).toBeLessThanOrEqual(1)
      expect(Math.max(...alignment.map(a => a.price)) - Math.min(...alignment.map(a => a.price))).toBeLessThanOrEqual(1)
      await page.screenshot({ path: info.outputPath(`storefront-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
  await page.getByTestId('storefront-feature-next').click()
  await expect(page.getByTestId('storefront-feature-link')).toHaveAttribute('href', `/market/${products[5]!.id}`)
  await page.getByTestId('storefront-department-link').first().click()
  await expect(page.getByTestId('storefront-discovery')).toHaveCount(0)
  await expect(page.getByTestId('storefront-promotions')).toHaveCount(0)
  await expect(grid.getByTestId('product-card')).toHaveCount(4)
  await expect(page.getByTestId('market-category-accessories')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('market-category-all').click()
  await expect(grid.getByTestId('product-card')).toHaveCount(20)
  const indicatorAligned = await page.evaluate(() => {
    const active = document.querySelector('[data-testid="market-category-all"]')!.getBoundingClientRect()
    const indicator = document.querySelector('[data-testid="market-category-indicator"]')!.getBoundingClientRect()
    return Math.abs(active.left - indicator.left) <= 1 && Math.abs(active.width - indicator.width) <= 1
  })
  expect(indicatorAligned).toBe(true)
  expect(errors).toEqual([])
})

test('storefront rotates arrivals when motion is enabled and renders empty shelves without an outer frame', async ({ page }, info) => {
  await background(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/api/v1/commerce/storefront/products?**', (route) => {
    const query = new URL(route.request().url()).searchParams
    const list = query.get('categoryId') === '29'
      ? []
      : query.has('categoryId')
        ? products.filter(product => product.categoryId === query.get('categoryId'))
        : products
    return fulfill(route, { content: list, totalElements: list.length, totalPages: 1, number: 0, size: 20 })
  })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  await openMarket(page)
  await expect(page.getByTestId('storefront-feature').locator('.carousel-progress[data-running="true"]')).toBeVisible()
  if (!info.project.name.includes('mobile')) {
    await page.screenshot({ path: info.outputPath('storefront-discovery-autoplay.png'), scale: 'css' })
  }
  await page.getByTestId('market-category-tickets').click()
  const emptyState = page.getByTestId('empty-state')
  await expect(emptyState).toBeVisible()
  await expect(emptyState).toHaveClass(/ui-empty-state--plain/)
  const unframed = await emptyState.evaluate((element) => {
    const style = getComputedStyle(element)
    return style.borderTopWidth === '0px' && style.backgroundColor === 'rgba(0, 0, 0, 0)'
  })
  expect(unframed).toBe(true)
  if (!info.project.name.includes('mobile')) {
    await page.screenshot({ path: info.outputPath('storefront-empty-shelf.png'), scale: 'css', animations: 'disabled' })
  }
})

test('an empty promotion feed disappears while the catalogue remains complete', async ({ page }) => {
  await background(page)
  await page.route('**/api/v1/commerce/storefront/discovery', route => fulfill(route, { arrivals: [products[4]], promotions: [], departments: [] }))
  await openMarket(page)
  await expect(page.getByTestId('market-grid').getByTestId('product-card')).toHaveCount(20)
  await expect(page.getByTestId('storefront-promotions')).toHaveCount(0)
  await expect(page.getByTestId('storefront-feature')).toBeVisible()
})

test('promotion cards keep cash and points quotes distinct without inventing an original price', async ({ page }, info) => {
  await background(page)
  await page.route('**/api/v1/commerce/storefront/discovery', route => fulfill(route, {
    arrivals: [], departments: [], promotions: [
      { ...products[0], minPriceAmount: '39.90', minPricePoints: null, originalAmount: '79.80', originalPoints: null },
      { ...products[1], minPriceAmount: '25.00', minPricePoints: 2500, originalAmount: '50.00', originalPoints: 5000 },
      { ...products[2], productDiscount: { name: '周末好价', rate: '0.80', endsAt: null }, minPriceAmount: '39.90', minPricePoints: null, originalAmount: null, originalPoints: null }
    ]
  }))
  await openMarket(page)
  const cards = page.getByTestId('storefront-promotion-product')
  await expect(cards.first().getByTestId('storefront-promotion-price').locator('[data-price-amount="money"]')).toHaveText('39.9')
  await expect(cards.first().getByTestId('storefront-promotion-price').locator('[data-price-amount="points"]')).toHaveCount(0)
  await expect(cards.nth(1).getByTestId('storefront-promotion-price')).toContainText('或')
  await expect(cards.nth(1).getByTestId('storefront-promotion-original').locator('[data-price-amount="points"]')).toHaveText('5000')
  await expect(cards.nth(2).getByTestId('storefront-promotion-original')).toHaveCount(0)
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 320 : 1440, height: 1000 })
  expect(await page.getByTestId('storefront-promotions').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  if (info.project.name.includes('mobile')) {
    const tops = await cards.evaluateAll(items => items.map(item => item.querySelector('img')!.getBoundingClientRect().top))
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1)
  }
  await page.getByTestId('storefront-promotions').screenshot({ path: info.outputPath('promotion-mixed-prices.png'), animations: 'disabled', scale: 'css' })
})
