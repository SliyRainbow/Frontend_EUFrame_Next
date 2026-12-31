import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

const ADMIN_ID = '9007199254740993'
const AUTHOR_ID = '9007199254740994'
const EPISODE_ID = '9007199254740995'

const sessionProfile = {
  id: ADMIN_ID,
  username: 'e2e-admin',
  nickname: 'E2E Admin',
  email: 'admin@example.test',
  avatar: null,
  banner: null,
  bio: null,
  ipLocation: null,
  role: 'ADMIN',
  createdAt: '2026-08-01T00:00:00Z',
  level: 1,
  experience: 0
}

/**
 * 等应用完成 hydration 再交互。
 *
 * 不等的后果有两种，都会让用例以难以定位的方式失败：
 *   1. SSR 输出的 <form> 上还没有 Vue 的 @submit.prevent，点提交会触发浏览器原生
 *      表单提交 —— 整页 GET 回当前地址，既不跳转也不报错；
 *   2. 侧栏 NuxtLink 此时只是普通 <a>，点击是整页跳转，页面数据由 Nitro 在服务端取，
 *      而 page.route 只能拦浏览器发出的请求，mock 会静默失效。
 *
 * app.vue 在 onMounted 里写入 data-euframe-hydrated 正是为此提供的确定性信号。
 */
async function waitForAppHydration(page: Page) {
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
}

async function fulfillApi(route: Route, data: unknown) {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data })
  })
}

async function installLoginMocks(page: Page, ticketRequested?: () => void) {
  await mockAuthenticatedBackground(page, ticketRequested)
  let loginBody: unknown
  await page.route('**/api/v1/auth/login', async (route) => {
    loginBody = route.request().postDataJSON()
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        'set-cookie': 'euframe_token=e2e-http-only-token; Path=/; HttpOnly; SameSite=Lax'
      },
      body: JSON.stringify({ data: { id: ADMIN_ID, username: 'e2e-admin', nickname: 'E2E Admin', avatar: null } })
    })
  })
  await page.route('**/api/v1/me/profile', route => fulfillApi(route, sessionProfile))
  return () => loginBody
}

async function loginThroughUi(page: Page, ticketRequested?: () => void) {
  const readLoginBody = await installLoginMocks(page, ticketRequested)
  await gotoWithLoginDialog(page)
  await waitForAppHydration(page)
  await page.getByTestId('auth-login-account').fill('e2e-admin')
  await page.getByTestId('auth-login-password').fill('correct-password')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/$/)
  return readLoginBody()
}

function feedItem() {
  return {
    id: ADMIN_ID,
    authorId: AUTHOR_ID,
    type: 'VIDEO',
    title: 'E2E 播放器回归视频',
    summary: '用于验证详情页与播放器加载。',
    cover: {
      id: '1',
      url: 'javascript:alert(1)',
      width: 1280,
      height: 720
    },
    author: { id: AUTHOR_ID, displayName: 'E2E Author', avatarUrl: 'javascript:alert(2)' },
    stats: { views: 12, likes: 2, comments: 0, favorites: 0 },
    publishedAt: '2026-08-01T00:00:00Z',
    tags: ['e2e'],
    preview: { kind: 'VIDEO', durationMs: 1200 }
  }
}

function articleDetail() {
  return {
    id: ADMIN_ID,
    authorId: AUTHOR_ID,
    type: 'VIDEO',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    title: 'E2E 播放器回归视频',
    summary: '用于验证详情页与播放器加载。',
    bodyHtml: '<p>播放器详情回归内容</p>',
    rating: 'GENERAL',
    publishedAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    version: 1,
    tags: ['e2e'],
    cover: {
      id: '2',
      url: 'https://cdn.example.test/e2e-cover.jpg',
      mimeType: 'image/jpeg',
      byteSize: 1,
      durationMs: null,
      width: 1280,
      height: 720
    },
    author: { id: AUTHOR_ID, displayName: 'E2E Author', avatarUrl: null },
    stats: { views: 12, likes: 2, comments: 0, favorites: 0 },
    content: {
      kind: 'VIDEO',
      episodes: [{
        id: EPISODE_ID,
        title: '第一集',
        position: 0,

        source: {
          id: '3',
          url: 'https://cdn.example.test/e2e-video.mp4',
          mimeType: 'video/mp4',
          byteSize: 1,
          durationMs: 1200,
          width: 1280,
          height: 720
        },
        poster: null,
        subtitles: [{
          id: '4', languageTag: 'zh-CN', label: 'Chinese', format: 'ASS', defaultSubtitle: true, position: 0,
          source: {
            id: '4', url: '/api/v1/media/4/content', mimeType: 'text/plain',
            byteSize: 0, durationMs: null, width: null, height: null
          }
        }]
      }]
    }
  }
}

async function navigateToVideoChannel(page: Page) {
  const desktopSidebar = page.getByTestId('desktop-sidebar-region')
  if (await desktopSidebar.isVisible()) {
    await desktopSidebar.locator('[data-nav-key="video"]').click()
  } else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="video"]').click()
  }
  await expect(page).toHaveURL(/\/video$/)
}

test('login keeps the session in an HttpOnly cookie', async ({ page, context }) => {
  const loginBody = await loginThroughUi(page)

  expect(loginBody).toEqual({ account: 'e2e-admin', password: 'correct-password' })
  const cookie = (await context.cookies()).find(item => item.name === 'euframe_token')
  expect(cookie?.httpOnly).toBe(true)
  expect(cookie?.value).toBe('e2e-http-only-token')
  await expect(page.getByTestId('app-shell')).toBeVisible()
})

test('content detail preserves exact IDs and retries subtitles through the real player settings', async ({ page }) => {
  await page.goto('/')
  // 必须等到可交互再点侧栏：hydration 前的 NuxtLink 是普通 <a>，整页跳转会让频道数据
  // 改由 Nitro 在服务端获取，下面这些 page.route mock 拦不到，视频卡片自然渲染不出来。
  await waitForAppHydration(page)
  await page.route('**/api/v1/content/feed**', route => fulfillApi(route, {
    items: [feedItem()],
    nextCursor: null,
    hasMore: false,
    size: 1
  }))
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, route => fulfillApi(route, {
    items: [feedItem()], nextCursor: null, hasMore: false, size: 1,
    personalized: false, seed: 42, reasons: []
  }))
  await page.route(`**/api/v1/content/articles/${ADMIN_ID}`, route => fulfillApi(route, articleDetail()))
  await page.route('**/api/v1/media/4/grants', (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ purpose: 'PREVIEW' })
    return fulfillApi(route, {
      url: '/fixtures/subtitles/4.ass', method: 'GET', credentials: 'omit', headers: {},
      expiresAt: new Date(Date.now() + 300_000).toISOString()
    })
  })
  let failSubtitle = true
  await page.route('**/fixtures/subtitles/4.ass', route => route.fulfill(failSubtitle
    ? { status: 403, body: '' }
    : {
        contentType: 'text/plain; charset=utf-8',
        body: '[Script Info]\nScriptType: v4.00+\n[Events]\nDialogue: 0,0:00:00.00,0:00:05.00,Default,,0,0,0,,Subtitle regression\n'
      }))
  await page.route('**/api/v1/content/videos/episodes/*/danmaku', route => fulfillApi(route, {
    items: [],
    nextCursor: null,
    hasMore: false
  }))
  await page.route('**/api/v1/interaction/articles/*/status', route => fulfillApi(route, { liked: false }))
  await page.route('**/api/v1/collections/articles/*/status', route => fulfillApi(route, { collected: false }))
  await page.route('**/api/v1/interaction/articles/*/comments**', route => fulfillApi(route, { items: [], nextCursor: null, hasMore: false }))

  await navigateToVideoChannel(page)
  await expect(page.getByTestId('video-card').first()).toBeVisible()
  await page.getByTestId('video-card').first().click()

  await expect(page).toHaveURL(new RegExp(`/video/${ADMIN_ID}$`))
  await expect(page.getByTestId('video-detail-title')).toHaveText('E2E 播放器回归视频')
  await expect(page.getByTestId('video-player-panel')).toBeVisible()
  await expect(page.locator('.art-video-player.art-notice-show .art-notice-inner'))
    .toHaveText(/字幕加载失败|Subtitles could not be loaded/)
  await expect(page.getByTestId('video-subtitle-error')).toHaveCount(0)

  failSubtitle = false
  await page.locator('.art-control-setting').click()
  await page.locator('.art-setting-item[data-name="subtitle"]').click()
  await page.locator('.art-setting-item.art-current').filter({ hasText: 'Chinese' }).click()
  await expect.poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => {
    const cue = video.textTracks[0]?.cues?.[0]
    return cue instanceof VTTCue ? cue.text : ''
  })).toBe('Subtitle regression')
})

test('authenticated message and admin writes use backend contracts', async ({ page }) => {
  let ticketRequested = false
  await loginThroughUi(page, () => { ticketRequested = true })
  await page.route('**/api/v1/messages/conversations', route => fulfillApi(route, []))
  await page.route('**/api/v1/messages/unread', route => fulfillApi(route, { total: 0 }))

  await page.evaluate(() => {
    history.pushState({}, '', '/messages')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/\/messages$/)
  await expect(page.getByTestId('messages-shell')).toBeVisible()
  await expect.poll(() => ticketRequested).toBe(true)

  const writeUrls: string[] = []
  const writeBodies: unknown[] = []
  for (const pattern of [
    `**/api/v1/admin/users/${ADMIN_ID}`,
    `**/api/v1/admin/users/${ADMIN_ID}/wallet`,
    `**/api/v1/admin/growth/users/${ADMIN_ID}/adjust`
  ]) {
    await page.route(pattern, async (route) => {
      writeUrls.push(new URL(route.request().url()).pathname)
      writeBodies.push(route.request().postDataJSON())
      await fulfillApi(route, null)
    })
  }

  const responses = await page.evaluate(async (id) => {
    const requests = [
      fetch(`/api/v1/admin/users/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'ADMIN', status: 'ACTIVE' })
      }),
      fetch(`/api/v1/admin/users/${id}/wallet`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ balance: '1.00', reason: 'e2e', idempotencyKey: 'e2e-wallet-1' })
      }),
      fetch(`/api/v1/admin/growth/users/${id}/adjust`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount: 1, type: 'POINTS', reason: 'e2e', idempotencyKey: 'e2e-growth-1' })
      })
    ]
    return (await Promise.all(requests)).map(response => response.ok)
  }, ADMIN_ID)

  expect(responses).toEqual([true, true, true])
  expect(writeUrls).toEqual([
    `/api/v1/admin/users/${ADMIN_ID}`,
    `/api/v1/admin/users/${ADMIN_ID}/wallet`,
    `/api/v1/admin/growth/users/${ADMIN_ID}/adjust`
  ])
  expect(writeBodies).toHaveLength(3)
})
