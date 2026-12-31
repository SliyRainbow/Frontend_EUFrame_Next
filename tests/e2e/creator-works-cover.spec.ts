import { expect, test, type Route } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { apiProblem } from '../fixtures/api-problem'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import type { CreatorDashboard, CreatorWorkItem } from '../../app/features/content/api/creatorDashboard'

test.use({ locale: 'zh-CN' })

const videoCoverSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4f378b"/><stop offset="100%" stop-color="#9a82db"/></linearGradient></defs><rect width="640" height="360" fill="url(#v)"/><circle cx="480" cy="120" r="64" fill="#fde68a"/><text x="48" y="290" fill="#ffffff" font-size="44" font-weight="bold">TWILIGHT</text></svg>'
const galleryCoverSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f766e"/><stop offset="100%" stop-color="#5eead4"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><rect x="60" y="60" width="520" height="240" rx="24" fill="rgba(255,255,255,0.18)"/><text x="88" y="210" fill="#ffffff" font-size="42" font-weight="bold">GALLERY</text></svg>'

const worksFixture: CreatorWorkItem[] = [
  {
    id: '900101',
    type: 'VIDEO',
    status: 'PUBLISHED',
    title: '暮光闪闪的魔法图书馆巡礼',
    summary: '4K 重制版动画短片，附双语字幕与分集花絮。',
    coverUrl: '/api/v1/media/8801/content',
    updatedAt: '2026-12-05T14:20:00Z',
    createdAt: '2026-12-01T10:00:00Z',
    views: 3280,
    likes: 412,
    comments: 56,
    favorites: 189,
    version: 2,
    revisionStatus: null
  },
  {
    id: '900102',
    type: 'GALLERY',
    status: 'IN_REVIEW',
    title: '坎特洛特星夜插画集（首图回退封面）',
    summary: '收录 8 张高精度场景设定原画。',
    coverUrl: '/api/v1/media/8802/content',
    updatedAt: '2026-12-06T09:15:00Z',
    createdAt: '2026-12-04T08:00:00Z',
    views: 0,
    likes: 0,
    comments: 0,
    favorites: 0,
    version: 1,
    revisionStatus: null
  },
  {
    id: '900103',
    type: 'MUSIC',
    status: 'ARCHIVED',
    title: '早期归档的交响试音集',
    summary: null,
    coverUrl: null,
    updatedAt: '2026-12-06T11:30:00Z',
    createdAt: '2026-12-06T11:00:00Z',
    views: 128,
    likes: 9,
    comments: 0,
    favorites: 2,
    version: 0,
    revisionStatus: null
  }
]

const dashboardFixture: CreatorDashboard = {
  statusCounts: { PUBLISHED: 1, IN_REVIEW: 1, DRAFT: 0, REJECTED: 0, ARCHIVED: 1 },
  publishedByType: { VIDEO: 1, MUSIC: 0, LITERATURE: 0, GALLERY: 0, GAME: 0 },
  totals: { totalViews: 3408, totalLikes: 421, totalComments: 56, totalFavorites: 191, totalWorks: 3 },
  pendingItems: [worksFixture[1]!],
  recentItems: worksFixture,
  topItems: [worksFixture[0]!],
  generatedAt: '2026-12-06T12:00:00Z'
}

test('creator center displays work cover thumbnails with category fallback across dashboard and works list', async ({ page, context, baseURL }, info) => {
  await mockAuthenticatedBackground(context)
  await context.addCookies([{ name: 'euframe_color_mode_v2', value: 'dark', url: baseURL! }])
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  if (!info.project.name.includes('mobile')) {
    await page.setViewportSize({ width: 1440, height: 920 })
  }

  const profile = { id: '42', username: 'creator-cover-author', nickname: '星夜创作者', role: 'USER', level: 3, experience: 360 }
  const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  let signedIn = false

  await context.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/me/profile', route => signedIn
    ? fulfill(route, profile)
    : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await page.route('**/api/v1/content/creator/dashboard', route => fulfill(route, dashboardFixture))
  await page.route('**/api/v1/content/creator/works?**', route => fulfill(route, {
    content: worksFixture,
    totalElements: worksFixture.length,
    totalPages: 1,
    size: 20,
    number: 0,
    first: true,
    last: true,
    empty: false
  }))
  await page.route('**/api/v1/media/8801/content', route => route.fulfill({ contentType: 'image/svg+xml', body: videoCoverSvg }))
  await page.route('**/api/v1/media/8802/content', route => route.fulfill({ contentType: 'image/svg+xml', body: galleryCoverSvg }))

  await gotoWithLoginDialog(page, '/creator/content')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('creator-cover-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  await expect(page.getByTestId('creator-works-list')).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })

  const videoCoverImg = page.getByTestId('creator-work-cover-900101-img')
  const galleryCoverImg = page.getByTestId('creator-work-cover-900102-img')
  await expect(videoCoverImg).toBeVisible()
  await expect(galleryCoverImg).toBeVisible()
  await expect.poll(() => videoCoverImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  await expect.poll(() => galleryCoverImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  await expect(page.getByTestId('creator-work-cover-900103-fallback')).toBeVisible()
  await expect(page.getByTestId('creator-work-view-900101')).toBeVisible()
  await expect(page.getByTestId('creator-work-view-disabled-900102')).toBeDisabled()
  await expect(page.getByTestId('creator-work-view-disabled-900103')).toBeDisabled()

  if (!info.project.name.includes('mobile')) {
    const editPublishedBox = await page.getByTestId('creator-work-edit-900101').boundingBox()
    const editReviewBox = await page.getByTestId('creator-work-edit-900102').boundingBox()
    const editArchivedBox = await page.getByTestId('creator-work-edit-900103').boundingBox()
    expect(Math.abs(editPublishedBox!.x - editReviewBox!.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(editPublishedBox!.x - editArchivedBox!.x)).toBeLessThanOrEqual(1)
  }

  await page.screenshot({ path: info.outputPath('creator-works-list-dark.png'), scale: 'css', animations: 'disabled' })

  if (info.project.name.includes('mobile')) {
    await page.getByTestId('creator-mobile-tabs').locator('a[href="/creator"]').click()
  } else {
    await page.getByTestId('desktop-sidebar-region').locator('a[href="/creator"]').click()
  }
  await expect(page.getByTestId('creator-recent-items')).toBeVisible()
  await expect.poll(() => page.getByTestId('creator-recent-cover-900101-img').evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  await expect.poll(() => page.getByTestId('creator-top-cover-900101-img').evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  await expect(page.getByTestId('creator-recent-cover-900103-fallback')).toBeVisible()

  await page.screenshot({ path: info.outputPath('creator-dashboard-dark.png'), scale: 'css', animations: 'disabled' })
})
