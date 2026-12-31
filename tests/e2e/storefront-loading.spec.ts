import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const unavailable = (route: Route) => route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', 'Unavailable') })
const product = (id: string) => ({
  id, categoryId: '1', title: `测试商品 ${id}`, subtitle: '', description: null,
  coverUrl: null, imageUrls: [], attributes: [], listedAt: '2026-11-18T00:00:00Z',
  merchantId: '11', merchantName: '测试小铺', merchantAvatarUrl: null, minPriceAmount: '39.90',
  minPricePoints: null, originalPoints: null, originalAmount: null, skuCount: 1, soldOut: false, productDiscount: null, skus: []
})

async function openMarket(page: Page, discovery = (route: Route) => fulfill(route, { arrivals: [], promotions: [], departments: [] })) {
  await page.route('**/api/v1/commerce/storefront/discovery', discovery)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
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

test('storefront exits the skeleton on failure, retries once and preserves products after a pagination error', async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  let recovering = false
  let nextPageReady = false
  let categoryCalls = 0
  let discoveryCalls = 0
  const pages: number[] = []
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/v1/commerce/storefront/categories', async (route) => {
    categoryCalls++
    if (!recovering) return unavailable(route)
    await gate
    return fulfill(route, [{ id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null }])
  })
  await page.route('**/api/v1/commerce/storefront/products?**', async (route) => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get('page'))
    pages.push(pageNumber)
    if (!recovering) return unavailable(route)
    await gate
    if (pageNumber > 1 && !nextPageReady) return unavailable(route)
    return fulfill(route, { content: [product(String(pageNumber))], totalElements: 2, totalPages: 2, number: pageNumber - 1, size: 20 })
  })
  await openMarket(page, async (route) => {
    discoveryCalls++
    if (!recovering) return unavailable(route)
    await gate
    return fulfill(route, { arrivals: [product('featured')], promotions: [], departments: [] })
  })
  const market = page.getByTestId('market-page')
  const error = market.getByTestId('market-load-error')
  await expect(error).toBeVisible()
  await expect(market.getByTestId('market-skeleton')).toHaveCount(0)
  await expect(market.getByTestId('storefront-discovery-skeleton')).toHaveCount(0)
  await expect(market.getByTestId('storefront-discovery')).toHaveCount(0)
  await expect(market.getByTestId('empty-state')).toHaveCount(0)
  await expect(market.getByRole('alert')).toHaveCount(1)
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await error.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`market-failed-${width}.png`), animations: 'disabled', scale: 'css' })
  }
  recovering = true
  const retry = error.getByRole('button', { name: '重试', exact: true })
  await retry.click()
  await expect(retry).toBeDisabled()
  await expect(market.getByTestId('market-skeleton')).toHaveCount(0)
  await expect.poll(() => pages).toEqual([1, 1])
  await expect.poll(() => categoryCalls).toBe(2)
  await expect.poll(() => discoveryCalls).toBe(2)
  await retry.evaluate(element => (element as HTMLElement).click())
  expect(pages).toEqual([1, 1])
  release()
  await expect(error).toHaveCount(0)
  await expect(market.getByTestId('storefront-discovery')).toBeVisible()
  await expect(market.getByTestId('product-card')).toHaveCount(1)
  const moreError = market.getByTestId('market-load-more-error')
  await expect(moreError).toBeVisible()
  await expect(market.getByTestId('market-feed-sentinel')).toHaveCount(0)
  await expect(market.getByTestId('market-skeleton')).toHaveCount(0)
  nextPageReady = true
  await moreError.getByRole('button', { name: '重试', exact: true }).click()
  await expect(market.getByTestId('product-card')).toHaveCount(2)
  await expect(moreError).toHaveCount(0)
  expect(pages).toEqual([1, 1, 2, 2])
  expect(errors).toEqual([])
})

test('one failed homepage region uses a compact shared error and preserves the successful region', async ({ page }) => {
  let failed = true
  let catalogueCalls = 0
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, []))
  await page.route('**/api/v1/commerce/storefront/products?**', (route) => {
    catalogueCalls++
    return fulfill(route, { content: [product('kept')], totalElements: 1, totalPages: 1, number: 0, size: 20 })
  })
  await openMarket(page, route => failed ? unavailable(route) : fulfill(route, { arrivals: [product('featured')], promotions: [], departments: [] }))
  const market = page.getByTestId('market-page')
  await expect(market.getByTestId('product-card')).toHaveCount(1)
  await expect(market.getByRole('alert')).toHaveCount(1)
  await expect(market.getByTestId('market-partial-error')).toBeVisible()
  await expect(market.getByTestId('market-load-error')).toHaveCount(0)
  await expect(market.getByTestId('storefront-discovery-skeleton')).toHaveCount(0)
  failed = false
  await market.getByTestId('market-partial-error').getByRole('button', { name: '重试', exact: true }).click()
  await expect(market.getByRole('alert')).toHaveCount(0)
  await expect(market.getByTestId('storefront-feature')).toBeVisible()
  expect(catalogueCalls).toBe(1)
})

test('failed categories participate in the same retry without concealing available products', async ({ page }) => {
  let failed = true
  await page.route('**/api/v1/commerce/storefront/categories', route => failed
    ? unavailable(route)
    : fulfill(route, [{ id: '10', parentId: null, slug: 'accessories', displayName: '饰品/挂件', description: null }]))
  await page.route('**/api/v1/commerce/storefront/products?**', route => fulfill(route, {
    content: [product('kept')], totalElements: 1, totalPages: 1, number: 0, size: 20
  }))
  await openMarket(page)
  const market = page.getByTestId('market-page')
  await expect(market.getByTestId('product-card')).toHaveCount(1)
  await expect(market.getByRole('alert')).toHaveCount(1)
  failed = false
  await market.getByTestId('market-partial-error').getByRole('button', { name: '重试', exact: true }).click()
  await expect(market.getByRole('alert')).toHaveCount(0)
  await expect(market.getByTestId('market-category-accessories')).toBeVisible()
  await expect(market.getByTestId('product-card')).toHaveCount(1)
})

test('a successful empty storefront shows an empty state instead of a skeleton', async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 320 : 1440, height: 1000 })
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, []))
  await page.route('**/api/v1/commerce/storefront/products?**', route => fulfill(route, {
    content: [], totalElements: 0, totalPages: 0, number: 0, size: 20
  }))
  await openMarket(page)
  const market = page.getByTestId('market-page')
  await expect(market.getByTestId('empty-state')).toBeVisible()
  await expect(market.getByTestId('market-skeleton')).toHaveCount(0)
  await expect(market.getByTestId('market-load-error')).toHaveCount(0)
})
