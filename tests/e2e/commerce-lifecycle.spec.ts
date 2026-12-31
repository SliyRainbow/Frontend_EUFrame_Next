import { gotoHydrated, readActionData, readResponseText, reloadHydrated } from '../fixtures/live-action'
import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires disposable commerce accounts and opening wallet funds')

/** Supports both native dialog controls and Material Web shadow-DOM fields. */
async function field(page: Page, id: string, value: string): Promise<void> {
  const input = page.locator(`[data-testid="${id}"]:is(input, textarea), [data-testid="${id}"] :is(input, textarea)`)
  await input.click()
  await input.fill(value)
  await expect(input).toHaveValue(value)
}

async function actionResponse(page: Page, method: string, path: string, click: () => Promise<void>) {
  const pending = page.waitForResponse(response => response.request().method() === method
    && new URL(response.url()).pathname === path)
  await click()
  const response = await pending
  expect(response.ok(), `${path}: ${await readResponseText(response)}`).toBe(true)
  return response
}

async function action(page: Page, method: string, path: string, click: () => Promise<void>) {
  const response = await actionResponse(page, method, path, click)
  return readActionData(response)
}

test('merchant approval, listing, purchase, fulfillment, evaluation and refund preserve inventory and money', async ({ page: buyer, browser, baseURL }, info) => {
  test.setTimeout(240_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const contextOptions = { baseURL, locale: 'zh-CN', viewport: buyer.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch),
    userAgent: info.project.use.userAgent, deviceScaleFactor: info.project.use.deviceScaleFactor }
  const sellerContext = await browser.newContext(contextOptions)
  const adminContext = await browser.newContext(contextOptions)
  const seller = await sellerContext.newPage()
  const admin = await adminContext.newPage()
  const errors: string[] = []
  for (const page of [buyer, seller, admin]) {
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(15_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
  }
  try {
    await loginLiveFixture(seller, `acceptance_seller_${device}`)
    await gotoHydrated(seller, '/account/merchant')
    await field(seller, 'account-merchant-shop-name', `验收店铺 ${device}`)
    await field(seller, 'account-merchant-intended-products', '合成测试商品，仅用于隔离数据库验收。')
    const application = await action(seller, 'POST', '/api/v1/commerce/merchants/applications',
      () => seller.getByTestId('account-merchant-submit').click())
    await expect(seller.getByTestId('account-merchant-status')).toBeVisible()

    await loginLiveFixture(admin, `acceptance_admin_${device}`)
    await gotoHydrated(admin, '/admin/commerce/merchant-applications')
    await admin.getByTestId(`admin-merchant-approve-${application.id}`).click()
    await expect(admin.getByTestId(`admin-merchant-approve-${application.id}`)).toHaveCount(0)
    await reloadHydrated(seller)
    await expect(seller.getByTestId('account-merchant-credential')).toBeVisible()
    if (device === 'mobile') await seller.getByTestId('topbar-mobile-menu').click()
    const sidebar = seller.getByTestId(device === 'mobile' ? 'mobile-sidebar-drawer' : 'desktop-sidebar-region')
    await sidebar.getByTestId('user-menu-trigger').click()
    await seller.getByTestId('user-menu-merchant').click()
    await expect(seller).toHaveURL(/\/merchant$/)

    await gotoHydrated(seller, '/merchant/products')
    await seller.getByTestId('merchant-products-create').click()
    await expect(seller).toHaveURL(/\/merchant\/products\/new$/)
    const title = `事务验收商品 ${device}`
    await field(seller, 'merchant-products-title', title)
    await field(seller, 'product-single-sku-name', '标准规格')
    await field(seller, 'product-single-price-amount', '10.00')
    await field(seller, 'product-single-price-points', '100')
    await field(seller, 'product-single-stock', '5')
    const product = await action(seller, 'POST', '/api/v1/commerce/merchant/products/workspace',
      () => seller.getByTestId('merchant-products-submit-listing').click())
    const stocked = product
    expect(stocked.skus[0].stockQuantity).toBe(5)
    await gotoHydrated(admin, '/admin/commerce/products')
    await admin.getByTestId(`admin-products-approve-${product.id}`).click()
    await expect(admin.getByTestId(`admin-products-approve-${product.id}`)).toHaveCount(0)

    await loginLiveFixture(buyer, `acceptance_buyer_${device}`)
    await gotoHydrated(buyer, '/account/addresses')
    await buyer.getByTestId('account-addresses-create').click()
    for (const [suffix, value] of Object.entries({ 'receiver-name': '验收买家', 'receiver-phone': '13800000000',
      'province': '浙江省', 'city': '杭州市', 'district': '西湖区', 'detail': '隔离测试地址 1 号' })) {
      await field(buyer, `account-address-${suffix}`, value)
    }
    await buyer.getByTestId('account-address-submit').click()
    await expect(buyer.getByTestId('account-address-dialog')).toHaveCount(0)

    async function purchase(method: 'balance' | 'points' = 'balance', fromCart = false): Promise<string> {
      if (fromCart) await buyer.getByTestId('cart-checkout').click()
      else {
        await gotoHydrated(buyer, `/market/${product.id}`)
        await expect(buyer.getByTestId('market-detail-title')).toHaveText(title)
        await buyer.getByTestId('market-detail-buy').click()
      }
      await buyer.getByTestId(`checkout-pay-${method}`).click()
      const orders = await action(buyer, 'POST', '/api/v1/checkouts',
        () => buyer.getByTestId('checkout-submit').click())
      expect(orders).toHaveLength(1)
      const id = String(orders[0].id)
      await expect(buyer).toHaveURL(new RegExp(`/account/orders\\?orderId=${id}$`))
      await expect(buyer.getByTestId('order-detail-payment-method')).toHaveText(method === 'points' ? '积分' : '余额')
      return id
    }

    const firstOrder = await purchase()
    const forbidden = await admin.request.get(`/api/v1/commerce/orders/${firstOrder}`)
    expect(forbidden.status()).toBe(404)
    await gotoHydrated(seller, `/merchant/orders?orderId=${firstOrder}`)
    await seller.getByTestId('merchant-order-detail-ship').click()
    await field(seller, 'merchant-order-detail-carrier', '测试承运商')
    await field(seller, 'merchant-order-detail-tracking-no', 'TEST202611060001')
    await seller.getByTestId('merchant-order-detail-ship-confirm').click()
    await expect(seller.getByTestId('merchant-order-detail-shipment')).toBeVisible()
    await reloadHydrated(buyer)
    await buyer.getByTestId('order-detail-confirm-receipt').click()
    await expect(buyer.getByTestId('order-detail-status')).toHaveText('已完成')
    const detail = (await (await buyer.request.get(`/api/v1/commerce/orders/${firstOrder}`)).json()).data
    await buyer.getByTestId(`order-line-evaluate-${detail.order.lines[0].id}`).click()
    await buyer.getByTestId('evaluation-star-5').click()
    await field(buyer, 'order-evaluation-content', '真实页面与隔离后端的交易验收评价。')
    await buyer.getByTestId('order-evaluation-submit').click()
    await expect(buyer.getByTestId(`order-line-evaluation-${detail.order.lines[0].id}`)).toContainText('交易验收评价')

    const secondOrder = await purchase()
    await buyer.getByTestId('order-detail-request-after-sale').click()
    await field(buyer, 'after-sale-request-reason', '验收未发货退款，核对原路退回余额和库存。')
    const afterSale = await action(buyer, 'POST', '/api/v1/commerce/claims',
      () => buyer.getByTestId('after-sale-request-submit').click())
    expect(String(afterSale.orderId)).toBe(secondOrder)
    await gotoHydrated(seller, `/merchant/after-sales/${afterSale.id}`)
    await seller.getByTestId('merchant-after-sale-approve').click()
    await seller.getByTestId('merchant-after-sale-approve-confirm').click()
    await expect(seller.getByTestId('merchant-after-sale-status')).toHaveText('已退款')
    const stock = (await (await seller.request.get(`/api/v1/commerce/merchant/products/${product.id}`)).json()).data
    expect(stock.skus[0].stockQuantity).toBe(4)
    const wallet = (await (await buyer.request.get('/api/v1/me/profile')).json()).data
    expect(Number(wallet.balance)).toBe(90)
    await reloadHydrated(buyer)
    await expect(buyer.getByTestId('after-sale-detail-status')).toHaveText('已退款')

    await test.step('seller configures shipping, return address and combined promotions', async () => {
      await gotoHydrated(seller, '/merchant/settings')
      await field(seller, 'merchant-shipping-feeAmount', '2.00')
      await field(seller, 'merchant-shipping-feePoints', '10')
      await action(seller, 'PUT', '/api/v1/commerce/merchant/shipping',
        () => seller.getByTestId('merchant-shipping-save').click())
      for (const [key, value] of Object.entries({ receiverName: '测试店主', receiverPhone: '13800000001',
        province: '浙江省', city: '杭州市', district: '西湖区', detail: '隔离退货地址 2 号' })) {
        await field(seller, `merchant-return-address-${key}`, value)
      }
      await action(seller, 'PUT', '/api/v1/commerce/merchant/returns/address',
        () => seller.getByTestId('merchant-return-address-save').click())
      await gotoHydrated(seller, '/merchant/promotions')
      await expect(seller.getByTestId('mascot-recall-button')).toHaveCount(0)
      await field(seller, 'merchant-spend-discount-threshold-0', '8.00')
      await field(seller, 'merchant-spend-discount-discount-0', '1.00')
      await expect(seller.getByTestId('merchant-spend-discount-preview')).toContainText('8')
      await expect.poll(() => seller.getByTestId('merchant-spend-discount-save')
        .evaluate(element => !(element as HTMLElement & { disabled: boolean }).disabled)).toBe(true)
      await action(seller, 'PUT', '/api/v1/commerce/merchant/discount',
        () => seller.getByTestId('merchant-spend-discount-save').click())
      await gotoHydrated(seller, '/merchant/products')
      await seller.getByTestId(`merchant-products-product-discount-${product.id}`).click()
      await field(seller, 'merchant-product-discount-tenths', '8')
      await action(seller, 'PUT', `/api/v1/commerce/merchant/products/${product.id}/discount`,
        () => seller.getByTestId('merchant-product-discount-save').click())
    })

    await test.step('cart removal, points payment and refund preserve points and stock', async () => {
      await gotoHydrated(buyer, `/market/${product.id}`)
      const removed = await action(buyer, 'POST', '/api/v1/commerce/cart/items',
        () => buyer.getByTestId('market-detail-add-cart').click())
      await gotoHydrated(buyer, '/market/cart')
      const removal = await actionResponse(buyer, 'DELETE', '/api/v1/commerce/cart/items',
        () => buyer.getByTestId(`cart-remove-${removed.itemId}`).click())
      expect(removal.status()).toBe(204)
      expect(await readResponseText(removal)).toBe('')
      await expect(buyer.getByTestId(`cart-item-${removed.itemId}`)).toHaveCount(0)
      await gotoHydrated(buyer, `/market/${product.id}`)
      await action(buyer, 'POST', '/api/v1/commerce/cart/items', () => buyer.getByTestId('market-detail-add-cart').click())
      await gotoHydrated(buyer, '/market/cart')
      await buyer.getByTestId('cart-select-all').click()
      const pointsOrder = await purchase('points', true)
      const bought = (await (await buyer.request.get(`/api/v1/commerce/orders/${pointsOrder}`)).json()).data.order
      expect(bought.totalPoints).toBe(90)
      expect(Number(bought.shippingPoints)).toBe(10)
      expect((await (await buyer.request.get('/api/v1/commerce/cart')).json()).data).toEqual([])
      expect(Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.points)).toBe(910)
      await buyer.getByTestId('order-detail-request-after-sale').click()
      await field(buyer, 'after-sale-request-reason', '积分与运费原路退回验收。')
      const refund = await action(buyer, 'POST', '/api/v1/commerce/claims',
        () => buyer.getByTestId('after-sale-request-submit').click())
      expect(refund.refundPoints).toBe(90)
      await gotoHydrated(seller, `/merchant/after-sales/${refund.id}`)
      await seller.getByTestId('merchant-after-sale-approve').click()
      await seller.getByTestId('merchant-after-sale-approve-confirm').click()
      await expect(seller.getByTestId('merchant-after-sale-status')).toHaveText('已退款')
      expect(Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.points)).toBe(1000)
      const replenished = (await (await seller.request.get(`/api/v1/commerce/merchant/products/${product.id}`)).json()).data
      expect(replenished.skus[0].stockQuantity).toBe(4)
    })

    await test.step('discounted shipped order requires return before refund', async () => {
      const returnOrder = await purchase()
      const bought = (await (await buyer.request.get(`/api/v1/commerce/orders/${returnOrder}`)).json()).data.order
      expect(Number(bought.totalAmount)).toBe(9)
      expect(Number(bought.shippingAmount)).toBe(2)
      expect(Number(bought.discountAmount)).toBe(1)
      await gotoHydrated(seller, `/merchant/orders?orderId=${returnOrder}`)
      await seller.getByTestId('merchant-order-detail-ship').click()
      await field(seller, 'merchant-order-detail-carrier', '测试承运商')
      await field(seller, 'merchant-order-detail-tracking-no', 'OUTBOUND-TEST')
      await action(seller, 'POST', `/api/v1/commerce/merchant/orders/${returnOrder}/ship`,
        () => seller.getByTestId('merchant-order-detail-ship-confirm').click())
      await reloadHydrated(buyer)
      await buyer.getByTestId('order-detail-request-after-sale').click()
      await buyer.getByTestId('after-sale-request-type-return_and_refund').click()
      await field(buyer, 'after-sale-request-reason', '已发货退货退款验收。')
      const refund = await action(buyer, 'POST', '/api/v1/commerce/claims',
        () => buyer.getByTestId('after-sale-request-submit').click())
      expect(Number(refund.refundAmount)).toBe(9)
      await gotoHydrated(seller, `/merchant/after-sales/${refund.id}`)
      await seller.getByTestId('merchant-after-sale-approve').click()
      await action(seller, 'POST', `/api/v1/commerce/merchant/claims/${refund.id}/approve`,
        () => seller.getByTestId('merchant-after-sale-approve-confirm').click())
      await reloadHydrated(buyer)
      await expect(buyer.getByTestId('after-sale-detail-return-address')).toContainText('隔离退货地址 2 号')
      await field(buyer, 'after-sale-detail-return-carrier', '测试退货承运商')
      await field(buyer, 'after-sale-detail-return-tracking-no', 'RETURN-TEST')
      await buyer.getByTestId('after-sale-detail-return-submit').click()
      await expect(buyer.getByTestId('after-sale-detail-return-shipment')).toBeVisible()
      const notices = (await (await seller.request.get('/api/v1/messages/notifications?size=50')).json()).data.list
      const returnNotice = notices.find((notice: { type: string, payload: { afterSaleId: string } }) =>
        notice.type === 'MERCHANT_AFTER_SALE_RETURN_SHIPPED' && notice.payload.afterSaleId === String(refund.id))
      expect(returnNotice).toBeDefined()
      await gotoHydrated(seller, '/messages')
      await seller.getByTestId('messages-tab-interactions').click()
      await expect(seller.getByTestId(`notification-${returnNotice.id}`)).toContainText('RETURN-TEST')
      await seller.getByTestId(`notification-${returnNotice.id}`).click()
      await expect(seller).toHaveURL(new RegExp(`/merchant/after-sales/${refund.id}$`))
      await reloadHydrated(seller)
      await seller.getByTestId('merchant-after-sale-receive').click()
      await seller.getByTestId('merchant-after-sale-receive-confirm').click()
      await expect(seller.getByTestId('merchant-after-sale-status')).toHaveText('已退款')
      expect(Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.balance)).toBe(90)
      // Existing domain policy: only never-shipped refunds restock automatically. Returned
      // physical goods remain outside saleable stock until the merchant checks and adjusts it.
      const returned = (await (await seller.request.get(`/api/v1/commerce/merchant/products/${product.id}`)).json()).data
      expect(returned.skus[0].stockQuantity).toBe(3)
    })

    await test.step('unavailable cash channels disable submission; an unpaid checkout can be cancelled', async () => {
      await gotoHydrated(buyer, `/market/${product.id}`)
      const [quoteResponse] = await Promise.all([
        buyer.waitForResponse(response => response.request().method() === 'POST'
          && new URL(response.url()).pathname === '/api/v1/commerce/orders/quote'),
        buyer.getByTestId('market-detail-buy').click()
      ])
      expect(quoteResponse.status()).toBe(200)
      await buyer.getByTestId('checkout-pay-cash').click()
      await expect(buyer.getByTestId('checkout-submit')).toHaveJSProperty('disabled', true)
      const channels = await buyer.request.get('/api/v1/commerce/payments/channels')
      expect((await channels.json()).data).toEqual([])

      // A client may stop after confirming its quote, before initiating a payment.
      const quotes = (await quoteResponse.json()).data
      const receipt = await buyer.request.post('/api/v1/checkouts', {
        headers: { 'X-EUFrame-CSRF': '1', 'Idempotency-Key': crypto.randomUUID() },
        data: {
          ...quoteResponse.request().postDataJSON(),
          confirmedTotals: quotes.map(({ merchantId, totalAmount, totalPoints }: {
            merchantId: string | number
            totalAmount: string | number
            totalPoints: string | number
          }) => ({ merchantId, totalAmount, totalPoints }))
        }
      })
      expect(receipt.status(), await receipt.text()).toBe(200)
      const orders = (await receipt.json()).data
      expect(orders).toHaveLength(1)
      const unpaid = orders[0].id
      await gotoHydrated(buyer, `/account/orders/${unpaid}`)
      await expect(buyer.getByTestId('order-detail-status')).toHaveText('待支付')
      await buyer.getByTestId('order-detail-cancel').click()
      await buyer.getByTestId('order-detail-cancel-confirm').click()
      await expect(buyer.getByTestId('order-detail-status')).toHaveText('已取消')
      const cancelled = (await (await buyer.request.get(`/api/v1/commerce/orders/${unpaid}`)).json()).data.order
      expect(cancelled.paymentMethod).toBeNull()
      const finalStock = (await (await seller.request.get(`/api/v1/commerce/merchant/products/${product.id}`)).json()).data
      expect(finalStock.skus[0].stockQuantity).toBe(3)
    })

    await test.step('merchant rejection, withdrawal and platform intervention refund the buyer', async () => {
      const disputedOrder = await purchase()
      async function requestRefund(reason: string) {
        await gotoHydrated(buyer, `/account/orders/${disputedOrder}`)
        await buyer.getByTestId('order-detail-request-after-sale').click()
        await field(buyer, 'after-sale-request-reason', reason)
        return action(buyer, 'POST', '/api/v1/commerce/claims', () => buyer.getByTestId('after-sale-request-submit').click())
      }
      const withdrawn = await requestRefund('先撤回再重新提交。')
      await buyer.getByTestId('after-sale-detail-withdraw').click()
      await action(buyer, 'POST', `/api/v1/commerce/claims/${withdrawn.id}/withdraw`,
        () => buyer.getByTestId('after-sale-withdraw-confirm').click())
      await expect(buyer.getByTestId('after-sale-detail-status')).toHaveText('已撤回')
      const disputed = await requestRefund('平台介入原路退款验收。')
      await gotoHydrated(seller, `/merchant/after-sales/${disputed.id}`)
      await seller.getByTestId('merchant-after-sale-reject').click()
      await field(seller, 'merchant-after-sale-reject-note', '合成争议，交平台核对。')
      await action(seller, 'POST', `/api/v1/commerce/merchant/claims/${disputed.id}/reject`,
        () => seller.getByTestId('merchant-after-sale-reject-confirm').click())
      await reloadHydrated(buyer)
      await buyer.getByTestId('after-sale-detail-escalate').click()
      await action(buyer, 'POST', `/api/v1/commerce/claims/${disputed.id}/escalate`,
        () => buyer.getByTestId('after-sale-escalate-confirm').click())
      await gotoHydrated(admin, `/admin/commerce/after-sales?id=${disputed.id}`)
      await expect(admin.getByTestId('admin-after-sale-rejection')).toContainText('合成争议')
      await admin.getByTestId('admin-after-sale-uphold').click()
      await action(admin, 'POST', `/api/v1/admin/commerce/claims/${disputed.id}/uphold`,
        () => admin.getByTestId('admin-after-sale-confirm').click())
      await reloadHydrated(buyer)
      await expect(buyer.getByTestId('after-sale-detail-status')).toHaveText('已退款')
      expect(Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.balance)).toBe(90)
    })

    await test.step('completed points order waits for settlement without becoming cash income', async () => {
      const pointsOrder = await purchase('points')
      await gotoHydrated(seller, `/merchant/orders?orderId=${pointsOrder}`)
      await seller.getByTestId('merchant-order-detail-ship').click()
      await field(seller, 'merchant-order-detail-carrier', '积分订单承运商')
      await field(seller, 'merchant-order-detail-tracking-no', 'POINTS-SETTLEMENT')
      await action(seller, 'POST', `/api/v1/commerce/merchant/orders/${pointsOrder}/ship`,
        () => seller.getByTestId('merchant-order-detail-ship-confirm').click())
      await reloadHydrated(buyer)
      await buyer.getByTestId('order-detail-confirm-receipt').click()
      await expect(buyer.getByTestId('order-detail-status')).toHaveText('已完成')
      expect(Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.points)).toBe(910)
      await gotoHydrated(buyer, '/account/orders')
      const filtered = buyer.waitForResponse(response => response.request().method() === 'GET'
        && new URL(response.url()).pathname === '/api/v1/me/orders'
        && new URL(response.url()).searchParams.get('status') === 'FULFILLED')
      await buyer.getByTestId('orders-filter-fulfilled').click()
      const page = (await (await filtered).json()).data
      expect(page.totalElements).toBe(2)
      await expect(buyer.getByTestId(`orders-card-${pointsOrder}`)).toBeVisible()
      expect(page.content.every((entry: { kind: string, order: { status: string } }) => entry.kind === 'SHOP' && entry.order.status === 'FULFILLED')).toBe(true)
    })

    await test.step('two-shop checkout splits ownership and refunds each shop independently', async () => {
      const secondContext = await browser.newContext(contextOptions)
      try {
        const otherSeller = await secondContext.newPage()
        await loginLiveFixture(otherSeller, `acceptance_seller2_${device}`)
        await gotoHydrated(otherSeller, '/account/merchant')
        await field(otherSeller, 'account-merchant-shop-name', `拆单第二店 ${device}`)
        await field(otherSeller, 'account-merchant-intended-products', '隔离拆单验收商品。')
        const application = await action(otherSeller, 'POST', '/api/v1/commerce/merchants/applications',
          () => otherSeller.getByTestId('account-merchant-submit').click())
        await gotoHydrated(admin, '/admin/commerce/merchant-applications')
        await admin.getByTestId(`admin-merchant-approve-${application.id}`).click()
        await expect(admin.getByTestId(`admin-merchant-approve-${application.id}`)).toHaveCount(0)
        await gotoHydrated(otherSeller, '/merchant/products')
        await otherSeller.getByTestId('merchant-products-create').click()
        await expect(otherSeller).toHaveURL(/\/merchant\/products\/new$/)
        await field(otherSeller, 'merchant-products-title', `第二店商品 ${device}`)
        await field(otherSeller, 'product-single-sku-name', '积分规格')
        await field(otherSeller, 'product-single-price-points', '100')
        await field(otherSeller, 'product-single-stock', '2')
        await expect(otherSeller.getByTestId('merchant-products-title').locator('input')).toHaveValue(`第二店商品 ${device}`)
        await expect(otherSeller.getByTestId('merchant-products-submit-listing')).toHaveJSProperty('disabled', false)
        const otherProduct = await action(otherSeller, 'POST', '/api/v1/commerce/merchant/products/workspace',
          () => otherSeller.getByTestId('merchant-products-submit-listing').click())
        await gotoHydrated(admin, '/admin/commerce/products')
        await admin.getByTestId(`admin-products-approve-${otherProduct.id}`).click()
        await expect(admin.getByTestId(`admin-products-approve-${otherProduct.id}`)).toHaveCount(0)
        for (const item of [product, otherProduct]) {
          await gotoHydrated(buyer, `/market/${item.id}`)
          await action(buyer, 'POST', '/api/v1/commerce/cart/items', () => buyer.getByTestId('market-detail-add-cart').click())
        }
        await gotoHydrated(buyer, '/market/cart')
        await buyer.getByTestId('cart-select-all').click()
        await buyer.getByTestId('cart-checkout').click()
        await buyer.getByTestId('checkout-pay-points').click()
        const split = await action(buyer, 'POST', '/api/v1/checkouts', () => buyer.getByTestId('checkout-submit').click())
        expect(split).toHaveLength(2)
        expect(new Set(split.map((order: { merchantId: string }) => String(order.merchantId))).size).toBe(2)
        await expect(buyer).toHaveURL(/\/account\/orders$/)
        await expect.poll(async () => Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.points)).toBe(720)
        for (const order of split) {
          const isFirst = String(order.merchantId) === String(product.merchantId)
          const owner = isFirst ? seller : otherSeller
          const stranger = isFirst ? otherSeller : seller
          expect((await stranger.request.get(`/api/v1/commerce/merchant/orders/${order.id}`)).status()).toBe(404)
          await gotoHydrated(buyer, `/account/orders/${order.id}`)
          await expect(buyer.getByTestId('order-detail-payment-method')).toHaveText('积分')
          await buyer.getByTestId('order-detail-request-after-sale').click()
          await field(buyer, 'after-sale-request-reason', '拆单后独立退款验收。')
          const refund = await action(buyer, 'POST', '/api/v1/commerce/claims',
            () => buyer.getByTestId('after-sale-request-submit').click())
          await gotoHydrated(owner, `/merchant/after-sales/${refund.id}`)
          await owner.getByTestId('merchant-after-sale-approve').click()
          await owner.getByTestId('merchant-after-sale-approve-confirm').click()
          await expect(owner.getByTestId('merchant-after-sale-status')).toHaveText('已退款')
        }
        expect(Number((await (await buyer.request.get('/api/v1/me/profile')).json()).data.points)).toBe(910)
      } finally { await secondContext.close() }
    })
    expect(errors).toEqual([])
  } finally {
    await sellerContext.close()
    await adminContext.close()
  }
})
