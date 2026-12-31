import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const imageUrl = '/api/v1/media/994501/content'
const title = '亚克力纪念立牌'
const html = `<h2>工艺与尺寸</h2><p>双面印刷，<strong>轻拿轻放</strong>。</p><img src="${imageUrl}" width="800" height="1800" alt="细节展示"><ul><li>附带展示底座</li><li>避免尖锐物品刮擦</li></ul>`
const product = (description: string) => ({ id: '994500', merchantId: '994502', merchantName: '纪念品小铺', merchantAvatarUrl: null,
  categoryId: null, title, subtitle: '', description, coverUrl: null, imageUrls: [], attributes: [], status: 'DRAFT',
  listedAt: null, reviewedAt: null, reviewNote: null, skus: [], minPriceAmount: null, minPricePoints: null, originalPoints: null, originalAmount: null, skuCount: 0, soldOut: false, productDiscount: null })

async function background(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, []))
  await page.route(`**${imageUrl}`, route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1800"><rect width="800" height="1800" fill="#b5c3cc"/><circle cx="400" cy="450" r="220" fill="#e6cba2"/><path d="M80 1200L400 750L720 1200Z" fill="#796b9a"/><text x="230" y="1500" font-size="64" fill="#293647">DETAILS</text></svg>' }))
}

test('product detail renders long images and semantic text in the left reading column', async ({ page }, info) => {
  await background(page)
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/commerce/storefront/products/994500', route => fulfill(route, product(html)))
  await page.route('**/api/v1/commerce/storefront/products/994500/evaluations/summary', route => fulfill(route, { total: 0, averageScore: null, positive: 0, neutral: 0, negative: 0, withImages: 0, systemDefaults: 0, countByScore: {} }))
  await page.route('**/api/v1/commerce/storefront/products/994500/evaluations?**', route => fulfill(route, { content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 }))
  await page.route('**/api/v1/commerce/storefront/shops/*/offers', route => fulfill(route, { shipping: { feeAmount: '0', feePoints: 0 }, spendDiscount: null }))
  await page.goto('/market/994500')
  const description = page.getByTestId('market-detail-description')
  await expect(description.getByRole('heading', { name: '工艺与尺寸' })).toBeVisible()
  await expect(description.locator('strong')).toHaveText('轻拿轻放')
  await expect(description.locator('li')).toHaveCount(2)
  const image = description.getByRole('img', { name: '细节展示' })
  await image.scrollIntoViewIfNeeded()
  await expect(image).toHaveJSProperty('naturalWidth', 800)
  await expect(image).toHaveAttribute('loading', 'lazy')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await description.scrollIntoViewIfNeeded()
      expect(await description.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      const frame = (await image.boundingBox())!
      expect(frame.height / frame.width).toBeCloseTo(1800 / 800, 1)
      await page.screenshot({ path: info.outputPath(`description-${width}-${theme}.png`), scale: 'css' })
    }
  }
})

test('canonical text and uploaded library images survive editing and saving', async ({ page, context }, info) => {
  await background(page)
  let signedIn = false
  let current = product('<p>第一行 &lt;天然材质&gt;<br>第二行 &amp; 说明</p>')
  let submitted: Record<string, unknown> | null = null
  const account = { id: '994503', username: 'product-author', nickname: '商户', role: 'USER', permissions: [] }
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, account) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/me/theme', route => fulfill(route, null))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/commerce/merchant/shop', route => fulfill(route, { merchantId: '994502', displayName: '纪念品小铺', status: 'ACTIVE', active: true, canFulfilOrders: true, tierCode: 'STANDARD', summary: null, avatarUrl: null, logoUrl: null }))
  await page.route('**/api/v1/commerce/merchant/products?**', route => fulfill(route, { content: [current], totalElements: 1, totalPages: 1, number: 0, size: 20 }))
  await page.route('**/api/v1/commerce/merchant/products/994500', route => fulfill(route, current))
  await page.route('**/api/v1/commerce/merchant/products/994500/workspace', (route) => {
    expect(route.request().method()).toBe('PUT')
    submitted = route.request().postDataJSON()
    current = { ...current, ...submitted }
    return fulfill(route, current)
  })
  await page.route('**/api/v1/media?**', route => fulfill(route, { items: [{ id: '994501', kind: 'IMAGE', status: 'READY', originalFilename: '商品细节.png', previewable: true, byteSize: 128, width: 800, height: 1800, mimeType: 'image/png', createdAt: '2026-11-20T00:00:00Z' }] }))
  await page.route('**/api/v1/media/994501/grants', route => fulfill(route, { url: imageUrl, expiresAt: null }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, { token: '', user: account })
  })
  await gotoWithLoginDialog(page, '/merchant/products')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('product-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await page.getByTestId('merchant-products-edit-994500').click()
  const editor = page.getByTestId('merchant-product-description').locator('[contenteditable="true"]')
  await expect(editor).toContainText('第一行 <天然材质>')
  await expect(editor.locator('br')).toHaveCount(1)
  await editor.click()
  await editor.press('ControlOrMeta+End')
  await page.getByTestId('merchant-product-description-image').click()
  await page.getByTestId('merchant-product-description-image-item-library').click()
  await page.getByText('商品细节.png', { exact: true }).click()
  await page.getByTestId('media-library-confirm').click()
  await expect(editor.locator('img[src]')).toHaveAttribute('src', imageUrl)
  for (const width of info.project.name.includes('mobile') ? [320, 412] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    await editor.scrollIntoViewIfNeeded()
    expect(await editor.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`product-editor-${width}.png`), scale: 'css' })
  }
  await page.getByTestId('merchant-products-save-draft').click()
  await expect.poll(() => submitted).not.toBeNull()
  expect(submitted).toMatchObject({ imageUrls: [], submit: false })
  expect(submitted).not.toHaveProperty('descriptionFormat')
  expect(String(submitted!.description)).toContain(imageUrl)
  expect(String(submitted!.description)).toContain('&lt;天然材质&gt;')
  await page.getByTestId('merchant-products-edit-994500').click()
  await expect(editor.locator('img[src]')).toHaveAttribute('src', imageUrl)
  let finishUpload!: () => void
  const uploadGate = new Promise<void>((resolve) => { finishUpload = resolve })
  const session = { sessionId: 'product-description-upload', strategy: 'PROXY_MULTIPART', uploadMethod: 'PUT', partSize: 1048576,
    totalParts: 1, maxConcurrency: 1, expiresAt: '2099-01-01T00:00:00Z', expectedSize: 3, status: 'CREATED', replayed: false }
  await page.route('**/api/v1/media/uploads', route => fulfill(route, session))
  await page.route('**/api/v1/media/uploads/product-description-upload/parts', route => fulfill(route, []))
  await page.route('**/api/v1/media/uploads/product-description-upload/parts/1', route => fulfill(route, { partNumber: 1, byteSize: 3, etag: 'fixture' }))
  await page.route('**/api/v1/media/uploads/product-description-upload/complete', async (route) => {
    await uploadGate
    return fulfill(route, { sessionId: session.sessionId, status: 'COMPLETED', assetId: '994504', mimeType: 'image/png', byteSize: 3 })
  })
  await page.getByTestId('merchant-product-description-image-input').setInputFiles({ name: 'new-detail.png', mimeType: 'image/png', buffer: Buffer.from('png') })
  const save = page.getByTestId('merchant-products-save-draft')
  await expect(page.getByTestId('merchant-product-description-image-uploads')).toBeVisible()
  await expect(save.getByRole('button')).toBeDisabled()
  finishUpload()
  await expect(editor.locator('img[src="/api/v1/media/994504/content"]')).toHaveCount(1)
  await expect(save.getByRole('button')).toBeEnabled()
  await save.click()
  await expect.poll(() => String(submitted?.description)).toContain('/api/v1/media/994504/content')
})
