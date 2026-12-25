import { gotoHydrated, readActionData, readResponseText, reloadHydrated } from '../fixtures/live-action'
import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_FINANCE_PHASE !== '1', 'Runs after commerce acceptance and the isolated settlement hold is advanced')

async function field(page: Page, id: string, value: string) {
  await page.locator(`[data-testid="${id}"]:is(input, textarea), [data-testid="${id}"] :is(input, textarea)`).fill(value)
}

async function action(page: Page, method: string, path: string, click: () => Promise<void>) {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === method
      && new URL(response.url()).pathname === path, { timeout: 15_000 }),
    click()
  ])
  expect(response.ok(), await readResponseText(response)).toBe(true)
  return readActionData(response)
}

test('settled funds support withdrawal cancellation, rejection and a synthetic manual payout record', async ({ page: seller, browser, baseURL }, info) => {
  test.setTimeout(120_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const adminContext = await browser.newContext({ baseURL, locale: 'zh-CN', viewport: seller.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) })
  try {
    const admin = await adminContext.newPage()
    const errors: string[] = []
    for (const page of [seller, admin]) {
      page.setDefaultTimeout(15_000)
      page.on('pageerror', error => errors.push(error.message))
    }
    await loginLiveFixture(seller, `acceptance_seller_${device}`)
    await loginLiveFixture(admin, `acceptance_admin_${device}`)
    await gotoHydrated(seller, '/merchant/finance')
    await expect(seller.getByTestId('merchant-finance-available')).toContainText('9.50')
    const summary = (await (await seller.request.get('/api/v1/commerce/merchant/settlements/summary')).json()).data
    expect(Number(summary.settledCommissionAmount)).toBe(0.5)
    expect(Number(summary.settledNetAmount)).toBe(9.5)
    expect(Number(summary.settledOrders)).toBe(2)
    expect(Number(summary.settledPoints)).toBe(90)
    expect(Number((await (await seller.request.get('/api/v1/me/profile')).json()).data.points)).toBe(90)

    await seller.getByTestId('merchant-finance-account-edit').click()
    await field(seller, 'merchant-payout-account-holder', '合成测试收款人')
    await field(seller, 'merchant-payout-account-no', `acceptance-${device}@example.test`)
    await field(seller, 'merchant-payout-account-password', 'FixturePassword1234')
    const account = await action(seller, 'PUT', '/api/v1/commerce/merchant/payout',
      () => seller.getByTestId('merchant-payout-account-save').click())
    expect(account.accountMask).not.toContain(`acceptance-${device}`)
    await expect(seller.getByTestId('merchant-payout-account-dialog')).toHaveCount(0)

    async function withdraw(amount: string): Promise<string> {
      await seller.getByTestId('merchant-finance-apply').click()
      await field(seller, 'merchant-withdrawal-amount', amount)
      const created = await action(seller, 'POST', '/api/v1/commerce/merchant/withdrawals',
        () => seller.getByTestId('merchant-withdrawal-submit').click())
      await expect(seller.getByTestId('merchant-withdrawal-dialog')).toHaveCount(0)
      return String(created.id)
    }

    const cancelled = await withdraw('2.00')
    await seller.getByTestId(`merchant-withdrawal-cancel-${cancelled}`).click()
    await seller.getByTestId('merchant-finance-cancel-confirm').click()
    await expect(seller.getByTestId('merchant-finance-available')).toContainText('9.50')

    const rejected = await withdraw('3.00')
    await gotoHydrated(admin, '/admin/commerce/withdrawals')
    await admin.getByTestId(`admin-withdrawals-reject-${rejected}`).click()
    await field(admin, 'admin-withdrawals-reject-reason', '验收驳回释放可提现余额。')
    await action(admin, 'POST', `/api/v1/admin/commerce/withdrawals/${rejected}/reject`,
      () => admin.getByTestId('admin-withdrawals-reject-confirm').click())
    await reloadHydrated(seller)
    await expect(seller.getByTestId('merchant-finance-available')).toContainText('9.50')
    await expect(seller.getByTestId(`merchant-withdrawal-rejected-${rejected}`)).toContainText('验收驳回')

    const paid = await withdraw('4.00')
    await reloadHydrated(admin)
    await admin.getByTestId(`admin-withdrawals-start-${paid}`).click()
    const payout = await action(admin, 'POST', `/api/v1/admin/commerce/withdrawals/${paid}/payout`,
      () => admin.getByTestId('admin-withdrawal-payout-claim').click())
    expect(payout.accountNo).toBe(`acceptance-${device}@example.test`)
    const cancelAfterClaim = await seller.request.post(`/api/v1/commerce/merchant/withdrawals/${paid}/cancel`, {
      headers: { 'X-EUFrame-CSRF': '1' }
    })
    expect(cancelAfterClaim.status()).toBe(409)
    await admin.getByTestId('admin-withdrawal-payout-to-paid').click()
    await field(admin, 'admin-withdrawal-payout-reference', `TEST-NO-TRANSFER-${device}`)
    await action(admin, 'POST', `/api/v1/admin/commerce/withdrawals/${paid}/paid`,
      () => admin.getByTestId('admin-withdrawal-payout-submit').click())
    await reloadHydrated(seller)
    await expect(seller.getByTestId('merchant-finance-available')).toContainText('5.50')
    await expect(seller.getByTestId(`merchant-withdrawal-reference-${paid}`)).toContainText(`TEST-NO-TRANSFER-${device}`)
    const finalFunds = (await (await seller.request.get('/api/v1/commerce/merchant/settlements/summary')).json()).data
    expect(Number(finalFunds.withdrawnAmount)).toBe(4)
    expect(Number(finalFunds.withdrawingAmount)).toBe(0)
    expect(errors).toEqual([])
  } finally { await adminContext.close() }
})
