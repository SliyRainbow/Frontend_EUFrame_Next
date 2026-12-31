import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const shopId = '994801'
const productId = '994800'
const shop = { id: shopId, displayName: '星光手作小铺', summary: '分享创作的周边与纪念品。', avatarUrl: null }
const product = (id = productId) => ({ id, categoryId: '1', title: `星光纪念立牌 ${id}`, subtitle: null, description: null,
  coverUrl: null, imageUrls: [], attributes: [], listedAt: '2026-11-20T00:00:00Z', merchantId: shopId,
  merchantName: shop.displayName, merchantAvatarUrl: null, minPriceAmount: '17.00', minPricePoints: null,
  originalPoints: null, originalAmount: null, skuCount: 1, soldOut: false, productDiscount: null,
  skus: [{ id: '994802', displayName: '默认', active: true, priceAmount: '17.00', pricePoints: null,
    originalAmount: null, stockQuantity: 14, imageUrl: null, acceptsMoney: true, acceptsPoints: false, position: 0 }]
})

async function mockShop(page: Page) {
  const errors: string[] = []
  const queries: URLSearchParams[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}`, route => fulfill(route, product()))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}/evaluations/summary`, route => fulfill(route, {
    total: 0, averageScore: null, positive: 0, neutral: 0, negative: 0, withImages: 0, systemDefaults: 0, countByScore: {}
  }))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}/evaluations?**`, route => fulfill(route, {
    content: [], totalElements: 0, totalPages: 0, number: 0, size: 10
  }))
  await page.route(`**/api/v1/commerce/storefront/shops/${shopId}`, route => fulfill(route, shop))
  await page.route('**/api/v1/commerce/storefront/shops/*/offers', route => fulfill(route, {
    shipping: { feeAmount: '0', feePoints: 0, freeOverAmount: null, freeOverPoints: null }, spendDiscount: null
  }))
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, [{ id: '1', parentId: null, slug: 'physical', displayName: '实物周边', description: null }]))
  await page.route('**/api/v1/commerce/storefront/products?**', (route) => {
    const query = new URL(route.request().url()).searchParams
    queries.push(query)
    const pageNumber = Number(query.get('page'))
    const count = query.has('keyword') ? 1 : pageNumber === 1 ? 20 : 3
    const firstId = query.has('keyword') ? 995001 : pageNumber === 1 ? 995001 : 995021
    return fulfill(route, { content: Array.from({ length: count }, (_, i) => product(String(firstId + i))), totalElements: query.has('keyword') ? 1 : 23,
      totalPages: query.has('keyword') ? 1 : 2, number: pageNumber - 1, size: 20 })
  })
  return { errors, queries }
}

async function openProduct(page: Page) {
  await page.goto(`/market/${productId}`)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page.getByTestId('market-detail-title')).toBeVisible()
}

test('shop navigation shares the catalogue and retains merchant scope through search, sorting and pagination', async ({ page }, info) => {
  const { queries, errors } = await mockShop(page)
  await openProduct(page)
  await page.getByTestId('shop-visit').click()
  await expect(page).toHaveURL(new RegExp(`/market/shops/${shopId}$`))
  const store = page.getByTestId('storefront-shop-page')
  await expect(store.getByRole('heading', { name: shop.displayName })).toBeVisible()
  await expect(store.getByTestId('product-card')).toHaveCount(20)
  await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = element.scrollHeight })
  await expect(store.getByTestId('product-card')).toHaveCount(23)
  await store.getByTestId('shop-search').fill('纪念')
  await store.getByRole('button', { name: '搜索', exact: true }).click()
  await expect(store.getByTestId('product-card')).toHaveCount(1)
  await store.getByTestId('market-sort-price').click()
  await expect.poll(() => queries.at(-1)?.get('sort')).toBe('price_asc')
  expect(queries.every(query => query.get('merchantId') === shopId)).toBe(true)
  expect(queries.at(-1)?.get('keyword')).toBe('纪念')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      expect(await store.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`shop-${width}-${theme}.png`), scale: 'css' })
    }
  }
  expect(errors).toEqual([])
})

test('a failed shop profile supports retry without showing unrelated products', async ({ page }) => {
  await mockShop(page)
  let failed = true
  await page.route(`**/api/v1/commerce/storefront/shops/${shopId}`, route => failed
    ? route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable') })
    : fulfill(route, shop))
  await openProduct(page)
  await page.getByTestId('shop-visit').click()
  const store = page.getByTestId('storefront-shop-page')
  await expect(store.getByRole('alert')).toBeVisible()
  await expect(store.getByTestId('product-card')).toHaveCount(0)
  failed = false
  await store.getByRole('button', { name: '重试', exact: true }).click()
  await expect(store.getByTestId('product-card').first()).toBeVisible()
})

test('guest support preserves the shop and product after login, and product information remains a draft', async ({ page }, info) => {
  const { errors } = await mockShop(page)
  const account = { id: '994810', username: 'shop-buyer', nickname: '买家', role: 'USER', permissions: [], avatar: '' }
  let authenticated = false
  let contactCalls = 0
  const unexpectedResponses: string[] = []
  const failedRequests: string[] = []
  page.on('requestfailed', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) failedRequests.push(`${request.failure()?.errorText} ${path}`)
  })
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (url.pathname.startsWith('/api/') && response.status() >= 400 && !['/api/v1/me/profile', '/api/v1/auth/socket/ticket'].includes(url.pathname)) {
      unexpectedResponses.push(`${response.status()} ${url.pathname}`)
    }
  })
  await page.route('**/api/v1/me/theme', route => fulfill(route, null))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/commerce/favorites/contains**', route => fulfill(route, []))
  await page.route('**/api/v1/me/profile', route => authenticated
    ? fulfill(route, account)
    : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    authenticated = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, { token: '', user: account })
  })
  await page.route('**/api/v1/messages/conversations?**', route => fulfill(route, []))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/history?**', route => fulfill(route, { list: [], page: 0, size: 30, total: 0, hasMore: false }))
  await page.route('**/api/v1/messages/conversations/*/read', route => fulfill(route, { updated: 0 }))
  await page.route('**/api/v1/me/blocks/994811', route => route.request().method() === 'GET'
    ? fulfill(route, { blocked: false })
    : route.fallback())
  await page.route(`**/api/v1/commerce/shops/${shopId}/contact?**`, (route) => {
    contactCalls++
    expect(new URL(route.request().url()).searchParams.get('productId')).toBe(productId)
    return fulfill(route, { shop, userId: '994811', displayName: '小铺店主', avatarUrl: null, product: { id: productId, title: product().title, coverUrl: null } })
  })
  await openProduct(page)
  await page.getByTestId('shop-contact').click()
  await expect(page.getByTestId('auth-login-account')).toBeVisible()
  expect(contactCalls).toBe(0)
  await page.getByTestId('auth-login-account').fill('shop-buyer')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(new RegExp(`/messages\\?shop=${shopId}&product=${productId}`))
  await expect(page.getByTestId('messages-chat-header')).toContainText('小铺店主')
  await expect(page.getByTestId('shop-conversation-context')).toContainText(shop.displayName)
  await expect(page.getByTestId('messages-chat-input')).toHaveValue('')
  await page.getByTestId('shop-insert-product').click()
  await expect(page.getByTestId('messages-chat-input')).toHaveValue(new RegExp(productId))
  await expect(page.locator('[data-testid^="messages-bubble-"]')).toHaveCount(0)
  expect(contactCalls).toBe(1)
  await info.attach('support-request-failures', { body: JSON.stringify(failedRequests), contentType: 'application/json' })
  await expect(page.getByText('网络异常，请检查连接后重试', { exact: true })).toHaveCount(0)
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.getByTestId('messages-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expect(page.getByTestId('messages-chat-input')).toBeInViewport({ ratio: 1 })
    const composer = (await page.getByTestId('messages-chat-input').boundingBox())!
    const footer = (await page.getByTestId('app-footer-dock').boundingBox())!
    expect(composer.y + composer.height).toBeLessThanOrEqual(footer.y)
    const send = (await page.getByTestId('messages-chat-send').boundingBox())!
    const chat = (await page.getByTestId('messages-chat').boundingBox())!
    expect(send.x + send.width).toBeLessThanOrEqual(chat.x + chat.width)
    await page.screenshot({ path: info.outputPath(`support-${width}.png`), scale: 'css' })
  }
  expect(errors).toEqual([])
  expect(unexpectedResponses).toEqual([])
})

test('switching shops replaces the cached catalogue and keeps unavailable shops out of the catalogue', async ({ page }) => {
  await mockShop(page)
  const secondShopId = '994901'
  await page.route('**/api/v1/commerce/storefront/products/995001', route => fulfill(route, { ...product('995001'), merchantId: secondShopId, merchantName: '另一间小铺' }))
  await page.route(`**/api/v1/commerce/storefront/shops/${secondShopId}`, route => fulfill(route, { ...shop, id: secondShopId, displayName: '另一间小铺' }))
  await page.route('**/api/v1/commerce/storefront/products?**', (route) => {
    const merchantId = new URL(route.request().url()).searchParams.get('merchantId')
    return fulfill(route, { content: [{ ...product('995001'), title: merchantId === shopId ? '第一间店商品' : '第二间店商品', merchantId }], totalElements: 1, totalPages: 1, number: 0, size: 20 })
  })
  await openProduct(page)
  await page.getByTestId('shop-visit').click()
  await expect(page.getByTestId('product-card')).toContainText('第一间店商品')
  await page.getByTestId('product-card').click()
  await page.getByTestId('shop-visit').click()
  await expect(page.getByTestId('storefront-shop-page').getByRole('heading', { level: 1 })).toHaveText('另一间小铺')
  await expect(page.getByTestId('product-card')).toHaveCount(1)
  await expect(page.getByTestId('product-card')).toContainText('第二间店商品')
  await expect(page.getByText('第一间店商品')).toHaveCount(0)
})

test('a closed shop displays a not-found state without empty-catalogue messaging', async ({ page }) => {
  await mockShop(page)
  await page.route(`**/api/v1/commerce/storefront/shops/${shopId}`, route => route.fulfill({ status: 404, contentType: 'application/problem+json', json: apiProblem(404, 'api.not_found') }))
  await openProduct(page)
  await page.getByTestId('shop-visit').click()
  await expect(page.getByTestId('storefront-shop-page')).toContainText('店铺不存在或暂未营业')
  await expect(page.getByTestId('storefront-catalog')).toHaveCount(0)
})
