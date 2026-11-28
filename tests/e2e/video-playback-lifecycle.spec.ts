import { readFileSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })

const playback = readFileSync(new URL('../fixtures/media/playback-fixture.mp4', import.meta.url))
const articleId = '9007199254740993'
const title = '视频播放生命周期回归'
const episodes = ['101', '102', '103'].map((id, position) => ({
  id, title: `分集 ${position + 1}`, position, poster: null, subtitles: [],
  source: { id, url: `/api/v1/media/${id}/content`, mimeType: 'video/mp4', byteSize: playback.length, durationMs: 10_000 }
}))
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

async function openVideoIndex(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('[data-nav-key="video"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="video"]').click()
  }
  await expect(page.getByTestId('video-hero-title')).toHaveText(title)
}

async function enterVideo(page: Page, mediaReady: Promise<void> = Promise.resolve(), failFirstGrant = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/ws/**', route => route.abort())
  await page.routeWebSocket('**/ws/**', socket => socket.close())
  await page.route('**/api/v1/content/feed**', route => fulfill(route, {
    items: [{ id: articleId, authorId: '42', type: 'VIDEO', title, summary: '', cover: null,
      author: { id: '42', displayName: 'Test author', avatarUrl: null },
      stats: { views: 1, likes: 0, comments: 0, favorites: 0 }, publishedAt: '2026-11-13T00:00:00Z',
      tags: [], preview: { kind: 'VIDEO', durationMs: 30_000 } }], nextCursor: null, hasMore: false, size: 20
  }))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route(`**/api/v1/content/articles/${articleId}`, route => fulfill(route, {
    id: articleId, authorId: '42', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL',
    slug: null, title, summary: '', bodyHtml: '', version: 1, tags: [], taxonomy: [], cover: null,
    publishedAt: '2026-11-13T00:00:00Z', updatedAt: '2026-11-13T00:00:00Z',
    author: { id: '42', displayName: 'Test author', avatarUrl: null },
    stats: { views: 1, likes: 0, comments: 0, favorites: 0 }, content: { kind: 'VIDEO', episodes }
  }))
  await page.route('**/api/v1/media/*/grants', async route => {
    if (failFirstGrant) {
      failFirstGrant = false
      return route.fulfill({ status: 503, contentType: 'application/problem+json', json: {
        status: 503, code: 'api.unavailable', title: 'Service unavailable', detail: '媒体服务暂不可用'
      } })
    }
    const url = new URL(route.request().url()).pathname.replace(/\/grants$/, '/content')
    return fulfill(route, { url, method: 'GET', headers: {}, credentials: 'include',
      expiresAt: new Date(Date.now() + 300_000).toISOString() })
  })
  await page.route('**/api/v1/media/*/content', async route => {
    await mediaReady
    await route.fulfill({ contentType: 'video/mp4', body: playback })
  })
  await page.route('**/api/v1/content/videos/episodes/*/danmaku**', route => fulfill(route, { items: [], hasMore: false, nextCursor: null }))
  await page.route('**/api/v1/content/videos/episodes/*/watching', route => fulfill(route, { watching: 0 }))
  await page.route('**/api/v1/users/42', route => fulfill(route, { id: '42', nickname: 'Test author', role: 'USER', level: 1 }))
  await page.route('**/api/v1/interaction/articles/*/status', route => fulfill(route, { liked: false }))
  await page.route('**/api/v1/collections/articles/*/status', route => fulfill(route, { collected: false }))
  await page.route('**/api/v1/interaction/articles/*/comments?**', route => fulfill(route, { items: [], nextCursor: null, hasMore: false }))
  await page.route('**/api/v1/recommendations/related/*?**', route => fulfill(route, []))
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await openVideoIndex(page)
  await page.getByTestId('video-hero-title').click()
  await expect(page.getByTestId('video-detail-title')).toHaveText(title)
}


async function startPendingPlayback(page: Page) {
  const host = page.getByTestId('artplayer-host')
  const video = host.locator('video')
  await video.evaluate((element: HTMLVideoElement) => { element.muted = true })
  // The delayed response keeps controls hidden; exercise their existing playback handler directly.
  await host.locator('.art-controls-left .art-icon-play').dispatchEvent('click')
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false)
}

test('recovers from an unavailable media grant without leaving the episode', async ({ page }) => {
  await enterVideo(page, Promise.resolve(), true)
  await expect(page.getByTestId('video-player-skeleton')).toHaveCount(0)
  await page.getByTestId('video-player-retry').click()
  const video = page.getByTestId('artplayer-host').locator('video')
  await expect(video).toHaveAttribute('src', /101\/content$/)
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(3)
})

test('pausing a pending play request leaves no unhandled error and playback can be retried', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  let release!: () => void
  const mediaReady = new Promise<void>(resolve => { release = resolve })
  try {
    await enterVideo(page, mediaReady)
    const host = page.getByTestId('artplayer-host')
    const video = host.locator('video')
    await startPendingPlayback(page)
    await video.evaluate((element: HTMLVideoElement) => element.pause())
    release()
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(3)
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true)

    await host.locator('.art-state').click()
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
    await host.hover()
    await host.locator('.art-controls-left .art-icon-pause').click()
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true)
    expect(errors).toEqual([])
  } finally { release() }
})

test('leaving the video page cancels pending playback and removes the player', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  let release!: () => void
  const mediaReady = new Promise<void>(resolve => { release = resolve })
  try {
    await enterVideo(page, mediaReady)
    await startPendingPlayback(page)
    await openVideoIndex(page)
    await expect(page.getByTestId('artplayer-host')).toHaveCount(0)
    await expect(page.locator('.art-video-player')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally { release() }
})

test('episode changes preserve the player and allow playback after rapid switches', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await enterVideo(page)
  const host = page.getByTestId('artplayer-host')
  const video = host.locator('video')
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(3)
  const original = await video.elementHandle()
  await host.locator('.art-state').click()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)

  const desktopEpisodes = page.getByTestId('desktop-episode-list')
  const list = await desktopEpisodes.isVisible() ? desktopEpisodes : page.getByTestId('mobile-episode-list')
  await list.getByTestId('video-episode-item').filter({ hasText: '分集 2' }).click()
  await list.getByTestId('video-episode-item').filter({ hasText: '分集 3' }).click()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.src)).toContain('/103/content')
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(3)
  expect(await video.evaluate((element, first) => element === first, original)).toBe(true)
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false)

  await video.evaluate((element: HTMLVideoElement) => element.pause())
  await host.locator('.art-state').click()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false)
  expect(errors).toEqual([])
})
