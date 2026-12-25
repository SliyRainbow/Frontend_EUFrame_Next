import { expect, test } from '@playwright/test'
import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

test('sidebar navigation keeps submenus closed until their arrow is activated', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sections = [{ key: 'video', type: 'VIDEO' }, { key: 'gallery', type: 'GALLERY' }, { key: 'games', type: 'GAME' }]
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ data }) })
  await page.route('**/api/v1/content/taxonomy**', route => route.fulfill(fulfill({
    terms: sections.map((section, index) => ({
      id: String(index + 10),
      articleType: section.type,
      key: 'first',
      nameZh: '第一分类',
      nameEn: 'First',
      active: true,
      position: 0,
      description: null,
      parentId: null
    }))
  })))
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => route.fulfill(fulfill({ items: [], nextCursor: null, hasMore: false, size: 20 })))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const mobile = info.project.name.includes('mobile')
  async function sidebar() {
    if (!mobile) return page.getByTestId('desktop-sidebar-region')
    const drawer = page.getByTestId('mobile-sidebar-drawer')
    if (await drawer.getAttribute('data-open') !== 'true') await page.getByTestId('topbar-mobile-menu').click()
    return drawer
  }
  // Browser route mocks do not intercept SSR requests. Enter a content page so
  // its client-side catalog request supplies the mocked sidebar categories.
  await (await sidebar()).locator('[data-nav-key="video"]').click()
  await expect(page).toHaveURL(url => url.pathname === '/video')
  for (const section of sections) {
    let nav = await sidebar()
    await expect(nav.locator(`[data-nav-toggle="${section.key}"]`)).toHaveAttribute('aria-expanded', 'false')
    await nav.locator(`[data-nav-key="${section.key}"]`).click()
    await expect(page).toHaveURL(url => url.pathname === `/${section.key}` && !url.searchParams.has('category'))
    nav = await sidebar()
    const toggle = nav.locator(`[data-nav-toggle="${section.key}"]`)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.locator(`[data-nav-key="${section.key}"]`)).toHaveAttribute('data-active', 'true')
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page).toHaveURL(url => url.pathname === `/${section.key}` && !url.searchParams.has('category'))
    const child = nav.locator(`[data-nav-submenu="${section.key}"] a[href*="?category="]`).first()
    const category = new URL((await child.getAttribute('href'))!, 'http://localhost').searchParams.get('category')
    await child.click()
    await expect(page).toHaveURL(url => url.searchParams.get('category') === category)
    nav = await sidebar()
    await expect(nav.locator(`[data-nav-toggle="${section.key}"]`)).toHaveAttribute('aria-expanded', 'true')
    await nav.locator(`[data-nav-toggle="${section.key}"]`).click()
    await nav.locator(`[data-nav-key="${section.key}"]`).click()
    await expect(page).toHaveURL(url => !url.searchParams.has('category'))
    nav = await sidebar()
    await expect(nav.locator(`[data-nav-toggle="${section.key}"]`)).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.locator(`[data-nav-submenu="${section.key}"]`)).toBeHidden()
  }
  await (await sidebar()).screenshot({ path: info.outputPath('manual-submenus.png'), scale: 'css' })
})

test('admin sidebar locks first child on parent click and never auto-expands unselected sections', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const consoleIssues: string[] = []
  page.on('pageerror', e => consoleIssues.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' || msg.type() === 'warning') {
      if (
        text.includes('Lit is in dev mode')
        || text.includes('<Suspense> is an experimental feature')
        || text.includes('Images loaded lazily')
        || text.includes('GL Driver Message')
        || /^Failed to load resource: the server responded with a status of (?:401|403|503)\b/.test(text)
      ) {
        return
      }
      consoleIssues.push(`${msg.type()}: ${text}`)
    }
  })

  let signedIn = false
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
  await page.route('**/api/v1/system/settings', route => route.fulfill(fulfill({})))
  await page.route('**/api/v1/admin/dashboard/badges**', route => route.fulfill(fulfill({})))
  await page.route('**/api/v1/admin/content**', route => route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 })))
  await page.route('**/api/v1/admin/forum/topics**', route => route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 })))
  await page.route('**/api/v1/forum/boards**', route => route.fulfill(fulfill([])))
  await page.route('**/api/v1/content/documents**', route => route.fulfill(fulfill({ items: [], categories: [] })))

  await gotoWithLoginDialog(page, '/admin/content')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('admin')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/admin\/content$/)
  const adminShell = page.locator('[data-testid="app-shell"][data-layout-scope="admin"]')
  await expect(adminShell).toBeVisible()

  const mobile = info.project.name.includes('mobile')
  async function sidebar() {
    if (!mobile) return adminShell.getByTestId('desktop-sidebar-region')
    const drawer = adminShell.getByTestId('mobile-sidebar-drawer')
    if (await drawer.getAttribute('data-open') !== 'true') {
      await adminShell.getByTestId('topbar-mobile-menu').click()
      await expect(drawer).toHaveAttribute('data-open', 'true')
    }
    return drawer
  }

  let nav = await sidebar()
  await expect(nav.locator('[data-nav-key="admin-works"]')).toHaveAttribute('data-active', 'true')
  await expect(nav.locator('[data-nav-toggle="admin-works"]')).toHaveAttribute('aria-expanded', 'false')
  await expect(nav.locator('[data-nav-toggle="admin-forum"]')).toHaveAttribute('aria-expanded', 'false')

  // 点击「社区论坛」父标签：直达 /admin/forum，锁定首子项「帖子管理」，作品管理与社区论坛均不自动展开
  await nav.locator('[data-nav-key="admin-forum"]').click()
  await expect(page).toHaveURL(/\/admin\/forum$/)
  nav = await sidebar()
  await expect(nav.locator('[data-nav-key="admin-works"]')).toHaveAttribute('data-active', 'false')
  await expect(nav.locator('[data-nav-toggle="admin-works"]')).toHaveAttribute('aria-expanded', 'false')
  await expect(nav.locator('[data-nav-submenu="admin-works"]')).toBeHidden()
  await expect(nav.locator('[data-nav-key="admin-forum"]')).toHaveAttribute('data-active', 'true')
  await expect(nav.locator('[data-nav-toggle="admin-forum"]')).toHaveAttribute('aria-expanded', 'false')
  await expect(nav.locator('[data-nav-submenu="admin-forum"]')).toBeHidden()

  // 手动点击「社区论坛」右侧箭头后才展开，且第一个子标签自动处于高亮锁定状态
  await nav.locator('[data-nav-toggle="admin-forum"]').click()
  await expect(nav.locator('[data-nav-toggle="admin-forum"]')).toHaveAttribute('aria-expanded', 'true')
  await expect(nav.locator('[data-nav-toggle="admin-works"]')).toHaveAttribute('aria-expanded', 'false')
  await expect(nav.locator('[data-nav-key="admin-forum-topics"]')).toHaveAttribute('data-active', 'true')
  await nav.screenshot({ path: info.outputPath('admin-manual-submenus.png'), scale: 'css' })

  expect(consoleIssues).toEqual([])
})
