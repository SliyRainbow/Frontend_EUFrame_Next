import { expect, test, type Page } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const profile = {
  id: '42', username: 'paymentprobe', nickname: 'Payment probe', role: 'USER',
  balance: '0.00', points: 0, avatar: null, banner: null, level: 1, experience: 0
}

test.beforeEach(async ({ context }) => {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  await context.route('**/api/users/me', route => route.fulfill({
    status: signedIn ? 200 : 401, contentType: 'application/json',
    body: JSON.stringify(signedIn ? { code: 200, data: profile } : { code: 401, data: null })
  }))
  await context.route('**/api/auth/login', async route => {
    signedIn = true
    await route.fulfill({ contentType: 'application/json', headers: { 'set-cookie': 'euframe_session_hint=1; Path=/; SameSite=Lax' },
      body: JSON.stringify({ code: 200, data: profile }) })
  })
})

async function loginAndReturn(page: Page, returnPath: string) {
  await gotoWithLoginDialog(page, returnPath)
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('paymentprobe')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

test('a failed payment query stays retryable and does not ask for another payment', async ({ page }) => {
  let queries = 0
  await page.route('**/api/commerce/orders/42/sync-payment', async route => {
    queries++
    expect(route.request().method()).toBe('POST')
    expect(route.request().headers()['x-euframe-csrf']).toBe('1')
    if (queries === 1) {
      await route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ code: 502, data: null }) })
      return
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
      id: 42, orderNo: 'O42', buyerUserId: 42, merchantId: 1, merchantName: 'Shop',
      status: 'PAID', totalAmount: 0.1, totalPoints: 0, paidAt: '2026-09-21T12:00:00Z',
      cancelledAt: null, cancelReason: null, createdAt: '2026-09-21T11:55:00Z', lines: []
    } }) })
  })
  await loginAndReturn(page, '/market/pay/result?orderId=42&trade_status=TRADE_SUCCESS')
  await expect(page.getByTestId('pay-result-query-error')).toBeVisible()
  await expect(page.getByTestId('pay-result-success')).toHaveCount(0)
  await page.getByTestId('pay-result-refresh').click()
  await expect(page.getByTestId('pay-result-success')).toBeVisible()
  expect(queries).toBe(2)
})

test('recharge return retains its reference through failure and confirms the same recharge on retry', async ({ page }) => {
  let queries = 0
  await page.route('**/api/users/me/wallet/records?**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
      content: [], number: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true, empty: true
    } })
  }))
  await page.route('**/api/commerce/payments/wallet-recharge/R42/sync', async route => {
    queries++
    expect(route.request().method()).toBe('POST')
    await route.fulfill(queries === 1
      ? { status: 502, contentType: 'application/json', body: JSON.stringify({ code: 502, data: null }) }
      : { contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
        payNo: 'R42', status: 'PAID', amount: '0.10', paidAt: '2026-09-21T12:00:00Z'
      } }) })
  })
  await loginAndReturn(page, '/account/wallet?recharged=1&payNo=R42')
  await expect(page.getByTestId('account-wallet-recharge-retry')).toBeVisible()
  await expect(page).toHaveURL(/payNo=R42/)
  await page.getByTestId('account-wallet-recharge-retry').click()
  await expect(page.getByTestId('account-wallet-recharge-status')).toHaveCount(0)
  await expect(page).toHaveURL(/\/account\/wallet$/)
  await expect(page.getByTestId('account-wallet-recharge-success')).toBeVisible()
  await expect(page.getByTestId('recharge-receipt-amount')).toHaveText('+ ¥0.10')
  // 回跳参数清理不能卸载掉回执；通知的主标题直接说明充值结果。
  await expect(page.locator('.md3-toast__title').filter({ hasText: '充值成功' })).toBeVisible()
  expect(queries).toBe(2)
})

test('a full document return with amp;payNo confirms after session restoration and refreshes the ledger', async ({ page, context, baseURL }) => {
  const payNo = 'R20260921152304b026a3d4'
  let credited = false
  let queries = 0
  await page.route('**/api/users/me/wallet/records?**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
      content: credited ? [{ id: 'ENTRY:12', userId: '42', type: 'BALANCE', amount: '0.01', description: `账户充值 ${payNo}`,
        createTime: '2026-09-21T15:23:22Z', recharge: { payNo, status: 'PAID', amount: '0.01', channel: 'EPAY' } }] : [],
      number: 0, size: 20, totalElements: credited ? 1 : 0, totalPages: credited ? 1 : 0, first: true, last: true, empty: !credited
    } })
  }))
  await context.route('**/api/auth/refresh', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ code: 200, data: { refreshed: true } })
  }))
  await page.route(`**/api/commerce/payments/wallet-recharge/${payNo}/sync`, async route => {
    expect(route.request().method()).toBe('POST')
    queries++
    credited = true
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
      payNo, status: 'PAID', amount: '0.01', paidAt: '2026-09-21T15:23:22Z'
    } }) })
  })
  await loginAndReturn(page, '/account/wallet')
  await expect(page.getByTestId('account-wallet-recharge')).toBeVisible()
  await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: baseURL! }])
  // Real document navigation, with the exact malformed delimiter from the incident.
  // SSR has no mock session; boot refresh restores auth and preserves the entire redirect query.
  const returned = `/account/wallet?recharged=1&amp;payNo=${payNo}&pid=1000&out_trade_no=${payNo}&type=wxpay&name=product&money=999&trade_status=TRADE_SUCCESS`
  await page.goto(returned)
  await expect(page.getByTestId('account-wallet-recharge-success')).toBeVisible()
  await expect(page.getByTestId('recharge-receipt-amount')).toHaveText('+ ¥0.01')
  const record = page.getByTestId('wallet-record-ENTRY:12')
  await expect(record).toBeVisible()
  await expect(record).toContainText(payNo)
  await expect(record).toContainText('+0.01')
  await expect(page.getByTestId('wallet-records').locator('li')).toHaveCount(1)
  await expect(page.getByTestId('wallet-recharge-history')).toHaveCount(0)
  await expect(page.locator('.md3-toast__title').filter({ hasText: '充值成功' })).toBeVisible()
  await expect(page).toHaveURL(/\/account\/wallet$/)
  expect(queries).toBe(1)
})

for (const theme of ['dark', 'light']) {
  test(`paid order detail has a readable layout in ${theme} mode`, async ({ page, context, baseURL }, testInfo) => {
    if (!testInfo.project.name.includes('mobile')) await page.setViewportSize({ width: 1600, height: 1400 })
    await context.addCookies([{ name: 'euframe_color_mode_v2', value: theme, url: baseURL! }])
    await page.route('**/api/commerce/orders/42', route => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({ code: 200, data: {
        order: {
          id: 42, orderNo: '20260921141937564545', buyerUserId: 42, merchantId: 1, merchantName: 'EUFrame 官方小店',
          status: 'PAID', paymentMethod: 'CASH', totalAmount: 0.1, totalPoints: 0, paidAt: '2026-09-21T14:20:00Z',
          cancelledAt: null, cancelReason: null, createdAt: '2026-09-21T14:19:00Z', lines: [{
            id: 1, productId: 7, skuId: 1, productTitle: '【测试】支付体验商品', skuName: '体验装',
            unitPriceAmount: 0.1, unitPricePoints: null, quantity: 1, lineTotalAmount: 0.1, lineTotalPoints: 0
          }]
        },
        events: [
          { from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: 42, note: null, createdAt: '2026-09-21T14:19:00Z' },
          { from: 'PENDING_PAYMENT', to: 'PAID', actor: 'SYSTEM', actorId: null, note: '渠道 EPAY 流水号 2026092122193554694', createdAt: '2026-09-21T14:20:00Z' }
        ]
      } })
    }))
    await loginAndReturn(page, '/account/orders/42')
    const detail = page.getByTestId('order-detail-page')
    // 商户只卖实物，付了款就是在等发货
    await expect(page.getByTestId('order-detail-status')).toHaveText('待发货')
    await expect(page.getByTestId('order-detail-total')).toHaveText('¥0.10')
    await expect(page.getByTestId('order-detail-created-at')).not.toHaveText('—')
    await expect(detail.getByText('EUFrame 官方小店')).toBeVisible()
    const gatewayNote = page.getByText('渠道 EPAY 流水号 2026092122193554694', { exact: true })
    await expect(gatewayNote).toBeHidden()
    await detail.getByText('查看记录详情', { exact: true }).click()
    await expect(gatewayNote).toBeVisible()
    await detail.getByText('查看记录详情', { exact: true }).click()
    expect(await detail.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.getByTestId('order-detail-status').scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`order-detail-${theme}.png`) })
  })
}
