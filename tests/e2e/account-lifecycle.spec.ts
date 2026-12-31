import { readActionData, readResponseText } from '../fixtures/live-action'
import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires disposable member accounts and opening wallet funds')

async function field(page: Page, id: string, value: string) {
  await page.locator(`[data-testid="${id}"]:is(input, textarea), [data-testid="${id}"] :is(input, textarea)`).fill(value)
}

async function action(page: Page, method: string, path: string, click: () => Promise<void>) {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === method
      && new URL(response.url()).pathname === path, { timeout: 15_000 }),
    click()
  ])
  expect(response.ok(), `${path}: ${await readResponseText(response)}`).toBe(true)
  return readActionData(response)
}

test('profile, premium purchases, unified records and personal theme persist through real account pages', async ({ page, browser, baseURL }, info) => {
  test.setTimeout(120_000)
  page.setDefaultTimeout(15_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const adminContext = await browser.newContext({ baseURL, locale: 'zh-CN', viewport: page.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) })
  const errors: string[] = []
  try {
    const admin = await adminContext.newPage()
    admin.setDefaultTimeout(15_000)
    for (const target of [page, admin]) target.on('pageerror', error => errors.push(error.message))
    await loginLiveFixture(page, `acceptance_member_${device}`)
    await loginLiveFixture(admin, `acceptance_staff_${device}`)

    await test.step('profile edits and one daily reward survive reload without duplicate credit', async () => {
      await page.goto('/account/profile')
      await expect(page.locator('#acc-nickname')).not.toHaveValue('')
      await page.locator('#acc-nickname').fill(`账号验收 ${device}`)
      await page.locator('#acc-bio').fill('隔离数据的账号生命周期验收。')
      await action(page, 'PATCH', '/api/v1/me/profile', () => page.getByTestId('account-profile').locator('button[type=submit]').click())
      await page.reload()
      await expect(page.locator('#acc-nickname')).toHaveValue(`账号验收 ${device}`)
      await page.getByTestId('checkin-trigger').click()
      const reward = await action(page, 'POST', '/api/v1/growth/signin', () => page.getByTestId('checkin-action').click())
      expect(reward.rewardPoints).toBe(5)
      expect(reward.rewardExp).toBe(5)
      await page.getByTestId('checkin-trigger').focus()
      await expect(page.getByTestId('checkin-action')).toHaveJSProperty('disabled', true)
      const repeated = await page.request.post('/api/v1/growth/signin', { headers: { 'X-EUFrame-CSRF': '1' } })
      expect(repeated.status()).toBe(400)
      expect(Number((await (await page.request.get('/api/v1/me/profile')).json()).data.points)).toBe(2005)
      await page.goto('/account/growth')
      await expect(page.getByTestId('account-growth')).toBeVisible()
    })

    const plans = await test.step('the catalogue contains the two approved premium durations', async () => {
      await admin.goto('/admin/operations/pass-plans')
      const response = await admin.request.get('/api/v1/admin/passes/plans')
      expect(response.status()).toBe(200)
      const catalogue = (await response.json()).data as Array<{
        id: string
        name: string
        maxRating: string
        durationDays: number
        pricePoints: number
        priceAmount: string | null
        listed: boolean
      }>
      const listed = catalogue.filter(plan => plan.listed)
      expect(listed).toHaveLength(2)
      const temporary = listed.find(plan => plan.durationDays === 15)!
      const monthly = listed.find(plan => plan.durationDays === 30)!
      expect(temporary).toMatchObject({ name: '临时高级通行证', maxRating: 'ADULT', pricePoints: 256, priceAmount: null })
      expect(monthly).toMatchObject({ name: '高级通行证', maxRating: 'ADULT', pricePoints: 620, priceAmount: null })
      await expect(admin.getByTestId('admin-content-pass-plans-table')).toContainText('临时高级通行证')
      return { temporary, monthly }
    })

    const receipts = await test.step('both points purchases extend the same premium access', async () => {
      await page.goto('/account/content-pass')
      await expect(page.getByRole('heading', { name: '内容权限', level: 1, exact: true })).toBeVisible()
      await page.getByTestId(`content-pass-buy-${plans.temporary.id}`).click()
      await page.getByTestId('wallet-pay-points').click()
      await page.getByTestId('content-pass-age-attested').click()
      await expect(page.getByTestId('wallet-pay-balance')).toHaveCount(0)
      const first = await action(page, 'POST', '/api/v1/me/pass/purchases',
        () => page.getByTestId('content-pass-purchase-confirm').click())
      expect(first.change).toBe('GRANT')
      expect(first.paidPoints).toBe(256)
      await page.getByTestId('content-pass-purchase-close').click()
      await expect(page.getByTestId('content-pass-status')).toContainText('临时高级通行证')
      await expect(page.getByTestId(`content-pass-buy-${plans.monthly.id}`)).toHaveText('续期')
      await page.getByTestId(`content-pass-buy-${plans.monthly.id}`).click()
      await page.getByTestId('content-pass-age-attested').click()
      const second = await action(page, 'POST', '/api/v1/me/pass/purchases',
        () => page.getByTestId('content-pass-purchase-confirm').click())
      expect(second.change).toBe('EXTEND')
      expect(second.paidPoints).toBe(620)
      expect(second.paidAmount).toBeNull()
      expect(Date.parse(second.expiresAt) - Date.parse(first.expiresAt)).toBe(30 * 24 * 60 * 60 * 1000)
      await page.getByTestId('content-pass-purchase-close').click()
      await page.reload()
      await expect(page.getByTestId('content-pass-status-badge')).toBeVisible()
      await expect(page.getByTestId('content-pass-status')).toContainText('高级通行证')
      return [first, second] as Array<{ purchaseNo: string, expiresAt: string }>
    })

    await test.step('purchases appear in my orders and point debits appear in wallet records', async () => {
      await page.getByRole('link', { name: '在订单与售后中查看购买记录' }).click()
      await expect(page).toHaveURL(/\/account\/orders$/)
      const orders = page.locator('[data-testid^="orders-pass-"]')
      await expect(orders).toHaveCount(2)
      await expect(orders.first()).toContainText(receipts[1]!.purchaseNo)
      await expect(orders.last()).toContainText(receipts[0]!.purchaseNo)
      await expect(page.getByRole('link', { name: '通行证订单', exact: true })).toHaveCount(0)
      await page.getByTestId('orders-filter-pending_payment').click()
      await expect(orders).toHaveCount(0)
      await page.getByTestId('orders-filter-fulfilled').click()
      await expect(orders).toHaveCount(2)
      await expect(orders.first()).toContainText('该笔订单兑换后的有效期')
      await expect(orders.first().locator('md-text-button')).toContainText('查看详情')
      await page.screenshot({ path: info.outputPath('actual-pass-orders.png'), scale: 'css' })

      await page.goto('/account/wallet')
      await page.getByRole('button', { name: '积分记录', exact: true }).click()
      const ledger = page.getByTestId('wallet-records')
      await expect(ledger.locator('li').filter({ hasText: '购买内容通行证「高级通行证」' })).toContainText('-620')
      await expect(ledger.locator('li').filter({ hasText: '购买内容通行证「临时高级通行证」' })).toContainText('-256')
      await expect(page.getByTestId('wallet-recharge-history')).toHaveCount(0)
      await page.goto('/account/pass-orders')
      await expect(page).toHaveURL(/\/account\/orders$/)
      await expect(orders).toHaveCount(2)
    })

    const decoration = await test.step('administrator publishes a permanent title', async () => {
      await admin.goto('/admin/operations/decorations')
      await admin.getByTestId('admin-decorations-create').click()
      await admin.getByTestId('admin-decoration-kind-user_title').click()
      await field(admin, 'admin-decoration-name', `验收头衔 ${device}`)
      await field(admin, 'admin-decoration-title-text', '验收伙伴')
      await field(admin, 'admin-decoration-color', '#0277bd')
      await expect(admin.getByTestId('admin-decoration-price-amount')).toHaveCount(0)
      await field(admin, 'admin-decoration-price-points', '200')
      await admin.getByTestId('admin-decoration-permanent').click()
      await admin.getByTestId('admin-decoration-listed').click()
      return action(admin, 'POST', '/api/v1/admin/decorations', () => admin.getByTestId('admin-decoration-save').click())
    })

    await test.step('buy, wear, reload and unequip a title', async () => {
      await page.goto('/account/decoration-shop?kind=USER_TITLE')
      await page.getByTestId('decoration-shop-kind-user_title').click()
      await page.getByTestId(`decoration-buy-${decoration.id}`).click()
      await expect(page.getByTestId('wallet-pay-balance')).toHaveCount(0)
      await page.getByTestId('wallet-pay-points').click()
      const purchase = await action(page, 'POST', '/api/v1/me/decorations/purchases',
        () => page.getByTestId('decoration-purchase-confirm').click())
      expect(Number(purchase.paidPoints)).toBe(200)
      expect(purchase.paidAmount).toBeNull()
      await page.getByTestId('decoration-purchase-wear').click()
      await expect(page.getByTestId('decoration-purchase-dialog')).toHaveCount(0)
      await page.goto('/account/decorations')
      await expect(page.getByTestId(`account-decorations-unequip-${decoration.id}`)).toBeVisible()
      expect(String((await (await page.request.get('/api/v1/me/profile')).json()).data.decorations.title.itemId)).toBe(String(decoration.id))
      await page.getByTestId(`account-decorations-unequip-${decoration.id}`).click()
      await expect(page.getByTestId(`account-decorations-equip-${decoration.id}`)).toBeVisible()
      expect((await (await page.request.get('/api/v1/me/profile')).json()).data.decorations.title).toBeNull()
    })

    await test.step('save, pause, resume and remove personal theme', async () => {
      await page.goto('/account/theme')
      await page.getByTestId('account-theme-create').click()
      await page.getByTestId('theme-preset-ocean').click()
      const saved = await action(page, 'PUT', '/api/v1/me/theme', () => page.getByTestId('theme-editor-save').click())
      expect(saved.enabled).toBe(true)
      await expect(page.getByTestId('theme-editor')).toHaveCount(0)
      await page.reload()
      await expect(page.getByTestId('account-theme-status')).toBeVisible()
      const paused = await action(page, 'PUT', '/api/v1/me/theme', () => page.getByTestId('account-theme-toggle').click())
      expect(paused.enabled).toBe(false)
      const resumed = await action(page, 'PUT', '/api/v1/me/theme', () => page.getByTestId('account-theme-toggle').click())
      expect(resumed.enabled).toBe(true)
      await page.getByTestId('account-theme-remove').click()
      await action(page, 'DELETE', '/api/v1/me/theme', () => page.getByTestId('account-theme-remove-confirm').click())
      await expect(page.getByTestId('account-theme-empty')).toBeVisible()
      const wallet = (await (await page.request.get('/api/v1/me/profile')).json()).data
      expect(Number(wallet.balance)).toBe(98)
      expect(Number(wallet.points)).toBe(1129)
    })
    expect(errors).toEqual([])
  } finally { await adminContext.close() }
})
