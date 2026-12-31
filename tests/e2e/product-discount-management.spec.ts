import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

test('merchants can edit an ongoing promotion and explicitly switch to a timed promotion', async ({ page, context }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  let signedIn = false
  const unexpectedUnauthorized: string[] = []
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (signedIn && response.status() === 401) unexpectedUnauthorized.push(path)
  })
  const account = { id: '994701', username: 'discount-owner', nickname: '商户', role: 'USER', permissions: [] }
  const product = { id: '994700', merchantId: '994702', categoryId: null, title: 'FoE系列挂件', subtitle: null, description: null,
    coverUrl: null, imageUrls: [], attributes: [], status: 'LISTED', listedAt: '2026-11-20T00:00:00Z', reviewedAt: null,
    reviewNote: null, skus: [] }
  let discount = { productId: product.id, name: '消费立减', rate: '0.50', startsAt: '2025-01-01T00:00:00Z', endsAt: null as string | null }
  let submitted: Record<string, unknown> | null = null
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, account) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/me/theme', route => fulfill(route, null))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, []))
  await page.route('**/api/v1/commerce/merchant/shop', route => fulfill(route, { merchantId: '994702', displayName: '活动测试店', status: 'ACTIVE', active: true, canFulfilOrders: true, tierCode: 'STANDARD', summary: null, avatarUrl: null, logoUrl: null }))
  await page.route('**/api/v1/commerce/merchant/orders/summary', route => fulfill(route, { PENDING_PAYMENT: 0, PAID: 0, SHIPPED: 0, FULFILLED: 0, CANCELLED: 0, REFUNDED: 0 }))
  await page.route('**/api/v1/commerce/merchant/claims?**', route => fulfill(route, { content: [], totalElements: 0, totalPages: 0, number: 0, size: 1 }))
  await page.route('**/api/v1/commerce/merchant/products?**', route => fulfill(route, { content: [product], totalElements: 1, totalPages: 1, number: 0, size: 20 }))
  await page.route('**/api/v1/commerce/merchant/products/994700/discount', (route) => {
    if (route.request().method() === 'PUT') {
      submitted = route.request().postDataJSON()
      discount = { ...discount, ...submitted }
    }
    return fulfill(route, discount)
  })
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, { token: '', user: account })
  })
  await gotoWithLoginDialog(page, '/merchant/products')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('discount-owner')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  const open = page.getByTestId('merchant-products-product-discount-994700')
  await open.click()
  const dialog = page.getByTestId('merchant-product-discount-dialog')
  const ongoing = page.getByTestId('merchant-product-discount-ongoing')
  await expect(ongoing).toHaveJSProperty('selected', true)
  await expect(page.getByTestId('merchant-product-discount-name')).toHaveValue('消费立减')
  await expect(page.getByTestId('merchant-product-discount-ends-at')).toHaveCount(0)
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`discount-editor-${width}.png`), animations: 'disabled', scale: 'css' })
  }
  await page.getByTestId('merchant-product-discount-save').click()
  await expect.poll(() => submitted).toMatchObject({ name: '消费立减', rate: '0.50', endsAt: null })
  await open.click()
  await ongoing.click()
  await page.getByTestId('merchant-product-discount-starts-at').fill('2099-01-01T08:00')
  await page.getByTestId('merchant-product-discount-ends-at').fill('2099-01-08T08:00')
  await page.getByTestId('merchant-product-discount-save').click()
  await expect.poll(() => submitted?.endsAt).not.toBeNull()
  expect(Date.parse(String(submitted!.endsAt)) - Date.parse(String(submitted!.startsAt))).toBe(7 * 86_400_000)
  expect(unexpectedUnauthorized).toEqual([])
})
