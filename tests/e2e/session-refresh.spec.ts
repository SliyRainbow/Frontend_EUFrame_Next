import { expect, test, type Page } from '@playwright/test'

async function openUserMenu(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) {
    await desktop.getByTestId('user-menu-trigger').click()
  } else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').getByTestId('user-menu-trigger').click()
  }
}

test('two tabs recover one HttpOnly session with a single cookie rotation', async ({ context, baseURL }) => {
  const origin = baseURL || 'http://127.0.0.1:3100'
  await context.addCookies([
    { name: 'euframe_session_hint', value: '1', url: origin },
    { name: 'euframe_refresh', value: 'old-refresh', domain: new URL(origin).hostname,
      path: '/api/auth', httpOnly: true, sameSite: 'Lax' }
  ])
  let rotations = 0
  await context.route('**/api/users/me', async route => {
    const current = (route.request().headers().cookie || '').includes('euframe_token=renewed')
    await route.fulfill({ status: current ? 200 : 401, contentType: 'application/json', body: JSON.stringify(current
      ? { code: 200, data: { id: '42', username: 'restored', nickname: 'Restored session', role: 'USER' } }
      : { code: 40101, data: null }) })
  })
  await context.route('**/api/auth/refresh', async route => {
    rotations++
    expect(route.request().headers()['x-euframe-csrf']).toBe('1')
    expect(route.request().headers().cookie).toContain('euframe_refresh=old-refresh')
    await route.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'set-cookie': 'euframe_token=renewed; Path=/; HttpOnly; SameSite=Lax' },
      body: JSON.stringify({ code: 200, data: { refreshed: true } }) })
  })
  const first = await context.newPage()
  const second = await context.newPage()
  await Promise.all([first.goto('/'), second.goto('/')])
  for (const page of [first, second]) {
    await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
    await expect.poll(() => page.evaluate(() => document.cookie)).not.toContain('euframe_token')
  }
  await expect.poll(() => rotations).toBe(1)
  expect((await context.cookies()).find(cookie => cookie.name === 'euframe_token'))
    .toMatchObject({ value: 'renewed', httpOnly: true })
})

test('manual login and logout synchronize the other tab without sending its own logout', async ({ context }) => {
  let signedIn = false
  let logoutRequests = 0
  await context.route('**/api/users/me', async route => {
    // 后端对没登录的请求回 401 + 标准信封（ApiAuthenticationEntryPoint）
    await route.fulfill({ status: signedIn ? 200 : 401, contentType: 'application/json', body: JSON.stringify(signedIn
      ? { code: 200, data: { id: '42', username: 'tabs', nickname: 'Tab user', role: 'USER' } }
      : { code: 401, message: '请先登录', messageKey: 'api.authentication_required', data: null }) })
  })
  // 登录与退出照后端写下、清掉会话提示 cookie：另一个标签页凭它知道有会话要核对
  await context.route('**/api/auth/login', async route => {
    signedIn = true
    await route.fulfill({ contentType: 'application/json',
      headers: { 'set-cookie': 'euframe_session_hint=1; Path=/; SameSite=Lax' },
      body: JSON.stringify({ code: 200, data: { id: '42', username: 'tabs', nickname: 'Tab user' } }) })
  })
  await context.route('**/api/auth/logout', async route => {
    signedIn = false
    logoutRequests++
    await route.fulfill({ contentType: 'application/json',
      headers: { 'set-cookie': 'euframe_session_hint=; Path=/; Max-Age=0; SameSite=Lax' },
      body: JSON.stringify({ code: 200, data: null }) })
  })
  const first = await context.newPage()
  const second = await context.newPage()
  await Promise.all([first.goto('/'), second.goto('/')])
  for (const page of [first, second]) await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await openUserMenu(first)
  await first.getByTestId('user-menu-login').click()
  await expect(first.getByTestId('auth-dialog')).toBeVisible()
  await openUserMenu(second)
  await expect(second.getByTestId('user-menu-login')).toBeVisible()
  await first.getByTestId('auth-login-account').fill('tabs')
  await first.getByTestId('auth-login-password').fill('Password1234')
  await first.getByTestId('auth-login-submit').click()
  await expect(second.getByTestId('user-menu-account')).toBeVisible()
  await openUserMenu(first)
  await first.getByTestId('user-menu-logout').click()
  await expect(second.getByTestId('user-menu-login')).toBeVisible()
  expect(logoutRequests).toBe(1)
})
