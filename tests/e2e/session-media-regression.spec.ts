import { expect, test } from '@playwright/test'

test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable backend and actual media fixture')

test('authenticated focus preserves playback and network reconnection restores video and private subscriptions', async ({ page, context }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    const native = window.WebSocket
    const probe = { sockets: [] as WebSocket[], statsSubscriptions: 0, privateSubscriptions: 0, authenticatedConnections: 0 }
    Object.assign(window, { socketProbe: probe })
    window.WebSocket = class extends native {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols)
        probe.sockets.push(this)
      }

      override send(data: string | Blob | BufferSource) {
        if (typeof data === 'string') {
          if (data.includes('SUBSCRIBE') && data.includes('/topic/video-episode.stats.')) probe.statsSubscriptions++
          if (data.includes('SUBSCRIBE') && data.includes('/user/exchange/amq.direct/messages')) probe.privateSubscriptions++
          if (data.includes('CONNECT') && data.includes('Authorization:Bearer')) probe.authenticatedConnections++
        }
        super.send(data)
      }
    }
  })
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('browser-fixture')
  await page.getByTestId('auth-login-password').fill('FixturePassword1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/video/976001')
  await expect(page.getByTestId('watching-count')).toHaveText(/^\s*1\s/, { timeout: 20_000 })
  const video = page.locator('video').first()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2)
  await video.evaluate((element: HTMLVideoElement) => { element.pause(); element.currentTime = 8; element.playbackRate = 1.5; element.volume = 0.3 })
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.seeking)).toBe(false)
  await video.evaluate((element: HTMLVideoElement) => {
    Object.assign(window, { playbackProbe: { video: element, events: [] as string[] } })
    for (const event of ['loadstart', 'emptied']) element.addEventListener(event, () => {
      (window as unknown as { playbackProbe: { events: string[] } }).playbackProbe.events.push(event)
    })
  })
  const revalidated = page.waitForResponse(response => response.url().endsWith('/api/users/me') && response.status() === 200)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await revalidated
  // Observe beyond the response microtask so queued Vue watchers and media events settle.
  await page.waitForTimeout(300)
  expect(await video.evaluate((element: HTMLVideoElement) => ({ time: element.currentTime, rate: element.playbackRate, paused: element.paused })))
    .toEqual({ time: 8, rate: 1.5, paused: true })
  const before = await page.evaluate(() => {
    const probe = (window as unknown as { socketProbe: { statsSubscriptions: number, privateSubscriptions: number, authenticatedConnections: number } }).socketProbe
    return { stats: probe.statsSubscriptions, private: probe.privateSubscriptions, authenticated: probe.authenticatedConnections }
  })
  expect(before.stats).toBeGreaterThan(0)
  expect(before.private).toBeGreaterThan(0)
  let tickets = 0
  page.on('request', request => { if (request.url().endsWith('/api/auth/ws-ticket')) tickets++ })
  await context.setOffline(true)
  await page.evaluate(() => {
    for (const socket of (window as unknown as { socketProbe: { sockets: WebSocket[] } }).socketProbe.sockets) socket.close()
  })
  await expect(page.getByTestId('watching-count')).toHaveText(/^\s*0\s/, { timeout: 10_000 })
  await context.setOffline(false)
  await expect(page.getByTestId('watching-count')).toHaveText(/^\s*1\s/, { timeout: 25_000 })
  await expect.poll(() => page.evaluate(() => {
    const probe = (window as unknown as { socketProbe: { privateSubscriptions: number } }).socketProbe
    return probe.privateSubscriptions
  }), { timeout: 25_000 }).toBeGreaterThan(before.private)
  const after = await page.evaluate(() => {
    const socket = (window as unknown as { socketProbe: { statsSubscriptions: number, authenticatedConnections: number } }).socketProbe
    const playback = (window as unknown as { playbackProbe: { video: HTMLVideoElement, events: string[] } }).playbackProbe
    return { stats: socket.statsSubscriptions, authenticated: socket.authenticatedConnections,
      events: playback.events, sameVideo: playback.video === document.querySelector('video') }
  })
  expect(after.stats).toBeGreaterThan(before.stats)
  expect(after.authenticated).toBeGreaterThanOrEqual(before.authenticated + 2)
  expect(tickets).toBeGreaterThanOrEqual(2)
  expect(after.events).toEqual([])
  expect(after.sameVideo).toBe(true)
  expect(await video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBe(8)
})

test('focus does not restart search or erase the current wallet page', async ({ page }) => {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('browser-fixture')
  await page.getByTestId('auth-login-password').fill('FixturePassword1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/search?q=Browser&tab=video&page=2')
  await expect(page.getByTestId('video-card').first()).toBeVisible()
  let searchReads = 0
  page.on('request', request => { if (request.url().includes('/api/search/result')) searchReads++ })
  const checked = page.waitForResponse(response => response.url().endsWith('/api/users/me') && response.status() === 200)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await checked
  await page.waitForTimeout(300)
  expect(searchReads).toBe(0)
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByTestId('video-card').first()).toBeVisible()

  await page.goto('/account/wallet')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const next = page.getByTestId('pagination-bar').getByRole('button', { name: /下一页|^Next$/ })
  await expect(next).toBeEnabled()
  const pageTwo = page.waitForResponse(response => response.url().includes('/wallet/history?') && response.url().includes('page=2'))
  await next.click()
  expect((await pageTwo).status()).toBe(200)
  let walletReads = 0
  page.on('request', request => { if (request.url().includes('/wallet/history')) walletReads++ })
  const walletChecked = page.waitForResponse(response => response.url().endsWith('/api/users/me') && response.status() === 200)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await walletChecked
  await page.waitForTimeout(300)
  expect(walletReads).toBe(0)
  await expect(page.getByTestId('pagination-bar').getByRole('button', { name: /上一页|^Previous$/ })).toBeEnabled()
})
