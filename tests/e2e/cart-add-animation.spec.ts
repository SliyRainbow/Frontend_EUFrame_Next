import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const productId = '995400'
const product = {
  id: productId, merchantId: '995402', merchantName: '测试店铺', merchantAvatarUrl: null, categoryId: null,
  title: '动画测试挂件', subtitle: null, description: '<p>挂件详情</p>', coverUrl: '/cart-animation-cover.svg',
  imageUrls: ['/cart-animation-cover.svg'], attributes: [], listedAt: null, minPriceAmount: '10.00', minPricePoints: null,
  originalAmount: null, originalPoints: null, skuCount: 1, soldOut: false, productDiscount: null,
  skus: [{ id: '995401', skuCode: null, displayName: '默认', imageUrl: '/cart-animation-cover.svg',
    priceAmount: '10.00', pricePoints: null, regularPriceAmount: '10.00', regularPricePoints: null, originalAmount: null,
    stockQuantity: 10, position: 0, active: true, acceptsMoney: true, acceptsPoints: false }]
}

/** Capture the real flight before its 640 ms animation can finish between browser commands. */
async function pauseNewFlights(page: Page) {
  await page.evaluate(() => {
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLImageElement && node.hasAttribute('data-cart-flight')) {
            for (const animation of node.getAnimations()) animation.pause()
          }
        }
      }
    }).observe(document.body, { childList: true })
  })
}

async function setup(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  await page.emulateMedia({ reducedMotion })
  await mockAuthenticatedBackground(page)
  let signedIn = false
  let failed = false
  let release: (() => void) | null = null
  let delayed = false
  let requests = 0
  const account = { id: '995403', username: 'cart-animation-buyer', nickname: '买家', role: 'USER', permissions: [] }
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, account) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/me/theme', route => fulfill(route, null))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/commerce/favorites/contains**', route => fulfill(route, []))
  await page.route('**/api/v1/commerce/cart', route => fulfill(route, []))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}`, route => fulfill(route, product))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}/evaluations/summary`, route => fulfill(route, {
    total: 0, averageScore: null, positive: 0, neutral: 0, negative: 0, withImages: 0, systemDefaults: 0, countByScore: {}
  }))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}/evaluations?**`, route => fulfill(route, {
    content: [], totalElements: 0, totalPages: 0, number: 0, size: 10
  }))
  await page.route('**/api/v1/commerce/storefront/shops/*/offers', route => fulfill(route, {
    shipping: { feeAmount: '0', feePoints: 0, freeOverAmount: null, freeOverPoints: null }, spendDiscount: null
  }))
  await page.route('**/cart-animation-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#b7a4d8"/><circle cx="200" cy="200" r="130" fill="#f7ecbd"/></svg>' }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, { user: account, token: '' })
  })
  await page.route('**/api/v1/commerce/cart/items', async (route) => {
    requests++
    if (delayed) await new Promise<void>((resolve) => { release = resolve })
    if (failed) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', 'Unavailable') })
    return fulfill(route, { itemId: '995404', productId, skuId: '995401', merchantId: '995402', productTitle: product.title,
      skuName: '默认', coverUrl: product.coverUrl, priceAmount: '10', pricePoints: null, quantity: route.request().postDataJSON().quantity,
      available: true, acceptsMoney: true, acceptsPoints: false, stockQuantity: 10, merchantName: '测试店铺', merchantAvatarUrl: null })
  })
  await gotoWithLoginDialog(page, `/market/${productId}`)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('cart-animation-buyer')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('market-detail-cover')).toHaveJSProperty('naturalWidth', 400)
  await expect(page.getByTestId('topbar-cart')).toBeVisible()
  return { delay: () => { delayed = true }, release: () => release?.(), fail: () => { failed = true }, get requests() { return requests } }
}

test('flies the product to the actual topbar cart only after a successful add', async ({ page }, info) => {
  const state = await setup(page)
  await pauseNewFlights(page)
  state.delay()
  await page.getByTestId('market-detail-add-cart').click()
  await expect.poll(() => state.requests).toBe(1)
  await expect(page.locator('[data-cart-flight]')).toHaveCount(0)
  state.release()
  const flight = page.locator('[data-cart-flight]')
  await expect(flight).toBeVisible()
  const geometry = await flight.evaluate((element) => {
    const animation = element.getAnimations()[0]!
    animation.currentTime = 620
    const box = element.getBoundingClientRect()
    const target = document.querySelector('[data-cart-animation-target]')!.getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, targetX: target.x + target.width / 2, targetY: target.y + target.height / 2 }
  })
  expect(Math.hypot(geometry.x - geometry.targetX, geometry.y - geometry.targetY)).toBeLessThan(30)
  await flight.evaluate((element) => { const animation = element.getAnimations()[0]!; animation.currentTime = 320 })
  await page.screenshot({ path: info.outputPath('cart-flight.png'), scale: 'css' })
  await flight.evaluate(element => element.getAnimations()[0]!.finish())
  await expect(flight).toHaveCount(0)
  await expect(page.getByTestId('market-detail-add-cart').getByRole('button')).toBeEnabled()
})

test('reduced motion and failed requests do not create a flying thumbnail', async ({ page }) => {
  const state = await setup(page, 'reduce')
  await page.getByTestId('market-detail-add-cart').click()
  await expect.poll(() => state.requests).toBe(1)
  await expect(page.getByTestId('market-detail-add-cart').getByRole('button')).toBeEnabled()
  await expect(page.locator('[data-cart-flight]')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  state.fail()
  await page.getByTestId('market-detail-add-cart').click()
  await expect.poll(() => state.requests).toBe(2)
  await expect(page.getByTestId('market-detail-add-cart').getByRole('button')).toBeEnabled()
  await expect(page.locator('[data-cart-flight]')).toHaveCount(0)
})

test('cancels a flight when scrolling or leaving and skips a hidden cart target', async ({ page }) => {
  await setup(page)
  await pauseNewFlights(page)
  await page.getByTestId('market-detail-add-cart').click()
  const flight = page.locator('[data-cart-flight]')
  await expect(flight).toBeVisible()
  await page.getByTestId('app-content').dispatchEvent('scroll')
  await expect(flight).toHaveCount(0)
  await page.getByTestId('topbar-cart').evaluate((element) => { (element as HTMLElement).style.display = 'none' })
  await page.getByTestId('market-detail-add-cart').click()
  await expect(page.getByTestId('market-detail-add-cart').getByRole('button')).toBeEnabled()
  await expect(flight).toHaveCount(0)
  await page.getByTestId('topbar-cart').evaluate((element) => { (element as HTMLElement).style.display = '' })
  await page.getByTestId('market-detail-add-cart').click()
  await expect(flight).toBeVisible()
  await page.getByTestId('topbar-cart').click()
  await expect(page).toHaveURL(/\/market\/cart$/)
  await expect(flight).toHaveCount(0)
})
