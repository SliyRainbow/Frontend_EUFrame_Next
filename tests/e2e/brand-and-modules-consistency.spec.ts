import { expect, test, type Locator, type Page } from '@playwright/test'
import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

async function activeSidebar(page: Page, scope: 'default' | 'creator' | 'admin', mobile: boolean): Promise<Locator> {
  const shell = page.locator(`[data-testid="app-shell"][data-layout-scope="${scope}"]`)
  await expect(shell).toBeVisible()
  if (!mobile) return shell.getByTestId('desktop-sidebar-region')
  const drawer = shell.getByTestId('mobile-sidebar-drawer')
  if (await drawer.getAttribute('data-open') !== 'true') {
    await shell.getByTestId('topbar-mobile-menu').click()
    await expect(drawer).toHaveAttribute('data-open', 'true')
  }
  return drawer
}

test('all workspaces uniformly render text brand when logoUrl is empty and uniformly render image logo when configured', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)

  let signedIn = false
  let currentLogoUrl = ''
  const admin = { id: '1', username: 'admin', nickname: '管理员', role: 'ADMIN', level: 6, experience: 1200 }
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ data }) })

  await page.route('**/api/v1/me/profile', route =>
    signedIn
      ? route.fulfill(fulfill(admin))
      : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  )
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return route.fulfill(fulfill(admin))
  })
  await page.route('**/api/v1/system/settings', route => route.fulfill(fulfill({
    site: { siteName: 'EUFrameNext', logoUrl: currentLogoUrl }
  })))
  await page.route('**/api/v1/content/taxonomy**', route => route.fulfill(fulfill({ terms: [] })))
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, route =>
    route.fulfill(fulfill({ items: [], nextCursor: null, hasMore: false, size: 20 })))
  await page.route('**/api/v1/content/creator/dashboard**', route =>
    route.fulfill(fulfill({ totalWorks: 0, publishedWorks: 0, pendingWorks: 0, totalViews: 0, totalLikes: 0, totalComments: 0, totalFavorites: 0, worksByType: {}, recentWorks: [] })))
  await page.route('**/api/v1/admin/content**', route =>
    route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 })))
  await page.route('**/api/v1/admin/dashboard/badges**', route => route.fulfill(fulfill({})))

  const mobile = info.project.name.includes('mobile')

  await gotoWithLoginDialog(page, '/admin/content')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('admin')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/admin\/content$/)

  // Trigger client settings refresh so browser route mock supplies EUFrameNext + empty logoUrl
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))

  // 1. 管理中心工作台：无 logoUrl 时不显示图片，统一显示 EUFrameNext 文字品牌
  let nav = await activeSidebar(page, 'admin', mobile)
  await expect(nav.getByTestId('sidebar-logo')).toHaveCount(0)
  await expect(nav.getByTestId('sidebar-brand-name')).toBeVisible()
  await expect(nav.getByTestId('sidebar-brand-name')).toHaveText('EUFrameNext')

  // 2. 返回前台公开页（首页 + 视频分区）：同样无图片，统一显示 EUFrameNext 文字品牌
  await nav.getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-return-home').click()
  await expect(page).toHaveURL(/\/$/)
  nav = await activeSidebar(page, 'default', mobile)
  await expect(nav.getByTestId('sidebar-logo')).toHaveCount(0)
  await expect(nav.getByTestId('sidebar-brand-name')).toBeVisible()
  await expect(nav.getByTestId('sidebar-brand-name')).toHaveText('EUFrameNext')

  await nav.locator('[data-nav-key="video"]').click()
  await expect(page).toHaveURL(/\/video$/)
  nav = await activeSidebar(page, 'default', mobile)
  await expect(nav.getByTestId('sidebar-logo')).toHaveCount(0)
  await expect(nav.getByTestId('sidebar-brand-name')).toHaveText('EUFrameNext')

  // 3. 进入创作中心工作台（/creator）：同样无图片，统一显示 EUFrameNext 文字品牌
  if (mobile) {
    const backdrop = page.getByTestId('mobile-sidebar-backdrop')
    const box = await backdrop.boundingBox()
    await backdrop.click({ position: { x: (box?.width ?? 412) - 24, y: 120 } })
  }
  await page.getByTestId('upload-button').click()
  await expect(page).toHaveURL(/\/creator$/)
  nav = await activeSidebar(page, 'default', mobile)
  await expect(nav.locator('[data-nav-key="creator-new"]')).toBeVisible()
  await expect(nav.getByTestId('sidebar-logo')).toHaveCount(0)
  await expect(nav.getByTestId('sidebar-brand-name')).toBeVisible()
  await expect(nav.getByTestId('sidebar-brand-name')).toHaveText('EUFrameNext')

  // 4. 当站长配置了 logoUrl 后，全工作台统一切换为图片 Logo 并将文字转为 sr-only
  currentLogoUrl = '/logo.svg'
  await page.evaluate(() => {
    const channel = new BroadcastChannel('euframe-site-settings')
    channel.postMessage({ type: 'site-settings-changed', id: `e2e-${Date.now()}`, changedAt: Date.now() })
    channel.close()
  })
  await expect(nav.getByTestId('sidebar-logo')).toBeVisible()
  await expect(nav.getByTestId('sidebar-brand-name')).toHaveClass(/sr-only/)
})
