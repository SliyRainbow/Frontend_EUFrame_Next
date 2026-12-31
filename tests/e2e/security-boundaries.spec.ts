import { expect, test } from '@playwright/test'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable backend and synthetic OAuth handoffs')

test('deep stored rich text survives server rendering and browser hydration', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const response = await page.goto('/video/976060')
  expect(response?.status()).toBe(200)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page.getByTestId('video-detail-title')).toHaveText('Browser video 60')
  await expect(page.getByTestId('article-rich-text')).toHaveText('Nested browser text')
  expect(errors).toEqual([])
})

test('QQ binding rejects a copied ticket and accepts its originating browser once', async ({ page, context, baseURL }, info) => {
  const mobile = info.project.name.includes('mobile')
  const device = mobile ? 'mobile' : 'desktop'
  const ticket = (mobile ? 'b' : 'a').repeat(64)
  const state = (mobile ? 'd' : 'c').repeat(64)
  const username = `browser_qq_${device}`
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const handoff = await page.goto(`/auth/qq/bind?ticket=${ticket}&returnTo=%2Faccount`)
  expect(handoff?.headers()['cache-control']).toBe('no-store')
  expect(handoff?.headers()['referrer-policy']).toBe('no-referrer')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page).toHaveURL(/\/auth\/qq\/bind$/)
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer')

  await page.getByTestId('qq-bind-account').fill(username)
  await page.getByTestId('qq-bind-password').fill('FixturePassword1234')
  const refused = page.waitForResponse(response => response.url().endsWith('/api/v1/auth/qq/bind'))
  await page.getByTestId('qq-bind-submit').click()
  expect((await refused).status()).toBe(400)
  await expect(page.getByTestId('qq-bind-error')).toBeVisible()
  expect((await context.cookies()).some(cookie => cookie.name === 'euframe_token')).toBe(false)

  await context.addCookies([{
    name: 'euframe_qq_state', value: state, domain: new URL(baseURL!).hostname,
    path: '/api/v1/auth/qq', httpOnly: true, sameSite: 'Lax'
  }])
  await page.getByTestId('qq-bind-password').fill('FixturePassword1234')
  await page.getByTestId('qq-bind-submit').click()
  await expect(page).toHaveURL(/\/account$/)
  const privatePage = await page.reload()
  expect(privatePage?.headers()['cache-control']).toBe('private, no-store')
  const personalizedHome = await context.request.get('/')
  expect(personalizedHome.headers()['cache-control']).toBe('private, no-store')
  const current = await context.request.get('/api/v1/me/profile')
  expect(current.status()).toBe(200)
  expect((await current.json()).data.username).toBe(username)
  expect((await context.cookies()).find(cookie => cookie.name === 'euframe_token')?.httpOnly).toBe(true)
  expect((await context.cookies()).some(cookie => cookie.name === 'euframe_qq_state')).toBe(false)

  const replay = await context.request.post('/api/v1/auth/qq/bind', {
    headers: { 'X-EUFrame-CSRF': '1', 'Cookie': `euframe_qq_state=${state}` },
    data: { ticket, account: username, password: 'FixturePassword1234' }
  })
  expect(replay.status()).toBe(400)
  expect(errors).toEqual([])
})
