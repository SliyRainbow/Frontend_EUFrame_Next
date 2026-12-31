import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const profile = { id: '42', username: 'records-reader', nickname: '记录测试用户', role: 'USER', level: 1, experience: 0, points: 1000, balance: '10.00' }

async function login(page: Page, target: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy', route => fulfill(route, { terms: [] }))
  let signedIn = false
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/users/42', route => fulfill(route, profile))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, profile)
  })
  await gotoWithLoginDialog(page, target)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('records-reader')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

test('my orders mixes shop and pass orders with one status filter and page control', async ({ page }, info) => {
  const requests: string[] = []
  const shop = { id: '1', orderNo: 'SHOP-1', buyerUserId: '42', merchantId: '1', merchantName: '社区商店', merchantAvatarUrl: null,
    status: 'PENDING_PAYMENT', paymentMethod: null, totalAmount: '0', totalPoints: 50, createdAt: '2026-11-09T03:00:00Z', shipment: null,
    lines: [{ id: '1', productId: '1', skuId: '1', productTitle: '社区纪念册', skuName: '标准', quantity: 1, unitPriceAmount: null, unitPricePoints: 50, lineTotalAmount: '0', lineTotalPoints: 50 }] }
  const pass = { id: '1', purchaseNo: 'PASS-1', name: '高级通行证', durationDays: 30, paymentMethod: 'POINTS', paidPoints: 620,
    paidAmount: null, createdAt: '2026-11-09T02:00:00Z', expiresAt: '2026-12-09T02:00:00Z', expiryKnown: true }
  await page.route('**/api/v1/me/orders?**', (route) => {
    const query = new URL(route.request().url()).searchParams
    const status = query.get('status') ?? 'ALL'
    const current = Number(query.get('page'))
    requests.push(`${status}:${current}`)
    const content = status === 'PENDING_PAYMENT'
      ? [{ id: 'SHOP:1', kind: 'SHOP', order: shop }]
      : status === 'FULFILLED' || current === 2
        ? [{ id: 'CONTENT_PASS:1', kind: 'CONTENT_PASS', pass }]
        : [{ id: 'SHOP:1', kind: 'SHOP', order: shop }, { id: 'CONTENT_PASS:1', kind: 'CONTENT_PASS', pass }]
    return fulfill(route, { content, totalElements: status === 'ALL' ? 21 : 1, totalPages: status === 'ALL' ? 2 : 1, number: current - 1, size: 20 })
  })
  await login(page, '/account/orders')
  await expect(page.getByTestId('orders-card-1')).toContainText('社区纪念册')
  await expect(page.getByTestId('orders-pass-1')).toContainText('高级通行证')
  await expect(page.getByRole('link', { name: '通行证订单', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('orders-pass-1')).toContainText('2026/12/09')
  await expect(page.getByTestId('pass-order-detail-1')).toHaveText('查看详情')
  await expect(page.getByTestId('orders-pass-1').locator('a')).toHaveCount(0)
  await page.getByTestId('pagination-bar').getByRole('button', { name: '下一页' }).click()
  await expect(page.getByTestId('orders-card-1')).toHaveCount(0)
  await page.getByTestId('orders-filter-pending_payment').click()
  await expect(page.getByTestId('orders-pass-1')).toHaveCount(0)
  await page.getByTestId('orders-filter-fulfilled').click()
  await expect(page.getByTestId('orders-pass-1')).toBeVisible()
  expect(requests).toEqual(['ALL:1', 'ALL:2', 'PENDING_PAYMENT:1', 'FULFILLED:1'])
  expect(await page.getByTestId('orders-pass-1').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  await page.screenshot({ path: info.outputPath('unified-orders.png'), scale: 'css' })
})

test('balance records include recharge status once and keep pending amounts unsigned', async ({ page }, info) => {
  const records = [
    { id: 'ENTRY:1', userId: '42', type: 'BALANCE', amount: '10.00', description: '充值', createTime: '2026-11-09T03:00:00Z', recharge: { payNo: 'R-PAID', status: 'PAID', amount: '10.00', channel: 'EPAY' } },
    { id: 'RECHARGE:1', userId: '42', type: 'BALANCE', amount: null, description: null, createTime: '2026-11-09T02:00:00Z', recharge: { payNo: 'R-PENDING', status: 'CREATED', amount: '20.00', channel: 'EPAY' } },
    { id: 'ENTRY:2', userId: '42', type: 'BALANCE', amount: '-2.00', description: '商品消费', createTime: '2026-11-09T01:00:00Z', recharge: null }
  ]
  const requests: string[] = []
  await page.route('**/api/v1/me/wallet/records?**', (route) => {
    const asset = new URL(route.request().url()).searchParams.get('type')!
    requests.push(asset)
    return fulfill(route, { content: asset === 'BALANCE' ? records : [], totalElements: asset === 'BALANCE' ? 3 : 0, totalPages: 1, number: 0, size: 20 })
  })
  await login(page, '/account/wallet')
  const list = page.getByTestId('wallet-records')
  await expect(list.getByText('R-PAID', { exact: false })).toHaveCount(1)
  await expect(page.getByTestId('wallet-recharge-history')).toHaveCount(0)
  await expect(list.getByTestId('wallet-record-ENTRY:1')).toContainText('+10.00')
  const pending = list.getByTestId('wallet-record-RECHARGE:1')
  await expect(pending).toContainText('20.00')
  await expect(pending).not.toContainText('+20.00')
  await expect(list).toContainText('商品消费')
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  await list.scrollIntoViewIfNeeded()
  expect(await list.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('unified-balance.png'), scale: 'css' })
  await page.getByRole('button', { name: '积分记录', exact: true }).click()
  await expect(list).toHaveCount(0)
  expect(requests).toEqual(['BALANCE', 'POINTS'])
})

async function mockWalletNavigationRecords(page: Page) {
  const requests: string[] = []
  await page.route('**/api/v1/me/wallet/records?**', (route) => {
    const query = new URL(route.request().url()).searchParams
    const asset = query.get('type')!
    const current = Number(query.get('page'))
    requests.push(`${asset}:${current}`)
    return fulfill(route, {
      content: [{ id: `${asset}:${current}`, userId: '42', type: asset, amount: asset === 'POINTS' ? '5' : '1.00',
        description: asset === 'POINTS' ? '每日签到积分' : '余额收入', createTime: '2026-11-09T03:00:00Z', recharge: null }],
      totalElements: asset === 'POINTS' ? 21 : 1, totalPages: asset === 'POINTS' ? 2 : 1, number: current - 1, size: 20
    })
  })
  return requests
}

test('account asset cards open their matching records from the sidebar and mobile hub', async ({ page, isMobile }, info) => {
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 1000 })
  const requests = await mockWalletNavigationRecords(page)
  await page.route('**/api/v1/me/orders?**', route => fulfill(route, { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }))
  await login(page, isMobile ? '/account' : '/account/orders')
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  await page.getByTestId('account-wallet-points').click()
  await expect(page).toHaveURL(/\/account\/wallet\?tab=points$/)
  await expect(page.getByTestId('wallet-tab-points')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('wallet-record-POINTS:1')).toContainText('每日签到积分')
  expect(requests).toEqual(['POINTS:1'])
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  await page.screenshot({ path: info.outputPath('wallet-points-navigation.png'), scale: 'css' })

  if (isMobile) await page.getByTestId('account-shell').getByRole('button', { name: '用户中心', exact: true }).click()
  await page.getByTestId('account-wallet-balance').click()
  await expect(page).toHaveURL(/\/account\/wallet$/)
  await expect(page.getByTestId('wallet-tab-balance')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('wallet-record-BALANCE:1')).toContainText('余额收入')
  expect(requests).toEqual(['POINTS:1', 'BALANCE:1'])

  if (!isMobile) {
    await page.getByTestId('account-wallet-points').click()
    await expect(page.getByTestId('wallet-tab-points')).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toEqual(['POINTS:1', 'BALANCE:1'])
  }
})

test('direct points links and browser history retain each record tab and its loaded page', async ({ page }) => {
  const requests = await mockWalletNavigationRecords(page)
  await login(page, '/account/wallet?tab=points')
  await expect(page.getByTestId('wallet-record-POINTS:1')).toBeVisible()
  expect(requests).toEqual(['POINTS:1'])
  await page.getByTestId('pagination-bar').getByRole('button', { name: '下一页' }).click()
  await expect(page.getByTestId('wallet-record-POINTS:2')).toBeVisible()
  await page.getByTestId('wallet-tab-balance').click()
  await expect(page.getByTestId('wallet-record-BALANCE:1')).toBeVisible()

  await page.goBack()
  await expect(page.getByTestId('wallet-tab-points')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('wallet-record-POINTS:2')).toBeVisible()
  await page.goForward()
  await expect(page.getByTestId('wallet-tab-balance')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('wallet-record-BALANCE:1')).toBeVisible()
  expect(requests).toEqual(['POINTS:1', 'POINTS:2', 'BALANCE:1'])
})
