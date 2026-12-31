import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import { swipeCarousel } from '../fixtures/carousel-controls'
import type { ForumHighlightSlot, ForumHighlightWrite } from '../../app/features/forum/model/highlight'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const highlights = [
  { topicId: '995801', title: '把这个冬天的灵感，画成一场小马的冒险', recommendation: '分享创作中的片段，与大家一起交流新的故事。', boardName: '创作交流', coverImage: '/forum-highlight-landscape.svg' },
  { topicId: '995802', title: '一起聊聊你最喜欢的剧集', recommendation: '从经典片段聊起，分享你的观察与感受。', boardName: '正剧交流', coverImage: '/forum-highlight-missing.png' },
  { topicId: '995803', title: '你的第一份同人创作，从哪里开始？', recommendation: '欢迎分享经验，也欢迎带着问题来。', boardName: '经验分享', coverImage: '' }
]
async function enter(page: Page, data = highlights) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/forum/highlights', route => fulfill(route, data))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, []))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, route => fulfill(route, { pinned: [], items: [], hasMore: false, nextCursor: null }))
  await page.route('**/forum-highlight-missing.png', route => route.fulfill({ status: 404, body: '' }))
  await page.route('**/forum-highlight-landscape.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" fill="#6979ac"/><circle cx="900" cy="100" r="60" fill="#eecb99"/><path d="M0 400L400 60L700 400Z" fill="#3c4e7a"/><path d="M400 400L950 130L1200 400Z" fill="#53698a"/></svg>' }))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true', { timeout: 15_000 })
  if (await page.getByTestId('desktop-sidebar-region').isVisible()) await page.getByTestId('desktop-sidebar-region').locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await expect(page.getByTestId('community-page')).toBeVisible()
}

test('highlights support keyboard, swipe and fallback images without moving the composer', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await enter(page)
  const carousel = page.getByTestId('forum-highlights')
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995801')
  const composerTop = (await page.getByTestId('forum-quick-post').boundingBox())!.y
  await page.getByTestId('forum-highlight-next').click()
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995802')
  await expect(carousel.locator('[data-position="active"] img')).toHaveCount(0)
  expect((await page.getByTestId('forum-quick-post').boundingBox())!.y).toBeCloseTo(composerTop, 0)
  await page.getByTestId('forum-highlight-link').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995803')
  await expect(page.getByTestId('forum-highlight-link')).toBeFocused()
  await swipeCarousel(page, carousel, 1, carousel.locator('.forum-highlights__stage'))
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995801')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      expect(await carousel.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`forum-highlights-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
  }
  expect(errors).toEqual([])
})

test('one highlight is static and an empty selection leaves no reserved area', async ({ page }) => {
  await enter(page, highlights.slice(0, 1))
  await expect(page.getByTestId('forum-highlight-link')).toBeVisible()
  await expect(page.getByTestId('forum-highlight-next')).toHaveCount(0)
  await page.route('**/api/v1/forum/highlights', route => fulfill(route, []))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true', { timeout: 15_000 })
  if (await page.getByTestId('desktop-sidebar-region').isVisible()) await page.getByTestId('desktop-sidebar-region').locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await expect(page.getByTestId('forum-quick-post')).toBeVisible()
  await expect(page.getByTestId('forum-highlights-section')).toHaveCount(0)
})

test('highlights auto-rotate with live progress when motion is enabled and pause on hover', async ({ page }, info) => {
  await enter(page)
  await page.route('**/api/v1/forum/subjects**', route => fulfill(route, [
    { id: '1', name: '冬日绘画接力', postCount: 42 },
    { id: '2', name: '小马剧集二刷', postCount: 28 },
    { id: '3', name: '同人音乐制作', postCount: 19 },
    { id: '4', name: '马聚见闻录', postCount: 11 }
  ]))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, [
    { id: '1', slug: 'water', name: '聊天灌水', description: '分享日常、创作与小马故事。', icon: 'i-lucide-messages-square', categorySlug: 'general', categoryName: '综合交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 128, replyCount: 1024, followCount: 36, followed: false, lastActiveAt: null },
    { id: '2', slug: 'canon', name: '正剧交流', description: '一起聊聊喜欢的剧集与角色。', icon: 'i-lucide-tv', categorySlug: 'pony', categoryName: '小马交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 64, replyCount: 512, followCount: 24, followed: false, lastActiveAt: null }
  ]))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, route => fulfill(route, {
    pinned: [{ id: '1', boardSlug: 'water', boardName: '聊天灌水', type: 'DISCUSSION', status: 'PUBLISHED', solved: false, title: '社区友善交流指南与冬季征集活动说明', excerpt: '', coverImage: '', author: { id: '1', displayName: '站务娘', avatarUrl: '' }, labels: [], pinnedScope: 'GLOBAL', featured: false, locked: false, viewCount: 2400, replyCount: 32, favoriteCount: 12, scoreTotal: 0, createdAt: '2026-11-18T08:00:00Z', lastReplyAt: '2026-11-20T08:00:00Z' }],
    items: [
      { id: '300', boardSlug: 'water', boardName: '聊天灌水', type: 'DISCUSSION', status: 'PUBLISHED', solved: false, title: '把这个冬天的灵感，画成一场小马的雪夜冒险', excerpt: '整理了最近两周的草稿与配色笔记，欢迎大家一起交流光影画法！', coverImage: '/forum-highlight-landscape.svg', author: { id: '9', displayName: '云端旅行家', avatarUrl: '' }, labels: [{ id: '1', kind: 'TOPIC', name: '冬日绘画接力' }, { id: '2', kind: 'TAG', name: '插画' }], pinnedScope: 'NONE', featured: true, locked: false, viewCount: 1280, replyCount: 46, favoriteCount: 18, scoreTotal: 12, createdAt: '2026-11-18T08:00:00Z', lastReplyAt: '2026-11-20T08:00:00Z' },
      { id: '301', boardSlug: 'canon', boardName: '正剧交流', type: 'QUESTION', status: 'PUBLISHED', solved: true, title: '想找几集适合安利新朋友入坑的剧集，大家有什么首推？', excerpt: '最好是节奏轻松、角色魅力突出又不太依赖长主线背景的单集。', coverImage: '', author: { id: '10', displayName: '星光读者', avatarUrl: '' }, labels: [{ id: '2', kind: 'TOPIC', name: '小马剧集二刷' }], pinnedScope: 'NONE', featured: false, locked: false, viewCount: 640, replyCount: 19, favoriteCount: 6, scoreTotal: 0, createdAt: '2026-11-19T08:00:00Z', lastReplyAt: '2026-11-20T09:00:00Z' }
    ],
    hasMore: false,
    nextCursor: null
  }))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true', { timeout: 15_000 })
  if (await page.getByTestId('desktop-sidebar-region').isVisible()) await page.getByTestId('desktop-sidebar-region').locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await expect(page.getByTestId('community-page')).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const carousel = page.getByTestId('forum-highlights')
  await expect(carousel.locator('.carousel-progress[data-running="true"]')).toBeVisible()
  if (!info.project.name.includes('mobile')) {
    await page.setViewportSize({ width: 1440, height: 1080 })
    await page.screenshot({ path: info.outputPath('forum-community-showcase-light.png'), scale: 'css' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.screenshot({ path: info.outputPath('forum-community-showcase-dark.png'), animations: 'disabled', scale: 'css' })
    await page.emulateMedia({ colorScheme: 'light' })
    await carousel.hover()
    await expect(carousel.locator('.carousel-progress[data-running="false"]')).toBeVisible()
  }
})

test('editors curate, reorder and schedule community highlights in the unified curation list while conflicts preserve unsaved edits', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 390 : 1440, height: 1000 })
  const consoleIssues: string[] = []
  page.on('pageerror', error => consoleIssues.push(`pageerror: ${error.message}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' || msg.type() === 'warning') {
      if (
        text.includes('Lit is in dev mode')
        || text.includes('<Suspense> is an experimental feature')
        || text.includes('Images loaded lazily')
        || text.includes('GL Driver Message')
        || /^Failed to load resource: the server responded with a status of (?:401|403|404|409|503)\b/.test(text)
      ) {
        return
      }
      consoleIssues.push(`${msg.type()}: ${text}`)
    }
  })

  let signedIn = false
  const user = { id: '42', username: 'editor', nickname: '内容编辑', role: 'EDITOR', level: 1, experience: 0 }
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, user) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, user)
  })
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/forum-highlight-missing.png', route => route.fulfill({ status: 404, body: '' }))
  await page.route('**/forum-highlight-landscape.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" fill="#6979ac"/><circle cx="900" cy="100" r="60" fill="#eecb99"/></svg>' }))
  const topics = highlights.map(item => ({ ...item, id: item.topicId, authorId: '42', authorName: '编辑', type: 'DISCUSSION', status: 'PUBLISHED', pinnedScope: 'NONE', featured: false, locked: false, viewCount: 0, replyCount: 0, createdAt: '2026-11-20T00:00:00Z' }))
  await page.route('**/api/v1/admin/forum/topics**', route => fulfill(route, { content: topics, totalElements: 3, totalPages: 1, number: 0, size: 20 }))
  await page.route('**/api/v1/admin/content/highlights**', route => fulfill(route, { type: 'VIDEO', heroSlotCount: 5, version: 1, items: [] }))
  let slots: ForumHighlightSlot[] = Array.from({ length: 5 }, (_, i) => ({ position: i + 1, topicId: null, title: null, coverImage: '', available: false, recommendation: '', enabled: false, startsAt: null, endsAt: null, version: 0 }))
  const writes: ForumHighlightWrite[][] = []
  let conflict = false
  await page.route('**/api/v1/admin/forum/highlights', async (route) => {
    if (route.request().method() === 'PUT') {
      const next = route.request().postDataJSON().slots as ForumHighlightWrite[]
      writes.push(next)
      if (conflict) return route.fulfill({ status: 409, contentType: 'application/problem+json', json: apiProblem(409, 'api.conflict', '首页精选已被更新，请重新加载后编辑') })
      slots = next.map(slot => ({ ...slot, version: slot.version + 1, title: topics.find(topic => topic.id === slot.topicId)?.title ?? null, coverImage: '', available: Boolean(slot.topicId) }))
    }
    return fulfill(route, slots)
  })

  await gotoWithLoginDialog(page, '/admin/operations/curation?scope=community')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('editor')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/admin\/operations\/curation\?(?:scope=community|type=community)/)
  await expect(page.getByTestId('admin-hero-picks-page')).toBeVisible()
  await expect(page.getByTestId('hero-picks-empty')).toBeVisible()

  await page.getByTestId('hero-picks-open-picker').click()
  const dialog = page.getByTestId('hero-picks-candidate-dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByTestId('hero-picks-select-995801').click()
  await dialog.getByTestId('hero-picks-select-995802').click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  const firstRec = page.getByTestId('hero-pick-recommendation-995801').locator('textarea')
  await firstRec.fill('本周精选创作')
  await page.getByTestId('hero-pick-schedule-toggle-995801').click()
  await page.getByTestId('hero-pick-starts-995801').locator('input').fill('2026-12-01T12:00')
  await page.getByTestId('hero-pick-down-995801').click()

  await page.getByTestId('hero-picks-save').click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]![0]).toMatchObject({ topicId: '995802', position: 1, version: 0, enabled: true })
  expect(writes[0]![1]).toMatchObject({ topicId: '995801', position: 2, version: 0, enabled: true, recommendation: '本周精选创作' })
  expect(writes[0]![1]!.startsAt).toBeTruthy()

  await firstRec.fill('未保存的新文案')
  conflict = true
  await page.getByTestId('hero-picks-save').click()
  await expect(page.getByTestId('hero-picks-conflict-banner')).toContainText('已被更新')
  await expect(firstRec).toHaveValue('未保存的新文案')
  await expect(page.getByTestId('hero-picks-save')).toHaveAttribute('disabled', '')
  await page.screenshot({ path: info.outputPath('forum-highlights-admin.png'), animations: 'disabled', scale: 'css' })
  expect(consoleIssues).toEqual([])
})
