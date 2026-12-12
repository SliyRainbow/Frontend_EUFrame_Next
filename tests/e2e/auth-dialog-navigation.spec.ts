import { expect, test, type Page, type BrowserContext } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

async function mockSession(context: BrowserContext) {
  let signedIn = false
  const profile = { id: '42', username: 'auth-review', nickname: 'Auth review', role: 'USER', level: 1, experience: 0 }
  await mockAuthenticatedBackground(context)
  await context.route('**/api/v1/me/profile', route => route.fulfill({ status: signedIn ? 200 : 401, contentType: 'application/json', body: JSON.stringify(signedIn ? { data: profile } : { code: 401 }) }))
  await context.route('**/api/v1/messages/unread', route => route.fulfill({ contentType: 'application/json', body: "{\"data\":{\"total\":0}}" }))
  await context.route('**/api/v1/messages/notifications/unread', route => route.fulfill({ contentType: 'application/json', body: "{\"data\":{\"total\":0}}" }))
  await context.route('**/api/v1/auth/login', async route => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    const { id, username, nickname } = profile
    await route.fulfill({ json: { data: { id, username, nickname } } })
  })
  await context.route('**/api/v1/auth/logout', async route => {
    signedIn = false
    await route.fulfill({ status: 204, headers: {
      'set-cookie': 'euframe_session_hint=; Path=/; Max-Age=0; SameSite=Lax'
    } })
  })
  return { isSignedIn: () => signedIn }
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
  await page.goto('/docs')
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
  await page.goto('/docs')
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

for (const channel of ['recommended', 'latest'] as const) {
  test(`home ${channel} reloads after inline login and logout without navigating away`, async ({ page, context }) => {
    const session = await mockSession(context)
    await context.route('**/api/v1/recommendations/interests', route => route.fulfill({ json: {
      data: { options: [], declared: [], onboardingPending: false }
    } }))
    await context.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => {
      const signedIn = session.isSignedIn()
      return route.fulfill({ json: { data: {
        items: [{
          id: signedIn ? '990002' : '990001', type: 'VIDEO', title: signedIn ? '登录后的作品' : '游客作品',
          summary: '', cover: null, tags: [], publishedAt: '2026-11-30T00:00:00Z',
          author: { id: '42', displayName: '创作者', avatarUrl: null },
          stats: { views: 100, likes: 3, comments: 0, favorites: 0 },
          preview: { kind: 'VIDEO', durationMs: 60000 }
        }],
        size: 20, hasMore: false, nextCursor: null, personalized: signedIn
      } } })
    })

    await page.goto('/docs')
    await hydrate(page)
    await (await sidebar(page)).locator('[data-nav-key="home"]').click()
    if (channel === 'latest') await page.getByTestId('home-latest-button').click()
    const feed = page.getByTestId(`home-feed-panel-${channel}`)
    await expect(feed.getByTestId('mixed-content-card')).toContainText(['游客作品'])
    await expect(page.getByTestId(`home-card-waterfall-skeleton-${channel}`)).toHaveCount(0)

    await (await sidebar(page)).getByTestId('user-menu-trigger').click()
    await page.getByTestId('user-menu-login').click()
    const dialog = page.getByTestId('auth-dialog')
    await dialog.getByTestId('auth-login-account').fill('auth-review')
    await dialog.getByTestId('auth-login-password').fill('Password1234')
    await dialog.getByTestId('auth-login-submit').click()
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
    await expect(feed.getByTestId('mixed-content-card')).toContainText(['登录后的作品'])
    await expect(page.getByTestId(`home-card-waterfall-skeleton-${channel}`)).toHaveCount(0)

    await (await sidebar(page)).getByTestId('user-menu-trigger').click()
    await page.getByTestId('user-menu-logout').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(feed.getByTestId('mixed-content-card')).toContainText(['游客作品'])
    await expect(page.getByTestId(`home-card-waterfall-skeleton-${channel}`)).toHaveCount(0)
  })
}
