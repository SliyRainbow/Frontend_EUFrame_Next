import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import type { StorefrontProduct } from '../../app/features/commerce/model/storefront'
import type { ShopOffers } from '../../app/features/commerce/model/promotion'

test.use({ locale: 'zh-CN' })
const productId = '994800'
const images = ['/product-layout-front.svg', '/product-layout-back.svg']
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: productId, categoryId: '1', title: '【琴糖】光栅亚克力色纸', subtitle: '光影之间，收藏喜欢的瞬间。',
    description: '<p>光栅效果随观察角度变化。<br>请轻拿轻放，避免尖锐物品划伤表面。<br>商品颜色请以实物为准。</p>',
    coverUrl: images[0]!, videoUrl: null, imageUrls: images,
    attributes: [{ name: '材质', value: '亚克力色纸' }, { name: '工艺', value: '光栅' }, { name: '尺寸', value: '10×10cm' }],
    listedAt: '2026-11-19T00:00:00Z', merchantId: '994801', merchantName: '夜流的小铺', merchantAvatarUrl: null,
    minPriceAmount: '17.00', minPricePoints: null, originalPoints: null, originalAmount: null, skuCount: 3, soldOut: false, productDiscount: null,
    skus: [
      { regularPriceAmount: '17.00', regularPricePoints: null, id: '994802', skuCode: null, displayName: '默认', imageUrl: images[0]!, priceAmount: '17.00', originalAmount: null, pricePoints: null, stockQuantity: 14, position: 0, active: true, acceptsMoney: true, acceptsPoints: false },
      { regularPriceAmount: '25.00', regularPricePoints: 2500, id: '994803', skuCode: null, displayName: '收藏款', imageUrl: images[1]!, priceAmount: '25.00', originalAmount: '30.00', pricePoints: 2500, stockQuantity: 2, position: 1, active: true, acceptsMoney: true, acceptsPoints: true },
      { regularPriceAmount: '29.00', regularPricePoints: null, id: '994804', skuCode: null, displayName: '限定款', imageUrl: null, priceAmount: '29.00', originalAmount: null, pricePoints: null, stockQuantity: 0, position: 2, active: true, acceptsMoney: true, acceptsPoints: false }
    ],
    ...overrides
  }
}

async function openProduct(page: Page, detail = product(), options: { failImage?: () => boolean, failProduct?: () => boolean, delayProduct?: Promise<void>, reducedMotion?: 'reduce' | 'no-preference', offers?: ShopOffers } = {}) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: options.reducedMotion ?? 'reduce' })
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}`, async (route) => {
    await options.delayProduct
    if (options.failProduct?.()) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable') })
    return fulfill(route, detail)
  })
  await page.route(`**/api/v1/commerce/storefront/products/${productId}/evaluations/summary`, route => fulfill(route, {
    total: 0, averageScore: null, positive: 0, neutral: 0, negative: 0, withImages: 0, systemDefaults: 0,
    countByScore: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  }))
  await page.route(`**/api/v1/commerce/storefront/products/${productId}/evaluations?**`, route => fulfill(route, { content: [], totalElements: 0, totalPages: 0, number: 1, size: 10 }))
  await page.route('**/api/v1/commerce/storefront/shops/*/offers', route => fulfill(route, options.offers ?? {
    shipping: { feeAmount: '0.00', feePoints: 0, freeOverAmount: null, freeOverPoints: null }, spendDiscount: null
  }))
  await page.route('**/product-layout-*.svg', (route) => {
    if (options.failImage?.()) return route.fulfill({ status: 503, headers: { 'cache-control': 'no-store' }, body: '' })
    const back = route.request().url().includes('back')
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${back ? 1000 : 800}"><rect width="100%" height="100%" fill="#e8e3dc"/><rect x="120" y="100" width="560" height="600" rx="10" fill="#b3d0ca"/><path d="M140 500 Q300 80 650 250 L650 680 H140Z" fill="#9482b4"/><circle cx="440" cy="320" r="100" fill="#ead7ac"/><path d="M160 130L650 650M200 100L670 570" stroke="#f9f4e7" stroke-width="8"/></svg>` })
  })
  await page.goto(`/market/${productId}`)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  return errors
}

async function expectShippingAligned(page: Page) {
  const offset = await page.getByTestId('shop-offers-shipping').evaluate((element) => {
    const labelRange = document.createRange()
    const textRange = document.createRange()
    labelRange.selectNodeContents(element.previousElementSibling!)
    textRange.selectNodeContents(element.lastElementChild!)
    return Math.abs(labelRange.getClientRects()[0]!.top - textRange.getClientRects()[0]!.top)
  })
  expect(offset).toBeLessThanOrEqual(1)
}

test('active promotions show alongside the effective price at desktop and mobile widths', async ({ page }, info) => {
  const detail = product()
  const endsAt = new Date(Date.now() + 86_400_000).toISOString()
  detail.productDiscount = { name: null, rate: '0.5', endsAt }
  detail.originalAmount = '34.00'
  detail.skuCount = 1
  detail.skus = [{ ...detail.skus[0]!, originalAmount: '34.00', regularPriceAmount: '34.00' }]
  const errors = await openProduct(page, detail, { offers: {
    shipping: { feeAmount: '8.00', feePoints: 80, freeOverAmount: '99.00', freeOverPoints: null },
    spendDiscount: { tiers: [{ threshold: '20.00', discount: '1.00' }], startsAt: null, endsAt }
  } })
  await expect(page.getByTestId('product-discount-summary')).toContainText('限时 5 折')
  await expect(page.getByTestId('shop-offers-spend-discount')).toContainText('满 20 减 1')
  await expect(page.getByTestId('market-detail-price')).toContainText('17')
  await expect(page.getByTestId('market-detail-original-price')).toContainText('34')
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    const purchase = page.getByTestId('market-detail-purchase')
    await page.getByTestId('product-discount-summary').scrollIntoViewIfNeeded()
    expect(await purchase.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expectShippingAligned(page)
    await expect(page.getByTestId('product-discount-countdown')).toBeVisible()
    await page.screenshot({ path: info.outputPath(`product-promotions-${width}.png`), animations: 'disabled', scale: 'css' })
    await page.getByTestId('shop-offers-spend-discount').click()
    const dialog = page.getByTestId('product-offers-dialog')
    await expect(dialog.getByTestId('product-discount-breakdown')).toContainText('34')
    await expect(dialog.getByTestId('shop-discount-rules')).toContainText('仅限现金支付')
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`cash-offer-details-${width}.png`), animations: 'disabled', scale: 'css' })
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('ongoing points promotions show their name and duration without a countdown', async ({ page }, info) => {
  const detail = product({
    title: 'FoE系列挂件', minPriceAmount: null, minPricePoints: 1500,
    productDiscount: { name: '消费立减', rate: '0.50', endsAt: null },
    skus: [{ regularPriceAmount: null, regularPricePoints: 3000, id: '994802', skuCode: null, displayName: '默认', imageUrl: images[0]!, priceAmount: null,
      originalAmount: null, pricePoints: 1500, stockQuantity: 14, position: 0, active: true, acceptsMoney: false, acceptsPoints: true }],
    skuCount: 1
  })
  const errors = await openProduct(page, detail)
  const banner = page.getByTestId('product-discount-summary')
  await expect(page.getByTestId('product-promotion-heading')).toContainText('消费立减')
  await expect(banner).toContainText('5 折')
  await expect(page.getByTestId('product-discount-ongoing')).toContainText('长期有效')
  await expect(page.getByTestId('market-detail-original-price').locator('[data-price-amount="points"]')).toHaveText('3000')
  await expect(page.getByTestId('product-discount-countdown')).toHaveCount(0)
  await expect(page.getByTestId('product-effective-price').locator('[data-price-amount="points"]')).toHaveText('1500')
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    await banner.scrollIntoViewIfNeeded()
    expect(await banner.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expectShippingAligned(page)
    await page.screenshot({ path: info.outputPath(`ongoing-discount-${width}.png`), animations: 'disabled', scale: 'css' })
    await banner.click()
    const dialog = page.getByTestId('product-offers-dialog')
    await expect(dialog.getByTestId('product-discount-breakdown')).toContainText('3000')
    await expect(dialog).toContainText('无需领取')
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await page.screenshot({ path: info.outputPath(`points-offer-details-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(banner).toBeFocused()
  }
  await page.getByTestId('market-detail-quantity-plus').click()
  await expect(page.getByTestId('market-detail-original-price').locator('[data-price-amount="points"]')).toHaveText('6000')
  await banner.click()
  await expect(page.getByTestId('product-discount-breakdown')).toContainText('6000')
  expect(errors).toEqual([])
})

test('product layout balances both columns and keeps mobile purchase actions readable', async ({ page }, info) => {
  const errors = await openProduct(page)
  await expect(page.getByTestId('market-detail-title')).toBeVisible()
  await expect(page.getByTestId('market-detail-cover')).toHaveJSProperty('naturalWidth', 800)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [3440, 2560, 1920, 1440, 1024]) {
      await page.setViewportSize({ width, height: width >= 2560 ? 1440 : 1000 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      const bounds = (await page.getByTestId('market-detail-page').boundingBox())!
      const gallery = (await page.getByTestId('product-image-gallery').boundingBox())!
      const seller = (await page.getByTestId('market-detail-seller').boundingBox())!
      const purchase = (await page.getByTestId('market-detail-purchase').boundingBox())!
      const information = (await page.getByTestId('market-detail-information').boundingBox())!
      const rail = (await page.getByTestId('market-detail-gallery').boundingBox())!
      const stage = (await page.getByTestId('market-detail-image-stage').boundingBox())!
      const availableWidth = await page.getByTestId('app-content').evaluate((element) => {
        const style = getComputedStyle(element)
        return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      })
      expect(bounds.width).toBeCloseTo(Math.min(availableWidth, 84 * 16), 0)
      expect(await page.getByTestId('market-detail-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      if (width >= 1024) {
        expect(seller.y).toBeCloseTo(purchase.y, 0)
        expect(gallery.width / purchase.width).toBeCloseTo(1.25, 1)
        expect(rail.x + rail.width).toBeLessThan(stage.x)
        expect(rail.height).toBeLessThanOrEqual(stage.height + 1)
        expect(information.x).toBeCloseTo(gallery.x, 0)
        expect(information.width).toBeCloseTo(gallery.width, 0)
      } else {
        expect(purchase.y).toBeGreaterThanOrEqual(gallery.y + gallery.height)
        expect(rail.y).toBeGreaterThanOrEqual(stage.y + stage.height)
        await expect(page.getByTestId('footer-actions').getByTestId('market-detail-buy')).toBeVisible()
      }
      for (const id of ['market-detail-add-cart', 'market-detail-buy']) {
        const label = await page.getByTestId(id).evaluate((element) => {
          const text = element.shadowRoot?.querySelector('.label')
          return text ? { width: text.clientWidth, content: text.scrollWidth } : null
        })
        expect(label).not.toBeNull()
        expect(label!.content).toBeLessThanOrEqual(label!.width + 1)
      }
      await page.screenshot({ path: info.outputPath(`product-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
      if (width < 1024) {
        await page.getByTestId('market-detail-sku-994803').scrollIntoViewIfNeeded()
        await page.screenshot({ path: info.outputPath(`product-options-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
      }
    }
  }
  expect(errors).toEqual([])
  await expect(page.getByTestId('market-detail-page').getByRole('link', { name: '购物车' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: '商城导航', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('market-detail-navigation')).toHaveCount(0)
})

test('gallery previews, variant prices and quantities preserve the purchase state', async ({ page }) => {
  const errors = await openProduct(page)
  await expect(page.getByTestId('market-detail-title')).toBeVisible()
  await expect(page.getByTestId('market-detail-subtotal')).toHaveCount(0)
  const price = page.getByTestId('market-detail-price')
  const money = price.locator('[data-price-amount="money"]').first()
  const points = price.locator('[data-price-amount="points"]')
  const original = page.getByTestId('market-detail-original-price').locator('[data-price-amount="money"]')
  await page.getByTestId('market-detail-quantity-plus').click()
  await expect(money).toHaveText('34')
  await page.getByTestId('market-detail-sku-994803').click()
  await expect(page.getByTestId('market-detail-quantity')).toHaveText('1')
  await expect(money).toHaveText('25')
  await expect(points).toHaveText('2500')
  await expect(price).toHaveAttribute('aria-label', '1 件商品合计 ¥25.00 或 2500 积分，不含运费与结算优惠')
  await expect(original).toHaveText('30')
  await expect(page.getByTestId('market-detail-cover')).toHaveAttribute('src', images[1]!)
  await page.getByTestId('market-detail-quantity-plus').click()
  await expect(money).toHaveText('50')
  await expect(points).toHaveText('5000')
  await expect(original).toHaveText('60')
  await expect(page.getByTestId('market-detail-subtotal')).toHaveCount(0)
  await expect(page.getByTestId('market-detail-quantity-plus')).toBeDisabled()
  await expect(page.getByTestId('market-detail-sku-994804')).toBeDisabled()
  const firstThumbnail = page.getByTestId('market-detail-gallery-0')
  await page.getByTestId('market-detail-gallery-1').focus()
  await page.keyboard.press('Shift+Tab')
  await expect(firstThumbnail).toBeFocused()
  await expect(firstThumbnail).toHaveCSS('outline-style', 'solid')
  await firstThumbnail.press('Enter')
  await expect(firstThumbnail).toHaveAttribute('aria-current', 'true')
  const preview = page.getByTestId('market-detail-image-preview')
  await preview.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.image-lightbox__image')).toHaveAttribute('src', images[1]!)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(preview).toBeFocused()
  await expect(money).toHaveText('50')
  await expect(points).toHaveText('5000')
  expect(errors).toEqual([])
})

test('parameters belong to the purchase panel while reviews and description remain below the gallery', async ({ page }) => {
  const detail = product({ description: '商品说明。\n'.repeat(60) })
  await openProduct(page, detail)
  const parameters = page.getByTestId('market-detail-purchase').getByTestId('market-detail-attributes')
  await expect(parameters).toBeVisible()
  await expect(page.getByTestId('market-detail-attributes')).toHaveCount(1)
  await expect(parameters.locator('dt')).toHaveText(['材质', '工艺', '尺寸'])
  await expect(parameters.locator('dd')).toHaveText(['亚克力色纸', '光栅', '10×10cm'])
  await expect(page.getByTestId('market-detail-navigation')).toHaveCount(0)
  await page.getByTestId('product-evaluations-empty').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('product-evaluations-empty')).toBeVisible()
  await expect(page.getByTestId('product-evaluations-filters')).toHaveCount(0)
  await expect(page.getByTestId('market-detail-information').getByTestId('market-detail-description')).toContainText('商品说明。')
})

test('image failure preserves the gallery count and supports retry', async ({ page }) => {
  let failed = true
  await openProduct(page, product(), { failImage: () => failed })
  await expect(page.getByTestId('market-detail-image-retry')).toBeVisible()
  await expect(page.getByTestId('market-detail-gallery').getByRole('button')).toHaveCount(2)
  failed = false
  await page.getByTestId('market-detail-image-retry').click()
  await expect(page.getByTestId('market-detail-cover')).toHaveJSProperty('naturalWidth', 800)
  await page.getByTestId('market-detail-image-preview').click()
  await expect(page.locator('.image-lightbox__image')).toHaveJSProperty('naturalWidth', 800)
})

test('sparse and sold-out products keep truthful states and no blank sections', async ({ page }) => {
  const errors = await openProduct(page, product({ imageUrls: [], coverUrl: null, skus: [], soldOut: true, description: null, attributes: [] }))
  await expect(page.getByText('暂无商品图片', { exact: true })).toBeVisible()
  await expect(page.getByTestId('market-detail-gallery')).toHaveCount(0)
  await expect(page.getByTestId('market-detail-attributes')).toHaveCount(0)
  await expect(page.getByTestId('market-detail-description')).toHaveCount(0)
  await expect(page.getByTestId('market-detail-add-cart').getByRole('button')).toBeDisabled()
  await expect(page.getByTestId('market-detail-buy').getByRole('button')).toBeDisabled()
  await expect(page.getByTestId('market-detail-favorite').getByRole('button')).toBeEnabled()
  expect(errors).toEqual([])
})

test('loading uses the final column widths and a product failure can be retried', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  let failed = true
  await openProduct(page, product(), { delayProduct: gate, failProduct: () => failed })
  const skeleton = page.getByTestId('market-detail-skeleton')
  await expect(skeleton).toBeVisible()
  const before = (await skeleton.locator(':scope > div').first().boundingBox())!
  release()
  await expect(page.getByTestId('market-detail-retry')).toBeVisible()
  failed = false
  await page.getByTestId('market-detail-retry').click()
  await expect(page.getByTestId('market-detail-title')).toBeVisible()
  const after = (await page.getByTestId('product-image-gallery').boundingBox())!
  expect(after.width).toBeCloseTo(before.width, 0)
})

test('long names, many images and enlarged text remain usable', async ({ page }, info) => {
  const detail = product()
  detail.title = '收藏系列：' + '光栅亚克力色纸与纪念卡组合套装'.repeat(4)
  detail.imageUrls = Array.from({ length: 20 }, (_, index) => `/product-layout-${index}.svg`)
  detail.skus = Array.from({ length: 12 }, (_, index) => ({ ...detail.skus[0]!, id: String(995000 + index), displayName: `第 ${index + 1} 款 · 限量纪念款搭配展示底座与专属包装`, position: index }))
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 320 : 1440, height: 1000 })
  const errors = await openProduct(page, detail)
  await expect(page.getByTestId('market-detail-title')).toBeVisible()
  await page.locator('html').evaluate((element) => { element.style.fontSize = '125%' })
  await expect(page.getByTestId('market-detail-gallery').getByRole('button')).toHaveCount(20)
  expect(await page.getByTestId('market-detail-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  await page.getByTestId('market-detail-gallery-19').click()
  await expect(page.getByTestId('market-detail-cover')).toHaveAttribute('src', '/product-layout-19.svg')
  await page.getByTestId('market-detail-sku-995011').click()
  await expect(page.getByTestId('market-detail-sku-995011')).toHaveAttribute('aria-pressed', 'true')
  const option = page.getByTestId('market-detail-sku-995011')
  expect(await option.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  await expect(page.getByTestId('market-detail-purchase')).toHaveCSS('position', 'static')
  await page.screenshot({ path: info.outputPath('product-many-variants.png'), scale: 'css', animations: 'disabled' })
  expect(errors).toEqual([])
})

test('a short purchase panel stays beside the details and releases when the viewport is too short', async ({ page }, info) => {
  test.skip(info.project.name.includes('mobile'), 'The mobile page uses the shared footer actions.')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await openProduct(page, product({ description: '商品使用和保养说明。\n'.repeat(60) }))
  const purchase = page.getByTestId('market-detail-purchase')
  await expect(purchase).toHaveCSS('position', 'sticky')
  await page.getByTestId('market-detail-description').scrollIntoViewIfNeeded()
  const main = (await page.getByTestId('app-content').boundingBox())!
  const padding = await page.getByTestId('app-content').evaluate(element => parseFloat(getComputedStyle(element).paddingTop))
  const panel = (await purchase.boundingBox())!
  const information = (await page.getByTestId('market-detail-information').boundingBox())!
  expect(panel.y).toBeCloseTo(main.y + padding, 0)
  expect(panel.x).toBeGreaterThan(information.x + information.width)
  await expect(page.getByTestId('market-detail-buy')).toBeInViewport()
  await page.setViewportSize({ width: 1440, height: 500 })
  await expect(purchase).toHaveCSS('position', 'static')
  await page.getByTestId('market-detail-buy').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('market-detail-buy')).toBeInViewport()
})

test('price numbers interpolate in both directions and settle on the latest quantity', async ({ page }, info) => {
  await openProduct(page, product(), { reducedMotion: 'no-preference' })
  await expect(page.getByTestId('market-detail-title')).toBeVisible()
  const changed = await page.evaluate(async () => {
    const plus = document.querySelector<HTMLElement>('[data-testid="market-detail-quantity-plus"]')!
    const minus = document.querySelector<HTMLElement>('[data-testid="market-detail-quantity-minus"]')!
    const price = document.querySelector<HTMLElement>('[data-testid="market-detail-price"]')!
    const text = price.querySelector<HTMLElement>('[data-price-amount="money"]')!
    async function record(button: HTMLElement, target: number, interrupt = false) {
      const samples: number[] = []
      const y = text.getBoundingClientRect().y
      let maxDisplacement = 0
      const started = performance.now()
      let interrupted = false
      button.click()
      while (performance.now() - started < 2000) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
        const current = Number(text.textContent)
        samples.push(current)
        maxDisplacement = Math.max(maxDisplacement, Math.abs(text.getBoundingClientRect().y - y))
        if (interrupt && !interrupted && performance.now() - started >= 100) {
          plus.click()
          interrupted = true
        }
        if ((!interrupt || interrupted) && current === target && performance.now() - started >= 400) break
      }
      return { samples, maxDisplacement }
    }
    return { up: await record(plus, 34), down: await record(minus, 17), interrupted: await record(plus, 51, true) }
  })
  await info.attach('price-animation-samples', { body: JSON.stringify(changed), contentType: 'application/json' })
  expect(changed.up.samples.some(value => value > 17 && value < 34)).toBe(true)
  expect(changed.up.samples.at(-1)).toBe(34)
  expect(changed.down.samples.some(value => value > 17 && value < 34)).toBe(true)
  expect(changed.down.samples.at(-1)).toBe(17)
  expect(changed.interrupted.samples.at(-1)).toBe(51)
  expect(changed.interrupted.samples.every(value => value >= 17 && value <= 51)).toBe(true)
  for (const transition of Object.values(changed)) expect(transition.maxDisplacement).toBeLessThan(0.5)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await page.getByTestId('market-detail-quantity-minus').click()
  const value = await page.getByTestId('market-detail-price').locator('[data-price-amount="money"]').evaluate(element => element.textContent)
  expect(value).toBe('34')
})

test('currency symbols and the variant switch stay aligned in light and dark themes', async ({ page }, info) => {
  await openProduct(page)
  await page.getByTestId('market-detail-sku-994803').click()
  const price = page.getByTestId('market-detail-price')
  const currency = price.locator('[data-price-currency="money"]').first()
  const amount = price.locator('[data-price-amount="money"]').first()
  const points = price.locator('[data-price-currency="points"]')
  const toggle = page.getByTestId('market-detail-sku-view-toggle')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await price.scrollIntoViewIfNeeded()
      await expect(points).toBeVisible()
      expect(await currency.evaluate(element => parseFloat(getComputedStyle(element).fontSize)))
        .toBeLessThan(await amount.evaluate(element => parseFloat(getComputedStyle(element).fontSize)))
      await expect(toggle).toHaveCSS('border-top-width', '1px')
      expect(await toggle.evaluate(element => parseFloat(getComputedStyle(element).borderRadius))).toBeGreaterThan(16)
      await page.screenshot({ path: info.outputPath(`product-price-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
  await page.getByTestId('market-detail-sku-view-list').click()
  await expect(page.getByTestId('market-detail-sku-view-list')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('market-detail-skus')).toBeVisible()
})

test('points-only prices use the points icon and animate the integer amount', async ({ page }) => {
  const detail = product()
  detail.skus = [{ ...detail.skus[0]!, priceAmount: null, acceptsMoney: false, pricePoints: 100, acceptsPoints: true }]
  await openProduct(page, detail, { reducedMotion: 'no-preference' })
  const price = page.getByTestId('market-detail-price')
  await expect(price.locator('[data-price-amount="points"]')).toHaveText('100')
  await expect(price.locator('[data-price-currency="money"]')).toHaveCount(0)
  const samples = await page.evaluate(async () => {
    const value = document.querySelector('[data-testid="market-detail-price"] [data-price-amount="points"]')!
    document.querySelector<HTMLElement>('[data-testid="market-detail-quantity-plus"]')!.click()
    const started = performance.now()
    const values: number[] = []
    while (performance.now() - started < 2000) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      const current = Number(value.textContent)
      values.push(current)
      if (current === 200) break
    }
    return values
  })
  expect(samples.some(value => value > 100 && value < 200)).toBe(true)
  expect(samples.every(Number.isInteger)).toBe(true)
  expect(samples.at(-1)).toBe(200)
  await expect(price).toHaveAttribute('aria-label', '2 件商品合计 200 积分，不含运费与结算优惠')
})
