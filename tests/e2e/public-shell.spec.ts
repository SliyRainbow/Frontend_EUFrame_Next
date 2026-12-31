import { expect, test, type Page } from '@playwright/test'

async function waitForAppHydration(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
}

test('public shell renders with baseline security headers', async ({ page }) => {
  const pageErrors: string[] = []
  const i18nBootErrors: string[] = []
  page.on('pageerror', (error) => {
    pageErrors.push(`${error.name}: ${error.message}`)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /MUST_BE_CALL_SETUP_TOP|SyntaxError:\s*26/.test(msg.text())) {
      i18nBootErrors.push(msg.text())
    }
  })

  const response = await page.goto('/')
  expect(response?.ok()).toBeTruthy()
  await waitForAppHydration(page)
  await expect(page.getByTestId('app-shell')).toBeVisible()
  await expect(page.getByTestId('app-topbar')).toBeVisible()
  await expect(page.getByTestId('home-root')).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(i18nBootErrors).toEqual([])

  const headers = response?.headers() ?? {}
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['x-content-type-options']).toBe('nosniff')
  const csp = headers['content-security-policy'] ?? ''
  expect(csp).toContain('frame-ancestors \'none\'')
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/)
  const nonce = csp.match(/script-src[^;]*'nonce-([^']+)'/)?.[1]
  expect(nonce).toBeTruthy()
  const inlineScriptNonces = await page.locator('script:not([src])').evaluateAll(
    scripts => scripts.map(script => (script as HTMLScriptElement).nonce)
  )
  expect(inlineScriptNonces.length).toBeGreaterThan(0)
  expect(inlineScriptNonces.every(value => value === nonce)).toBe(true)
})

test('sidebar navigation remains client-side SPA navigation', async ({ page }) => {
  await page.addInitScript(() => {
    if (window.top !== window) return
    const key = 'euframe-e2e-document-loads'
    sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) || '0') + 1))
  })
  await page.goto('/')
  await waitForAppHydration(page)
  const initialDocumentLoads = await page.evaluate(() => sessionStorage.getItem('euframe-e2e-document-loads'))

  const desktopSidebar = page.getByTestId('desktop-sidebar-region')
  if (await desktopSidebar.isVisible()) {
    await desktopSidebar.locator('[data-nav-key="video"]').evaluate(element => (element as HTMLElement).click())
  } else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="video"]').evaluate(element => (element as HTMLElement).click())
  }

  await expect(page).toHaveURL(/\/video$/)
  await expect(page.getByTestId('app-shell')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('euframe-e2e-document-loads'))).toBe(initialDocumentLoads)
})

test('slow feed APIs do not block sidebar route entry', async ({ page }) => {
  await page.addInitScript(() => {
    if (window.top !== window) return
    const key = 'euframe-e2e-slow-navigation-loads'
    sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) || '0') + 1))
  })
  await page.goto('/')
  await waitForAppHydration(page)
  const initialDocumentLoads = await page.evaluate(() => sessionStorage.getItem('euframe-e2e-slow-navigation-loads'))

  let releaseFeed!: () => void
  const pendingFeed = new Promise<void>((resolve) => { releaseFeed = resolve })
  let waitingFeeds = 0
  let completedFeeds = 0
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, async (route) => {
    if (new URL(route.request().url()).searchParams.get('type')?.toUpperCase() === 'VIDEO') {
      waitingFeeds++
      await pendingFeed
      completedFeeds++
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { items: [], nextCursor: null, hasMore: false, size: 20, personalized: false, seed: 42 } }) })
  })

  try {
    const desktopSidebar = page.getByTestId('desktop-sidebar-region')
    if (await desktopSidebar.isVisible()) {
      await desktopSidebar.locator('[data-nav-key="video"]').click()
    } else {
      await page.getByTestId('topbar-mobile-menu').click()
      await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="video"]').evaluate(element => (element as HTMLElement).click())
    }

    await expect(page).toHaveURL(/\/video$/)
    await expect(page.getByTestId('content-discovery-skeleton')).toBeVisible()
    await expect.poll(() => waitingFeeds).toBeGreaterThan(0)
    expect(completedFeeds).toBe(0)
    expect(await page.evaluate(() => sessionStorage.getItem('euframe-e2e-slow-navigation-loads'))).toBe(initialDocumentLoads)
  } finally {
    releaseFeed()
  }
})

test('messages page is reachable from the topbar notification button on desktop and mobile and keeps guest-only actions behind authentication', async ({ page }) => {
  await page.goto('/')
  await waitForAppHydration(page)

  const notificationButton = page.getByTestId('notification-button')
  await expect(notificationButton).toBeVisible()
  const overflow = await page.getByTestId('app-topbar').evaluate(el => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  await notificationButton.click()
  await expect(page).toHaveURL(/\/messages$/)
  await expect(page.getByTestId('messages-page')).toBeVisible()
  await expect(page.getByTestId('messages-guest')).toBeVisible()
  await expect(page.getByTestId('messages-guest-login')).toBeVisible()
})

async function selectLocaleFromUserMenu(page: Page, locale: 'zh-CN' | 'en-US') {
  const desktopSidebar = page.getByTestId('desktop-sidebar-region')
  const region = (await desktopSidebar.isVisible())
    ? desktopSidebar
    : (await page.getByTestId('topbar-mobile-menu').click(), page.getByTestId('mobile-sidebar-drawer'))

  const menuPanel = region.getByTestId('user-menu-panel')
  if (!(await menuPanel.isVisible())) {
    await region.getByTestId('user-menu-trigger').click()
    await expect(menuPanel).toBeVisible()
  }

  await region.getByTestId(`locale-${locale}`).click()
}

test('document lang attribute updates on client locale switches and persists across SSR reloads', async ({ page }) => {
  await page.goto('/')
  await waitForAppHydration(page)

  await selectLocaleFromUserMenu(page, 'en-US')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')

  const enReload = await page.reload()
  expect(enReload?.ok()).toBeTruthy()
  expect(await enReload?.text()).toMatch(/<html\b[^>]*\blang="en-US"/)
  await waitForAppHydration(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')

  await selectLocaleFromUserMenu(page, 'zh-CN')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')

  const zhReload = await page.reload()
  expect(zhReload?.ok()).toBeTruthy()
  expect(await zhReload?.text()).toMatch(/<html\b[^>]*\blang="zh-CN"/)
  await waitForAppHydration(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
})
