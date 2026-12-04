import { expect, test, type Page, type BrowserContext } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

async function mockSession(context: BrowserContext) {
  let signedIn = false
  const profile = { id: '42', username: 'auth-review', nickname: 'Auth review', role: 'USER', level: 1, experience: 0 }
  await mockAuthenticatedBackground(context)
  await context.route('**/api/users/me', route => route.fulfill({ status: signedIn ? 200 : 401, contentType: 'application/json', body: JSON.stringify(signedIn ? { code: 200, data: profile } : { code: 401 }) }))
  await context.route('**/api/messages/unread-total', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"total":0}}' }))
  await context.route('**/api/messages/notifications/unread-count', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"total":0}}' }))
  await context.route('**/api/auth/login', async route => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: profile }) })
  })
}

async function hydrate(page: Page) {
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
}

async function sidebar(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) return desktop
  const drawer = page.getByTestId('mobile-sidebar-drawer')
  if (await drawer.getAttribute('data-open') !== 'true') await page.getByTestId('topbar-mobile-menu').click()
  return drawer
}

test('authentication opens as a dialog and preserves the return path through mode switches', async ({ page, context }) => {
  await mockSession(context)
  await page.goto('/video?sort=latest')
  await hydrate(page)
  await (await sidebar(page)).getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-login').click()
  const dialog = page.getByTestId('auth-dialog')
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/\/video\?sort=latest$/)
  await dialog.getByTestId('auth-link-register').click()
  await expect(dialog.getByTestId('auth-register-form')).toBeVisible()
  await dialog.getByTestId('auth-link-login').click()
  await dialog.getByTestId('auth-login-account').fill('auth-review')
  await dialog.getByTestId('auth-login-password').fill('Password1234')
  await dialog.getByTestId('auth-login-submit').click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/video\?sort=latest$/)
})

test('inline authentication stays on the current page and contains keyboard focus', async ({ page, context }, info) => {
  await mockSession(context)
  await page.goto('/')
  await hydrate(page)
  await (await sidebar(page)).locator('[data-nav-key="video"]').click()
  await expect(page).toHaveURL(/\/video$/)
  await (await sidebar(page)).getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-login').click()
  const dialog = page.getByTestId('auth-dialog')
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/\/video$/)
  await dialog.getByTestId('auth-link-register').click()
  await expect(dialog.getByTestId('auth-register-form')).toBeVisible()
  await dialog.getByTestId('auth-link-login').click()
  await expect(dialog.getByTestId('auth-login-form')).toBeVisible()
  await dialog.getByTestId('auth-link-forgot-password').focus()
  await page.keyboard.press('Tab')
  await expect(dialog.locator('.modal-dialog__close')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByTestId('auth-link-forgot-password')).toBeFocused()
  await expect.poll(() => dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialog.screenshot({ path: info.outputPath('auth-dialog.png'), scale: 'css' })
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await dialog.screenshot({ path: info.outputPath('auth-dialog-dark.png'), scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/video$/)
  await (await sidebar(page)).getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-login').click()
  await dialog.getByTestId('auth-login-account').fill('auth-review')
  await dialog.getByTestId('auth-login-password').fill('Password1234')
  await dialog.getByTestId('auth-login-submit').click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/video$/)
})

test('sidebar collapse retains the same navigation element and centers its icons', async ({ page }, info) => {
  test.skip(info.project.name.includes('mobile'), 'Desktop navigation rail')
  await page.goto('/')
  await hydrate(page)
  const region = page.getByTestId('desktop-sidebar-region')
  const home = region.locator('[data-nav-key="home"]')
  await home.evaluate(element => element.setAttribute('data-retained', 'true'))
  await region.getByTestId('sidebar-toggle').click()
  await expect(region.getByTestId('app-sidebar')).toHaveAttribute('data-collapsed', 'true')
  await expect(home).toHaveAttribute('data-retained', 'true')
  await expect.poll(async () => {
    const link = (await home.boundingBox())!
    const icon = (await home.getByTestId('sidebar-icon').boundingBox())!
    return Math.abs(link.x + link.width / 2 - icon.x - icon.width / 2)
  }).toBeLessThan(2)
  await region.screenshot({ path: info.outputPath('sidebar-collapsed.png'), scale: 'css' })
  await region.getByTestId('sidebar-toggle').click()
  await expect(region.getByTestId('app-sidebar')).toHaveAttribute('data-collapsed', 'false')
  await expect(home).toHaveAttribute('data-retained', 'true')
})
