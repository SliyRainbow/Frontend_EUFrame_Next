import fs from 'node:fs'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import path from 'node:path'
import { expect, test, type Page, type Route } from '@playwright/test'
import { apiProblem } from '../fixtures/api-problem'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

const fulfill = (route: Route, data: unknown) =>
  route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

const coverUrl = '/product-layout-front.svg'
const secondImageUrl = '/product-layout-back.svg'
const videoAssetUrl = '/api/v1/media/995100/content'
const MP4_FIXTURE = fs.readFileSync(path.resolve(import.meta.dirname, '../fixtures/media/playback-fixture.mp4'))

async function setupCommonRoutes(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/commerce/storefront/categories', route => fulfill(route, []))
  await page.route('**/product-layout-*.svg', (route) => {
    const back = route.request().url().includes('back')
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="100%" height="100%" fill="${back ? '#d7e3ee' : '#e8e3dc'}"/><circle cx="400" cy="400" r="180" fill="#9482b4"/></svg>`
    })
  })
  await page.route('**/api/v1/media/995100/grants', route => fulfill(route, { url: videoAssetUrl, expiresAt: null }))
  await page.route(`**${videoAssetUrl}`, route => route.fulfill({
    status: 200,
    contentType: 'video/mp4',
    body: MP4_FIXTURE
  }))
}

test('storefront product detail presents showcase video stage without overlapping controls and switches on variant selection', async ({ page }) => {
  await setupCommonRoutes(page)
  await page.route('**/api/v1/me/profile', route =>
    route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  )
  await page.route('**/api/v1/commerce/storefront/products/995001', route => fulfill(route, {
    id: '995001',
    categoryId: '1',
    title: '《伟大战争：天角落日》典藏桌游',
    subtitle: '含全彩战役图板与棋子',
    description: '<p>完整盒装实物动态展示。</p>',
    coverUrl,
    videoUrl: videoAssetUrl,
    imageUrls: [coverUrl, secondImageUrl],
    attributes: [{ name: '人数', value: '2-4 人' }],
    listedAt: '2026-11-20T00:00:00Z',
    merchantId: '3',
    merchantName: '天角落日旗舰店',
    merchantAvatarUrl: null,
    minPriceAmount: '168.00',
    minPricePoints: null,
    originalAmount: null,
    originalPoints: null,
    skuCount: 2,
    soldOut: false,
    productDiscount: null,
    skus: [
      {
        id: '995011',
        skuCode: 'GW-STD',
        displayName: '标准装',
        imageUrl: coverUrl,
        priceAmount: '168.00',
        pricePoints: null,
        originalAmount: null,
        regularPriceAmount: '168.00',
        regularPricePoints: null,
        stockQuantity: 12,
        position: 0,
        active: true,
        acceptsMoney: true,
        acceptsPoints: false
      },
      {
        id: '995012',
        skuCode: 'GW-DLX',
        displayName: '豪华装',
        imageUrl: secondImageUrl,
        priceAmount: '228.00',
        pricePoints: null,
        originalAmount: null,
        regularPriceAmount: '228.00',
        regularPricePoints: null,
        stockQuantity: 6,
        position: 1,
        active: true,
        acceptsMoney: true,
        acceptsPoints: false
      }
    ]
  }))
  await page.route('**/api/v1/commerce/storefront/products/995001/evaluations/summary', route =>
    fulfill(route, {
      total: 26,
      averageScore: 5.0,
      positive: 26,
      neutral: 0,
      negative: 0,
      withImages: 0,
      systemDefaults: 26,
      countByScore: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 26 }
    })
  )
  await page.route('**/api/v1/commerce/storefront/products/995001/evaluations?**', route =>
    fulfill(route, {
      content: [{
        id: '995801',
        productId: '995001',
        productTitle: null,
        score: 5,
        sentiment: 'POSITIVE',
        content: null,
        imageUrls: [],
        anonymous: false,
        systemDefault: true,
        author: { userId: '531', displayName: '悠然_时光', avatar: coverUrl },
        skuName: '标准装',
        createdAt: '2026-11-21T08:00:00Z',
        reply: null
      }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10
    })
  )
  await page.route('**/api/v1/commerce/storefront/shops/*/offers', route =>
    fulfill(route, { shipping: { feeAmount: '0', feePoints: 0 }, spendDiscount: null })
  )

  await page.goto('/market/995001')
  const videoStage = page.getByTestId('market-detail-video-stage')
  const modeSwitch = page.getByTestId('market-detail-media-switch')
  await expect(videoStage).toBeVisible()
  await expect(modeSwitch).toBeVisible()
  await expect(page.getByTestId('market-detail-mode-video')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('market-detail-gallery-video')).toHaveAttribute('aria-current', 'true')

  const ratingLink = page.getByTestId('market-detail-rating')
  await expect(ratingLink).toBeVisible()
  const ratingMetrics = await ratingLink.evaluate((el) => {
    const spans = Array.from(el.querySelectorAll('span > span'))
    const scoreNode = spans[0]?.firstChild
    const countNode = spans[1]?.firstChild
    if (!scoreNode || !countNode) return null
    const r1 = document.createRange()
    r1.selectNodeContents(scoreNode)
    const r2 = document.createRange()
    r2.selectNodeContents(countNode)
    const b1 = r1.getBoundingClientRect()
    const b2 = r2.getBoundingClientRect()
    return { scoreBottom: b1.bottom, countBottom: b2.bottom, diff: Math.abs(b1.bottom - b2.bottom) }
  })
  expect(ratingMetrics).not.toBeNull()
  expect(ratingMetrics!.diff).toBeLessThanOrEqual(2)

  const evalCard = page.getByTestId('evaluation-995801')
  await expect(evalCard.getByTestId('evaluation-author')).toHaveText('悠然_时光')
  await expect(evalCard.getByTestId('evaluation-default-badge')).toHaveText('系统默认好评')
  await expect(evalCard.locator('img').first()).toHaveAttribute('src', coverUrl)

  const switchBox = (await modeSwitch.boundingBox())!
  const toggleBtnBox = (await page.getByTestId('market-detail-video-toggle').boundingBox())!
  expect(switchBox.y + switchBox.height).toBeLessThan(toggleBtnBox.y)

  await page.getByTestId('market-detail-sku-995012').click()
  await expect(page.getByTestId('market-detail-cover')).toHaveAttribute('src', secondImageUrl)
  await expect(page.getByTestId('market-detail-mode-photos')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('market-detail-gallery-video').click()
  await expect(videoStage).toBeVisible()
})

test('merchants can select a showcase video from My Files and publish it through the product workspace', async ({ page, context }) => {
  await setupCommonRoutes(page)
  let signedIn = false
  let submittedPayload: Record<string, unknown> | null = null
  const account = { id: '995201', username: 'video-merchant', nickname: '店主', role: 'USER', permissions: [] }
  let currentProduct = {
    id: '995200',
    merchantId: '995202',
    categoryId: null,
    title: '桌游展示礼盒',
    subtitle: '实物展示',
    description: '<p>正文</p>',
    coverUrl,
    videoUrl: null as string | null,
    imageUrls: [coverUrl],
    attributes: [],
    status: 'DRAFT',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    skus: [{
      id: '995210',
      skuCode: 'BOX-01',
      displayName: '默认规格',
      imageUrl: null,
      priceAmount: '99.00',
      pricePoints: null,
      originalAmount: null,
      regularPriceAmount: '99.00',
      regularPricePoints: null,
      stockQuantity: 20,
      position: 0,
      active: true,
      acceptsMoney: true,
      acceptsPoints: false
    }]
  }

  await page.route('**/api/v1/me/profile', route =>
    signedIn
      ? fulfill(route, account)
      : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  )
  await page.route('**/api/v1/me/theme', route => fulfill(route, null))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/commerce/merchant/shop', route => fulfill(route, {
    merchantId: '995202', displayName: '视频工坊', status: 'ACTIVE', active: true, canFulfilOrders: true,
    tierCode: 'STANDARD', summary: null, avatarUrl: null, logoUrl: null
  }))
  await page.route('**/api/v1/commerce/merchant/products?**', route =>
    fulfill(route, { content: [currentProduct], totalElements: 1, totalPages: 1, number: 0, size: 20 })
  )
  await page.route('**/api/v1/commerce/merchant/products/995200', route => fulfill(route, currentProduct))
  await page.route('**/api/v1/commerce/merchant/products/995200/workspace', (route) => {
    submittedPayload = route.request().postDataJSON()
    currentProduct = {
      ...currentProduct,
      videoUrl: (submittedPayload?.videoUrl as string | null) ?? null,
      status: submittedPayload?.submit ? 'LISTED' : 'DRAFT'
    }
    return fulfill(route, currentProduct)
  })
  await page.route('**/api/v1/media?**', route => fulfill(route, {
    items: [{
      id: '995100',
      kind: 'VIDEO',
      status: 'READY',
      originalFilename: '商品实拍演示.mp4',
      previewable: true,
      byteSize: 4_194_304,
      width: 1920,
      height: 1080,
      durationMs: 18_000,
      mimeType: 'video/mp4',
      createdAt: '2026-11-20T00:00:00Z'
    }]
  }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, { token: '', user: account })
  })

  await gotoWithLoginDialog(page, '/merchant/products')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('video-merchant')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  await page.getByTestId('merchant-products-edit-995200').click()
  await expect(page.getByTestId('product-video-dropzone')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('媒体库')
  await page.getByTestId('product-video-library-btn').click()
  await expect(page.getByRole('dialog')).toContainText('我的文件')
  await page.getByText('商品实拍演示.mp4', { exact: true }).click()
  await page.getByTestId('media-library-confirm').click()

  await expect(page.getByTestId('product-video-preview-card')).toBeVisible()
  await page.getByTestId('merchant-products-submit-listing').click()

  await expect.poll(() => submittedPayload).not.toBeNull()
  expect(submittedPayload).toMatchObject({
    title: '桌游展示礼盒',
    videoUrl: videoAssetUrl,
    submit: true
  })
})
