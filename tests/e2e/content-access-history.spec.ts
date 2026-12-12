import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const profile = { id: '42', username: 'access-reader', nickname: '访问测试用户', role: 'USER', level: 1, experience: 0, points: 1000, balance: '0.00' }

async function login(page: Page, target: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy', route => fulfill(route, { dimensions: [] }))
  let signedIn = false
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, "api.authentication_required") }))
  await page.route('**/api/v1/users/42', route => fulfill(route, profile))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/auth/login', async route => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, profile)
  })
  await gotoWithLoginDialog(page, target)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('access-reader')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

test('content access shows equal access plans and places purchases under orders', async ({ page }, info) => {
  const plans = [
    { id: '1', name: '高级通行证', durationDays: 30, pricePoints: 620 },
    { id: '2', name: '临时高级通行证', durationDays: 15, pricePoints: 256 }
  ].map(plan => ({ ...plan, description: '', rating: 'ADULT', priceAmount: null, ageAttestationRequired: true,
    change: 'GRANT', resultingExpiresAt: plan.durationDays === 15 ? '2026-11-24T00:00:00Z' : '2026-12-09T00:00:00Z', shortensCurrent: false, unavailableReason: null }))
  await page.route('**/api/v1/me/pass', route => fulfill(route, { pass: null, plans }))
  await page.route('**/api/v1/me/orders?**', route => fulfill(route, {
    content: [{ id: 'CONTENT_PASS:1', kind: 'CONTENT_PASS', pass: { id: '1', purchaseNo: 'P202611090001', name: '高级通行证', rating: 'ADULT', durationDays: 30,
      paymentMethod: 'POINTS', paidPoints: 620, paidAmount: null, expiresAt: '2026-12-09T00:00:00Z', expiryKnown: true, createdAt: '2026-11-09T00:00:00Z' } }],
    totalElements: 1, totalPages: 1, number: 0, size: 20
  }))
  await login(page, '/account/content-pass')
  const content = page.getByTestId('account-content-pass-page')
  await expect(content.getByRole('heading', { level: 1 })).toHaveText('内容权限')
  await expect(content.getByTestId('content-pass-plan')).toHaveCount(2)
  await expect(content).toContainText('620 积分')
  await expect(content).toContainText('256 积分')
  await expect(content).toContainText('15 天')
  await expect(content).not.toContainText('仅限成人通行证')
  await expect(content.getByTestId('content-pass-purchase-history')).toHaveCount(0)
  await page.getByTestId('content-pass-buy-2').click()
  const dialog = page.getByTestId('content-pass-purchase-dialog')
  await expect(dialog).toContainText('临时高级通行证')
  await expect(dialog.getByTestId('content-pass-purchase-shorter')).toHaveCount(0)
  await expect(dialog.getByTestId('content-pass-purchase-confirm').getByRole('button')).toBeDisabled()
  await dialog.getByTestId('content-pass-age-attested').click()
  await expect(dialog.getByTestId('content-pass-purchase-confirm').getByRole('button')).toBeEnabled()
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await content.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  await page.screenshot({ path: info.outputPath('content-access.png'), scale: 'css' })
  await content.getByRole('link', { name: '在订单与售后中查看购买记录' }).click()
  await expect(page).toHaveURL(/\/account\/orders$/)
  await expect(page.getByTestId('orders-pass-1')).toContainText('P202611090001')
  await expect(page.getByRole('link', { name: '退款售后', exact: true })).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  await page.screenshot({ path: info.outputPath('pass-orders.png'), scale: 'css' })
})

test('history replaces each page, retries failures and returns to the previous page', async ({ page }, info) => {
  let failNext = false
  const cursors: string[] = []
  await page.route('**/api/v1/recommendations/privacy', route => fulfill(route, { historyEnabled: true, personalizedEnabled: true }))
  await page.route(/\/api\/v1\/me\/history(?:\?.*)?$/, async route => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor') ?? ''
    cursors.push(cursor)
    if (failNext) {
      return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, "api.unavailable", "Unavailable") })
    }
    const start = cursor ? Number(cursor) : 0
    return fulfill(route, { entries: Array.from({ length: Math.min(20, 45 - start) }, (_, index) => ({
      viewedAt: '2026-11-09T00:00:00Z', content: { id: String(start + index + 1), authorId: '42', type: 'LITERATURE',
        title: `浏览记录 ${start + index + 1}`, summary: '', cover: null, tags: [], publishedAt: '2026-11-09T00:00:00Z',
        author: { id: '42', displayName: '作者', avatarUrl: null }, stats: { views: 10, likes: 1, comments: 0, favorites: 0 },
        preview: { kind: 'LITERATURE', wordCount: 100, readingMinutes: 1 } }
    })), hasStoredEntries: true, nextCursor: start < 40 ? String(start + 20) : null, hasMore: start < 40 })
  })
  await login(page, '/account/history')
  const entries = page.locator('[data-testid^="view-history-entry-"]')
  await expect(entries).toHaveCount(20)
  await expect(page.getByTestId('account-history-previous').getByRole('button')).toBeDisabled()
  failNext = true
  await page.getByTestId('account-history-next').click()
  await expect(page.getByTestId('account-history-error')).toBeVisible()
  await expect(entries).toHaveCount(20)
  await expect(page.getByTestId('view-history-entry-1')).toBeVisible()
  failNext = false
  await page.getByTestId('account-history-error').getByRole('button', { name: '重试' }).click()
  await expect(entries).toHaveCount(20)
  await expect(page.getByTestId('view-history-entry-21')).toBeVisible()
  await expect(page.getByTestId('view-history-entry-1')).toHaveCount(0)
  await page.getByTestId('account-history-next').click()
  await expect(entries).toHaveCount(5)
  await expect(page.getByTestId('account-history-next').getByRole('button')).toBeDisabled()
  await page.getByTestId('account-history-previous').click()
  await expect(entries).toHaveCount(20)
  await expect(page.getByTestId('view-history-entry-21')).toBeVisible()
  expect(cursors[0]).toBe('')
  expect(cursors.slice(-3)).toEqual(['20', '40', '20'])
  const navigation = page.getByTestId('account-history-pagination')
  expect(await navigation.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await navigation.screenshot({ path: info.outputPath('history-pagination.png'), scale: 'css' })
})
