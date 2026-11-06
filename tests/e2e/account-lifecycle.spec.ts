import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires disposable member accounts and opening wallet funds')

async function field(page: Page, id: string, value: string) {
  await page.getByTestId(id).locator('input, textarea').fill(value)
}

async function action(page: Page, method: string, path: string, click: () => Promise<void>) {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === method
      && new URL(response.url()).pathname === path, { timeout: 15_000 }),
    click()
  ])
  expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
  return (await response.json()).data
}

test('profile, daily rewards, system-shop purchases and personal theme persist through real account pages', async ({ page, browser, baseURL }, info) => {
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
      await action(page, 'POST', '/api/users/me/update', () => page.getByTestId('account-profile').locator('button[type=submit]').click())
      await page.reload()
      await expect(page.locator('#acc-nickname')).toHaveValue(`账号验收 ${device}`)
      await page.getByTestId('checkin-trigger').click()
      const reward = await action(page, 'POST', '/api/growth/signin', () => page.getByTestId('checkin-action').click())
      expect(reward.rewardPoints).toBe(5)
      expect(reward.rewardExp).toBe(5)
      await expect(page.getByTestId('checkin-action')).toBeDisabled()
      const repeated = await page.request.post('/api/growth/signin', { headers: { 'X-EUFrame-CSRF': '1' } })
      expect(repeated.status()).toBe(400)
      expect(Number((await (await page.request.get('/api/users/me')).json()).data.points)).toBe(2005)
      await page.goto('/account/growth')
      await expect(page.getByTestId('account-growth')).toBeVisible()
    })

    const plan = await test.step('administrator publishes a pass plan', async () => {
      await admin.goto('/admin/content-pass-plans')
      await admin.getByTestId('admin-content-pass-plans-create').click()
      await admin.getByTestId('admin-content-pass-plan-rating-teen').click()
      await field(admin, 'admin-content-pass-plan-name', `验收月卡 ${device}`)
      await field(admin, 'admin-content-pass-plan-price-points', '50')
      await field(admin, 'admin-content-pass-plan-price-amount', '5.00')
      await admin.getByTestId('admin-content-pass-plan-listed').click()
      return action(admin, 'POST', '/api/admin/content-pass-plans', () => admin.getByTestId('admin-content-pass-plan-save').click())
    })

    await test.step('points purchase and balance renewal have exact charges and expiry', async () => {
      await page.goto('/account/content-pass')
      await page.getByTestId(`content-pass-buy-${plan.id}`).click()
      await page.getByTestId('wallet-pay-points').click()
      const first = await action(page, 'POST', '/api/users/me/content-pass/purchases',
        () => page.getByTestId('content-pass-purchase-confirm').click())
      expect(first.change).toBe('GRANT')
      expect(first.paidPoints).toBe(50)
      await page.getByTestId('content-pass-purchase-close').click()
      await page.getByTestId(`content-pass-buy-${plan.id}`).click()
      await page.getByTestId('wallet-pay-balance').click()
      const second = await action(page, 'POST', '/api/users/me/content-pass/purchases',
        () => page.getByTestId('content-pass-purchase-confirm').click())
      expect(second.change).toBe('EXTEND')
      expect(Number(second.paidAmount)).toBe(5)
      expect(Date.parse(second.expiresAt) - Date.parse(first.expiresAt)).toBe(30 * 24 * 60 * 60 * 1000)
      await page.getByTestId('content-pass-purchase-close').click()
      await page.reload()
      await expect(page.getByTestId('content-pass-status-badge')).toBeVisible()
    })

    const decoration = await test.step('administrator publishes a permanent title', async () => {
      await admin.goto('/admin/decorations')
      await admin.getByTestId('admin-decorations-create').click()
      await admin.getByTestId('admin-decoration-kind-user_title').click()
      await field(admin, 'admin-decoration-name', `验收头衔 ${device}`)
      await field(admin, 'admin-decoration-title-text', '验收伙伴')
      await field(admin, 'admin-decoration-color', '#0277bd')
      await field(admin, 'admin-decoration-price-amount', '2.00')
      await admin.getByTestId('admin-decoration-permanent').click()
      await admin.getByTestId('admin-decoration-listed').click()
      return action(admin, 'POST', '/api/admin/decorations', () => admin.getByTestId('admin-decoration-save').click())
    })

    await test.step('buy, wear, reload and unequip a title', async () => {
      await page.goto('/account/decoration-shop?kind=USER_TITLE')
      await page.getByTestId('decoration-shop-kind-user_title').click()
      await page.getByTestId(`decoration-buy-${decoration.id}`).click()
      await page.getByTestId('wallet-pay-balance').click()
      const purchase = await action(page, 'POST', '/api/users/me/decorations/purchases',
        () => page.getByTestId('decoration-purchase-confirm').click())
      expect(Number(purchase.paidAmount)).toBe(2)
      await page.getByTestId('decoration-purchase-wear').click()
      await expect(page.getByTestId('decoration-purchase-dialog')).toHaveCount(0)
      await page.goto('/account/decorations')
      await expect(page.getByTestId(`account-decorations-unequip-${decoration.id}`)).toBeVisible()
      expect(String((await (await page.request.get('/api/users/me')).json()).data.decorations.title.itemId)).toBe(String(decoration.id))
      await page.getByTestId(`account-decorations-unequip-${decoration.id}`).click()
      await expect(page.getByTestId(`account-decorations-equip-${decoration.id}`)).toBeVisible()
      expect((await (await page.request.get('/api/users/me')).json()).data.decorations.title).toBeNull()
    })

    await test.step('save, pause, resume and remove personal theme', async () => {
      await page.goto('/account/theme')
      await page.getByTestId('account-theme-create').click()
      await page.getByTestId('theme-preset-ocean').click()
      const saved = await action(page, 'PUT', '/api/users/me/theme', () => page.getByTestId('theme-editor-save').click())
      expect(saved.enabled).toBe(true)
      await expect(page.getByTestId('theme-editor')).toHaveCount(0)
      await page.reload()
      await expect(page.getByTestId('account-theme-status')).toBeVisible()
      const paused = await action(page, 'PUT', '/api/users/me/theme', () => page.getByTestId('account-theme-toggle').click())
      expect(paused.enabled).toBe(false)
      const resumed = await action(page, 'PUT', '/api/users/me/theme', () => page.getByTestId('account-theme-toggle').click())
      expect(resumed.enabled).toBe(true)
      await page.getByTestId('account-theme-remove').click()
      await action(page, 'DELETE', '/api/users/me/theme', () => page.getByTestId('account-theme-remove-confirm').click())
      await expect(page.getByTestId('account-theme-empty')).toBeVisible()
      const wallet = (await (await page.request.get('/api/users/me')).json()).data
      expect(Number(wallet.balance)).toBe(93)
      expect(Number(wallet.points)).toBe(1955)
    })
    expect(errors).toEqual([])
  } finally { await adminContext.close() }
})
