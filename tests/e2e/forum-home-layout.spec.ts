import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import type { ForumBoard, ForumTopicPage, ForumTopicSummary } from '../../app/features/forum/api/forum'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const unavailable = (route: Route) => route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', 'Unavailable') })
const boards: ForumBoard[] = [
  { id: '1', slug: 'water', name: '聊天灌水', description: '分享日常、创作与小马故事。', icon: 'i-lucide-messages-square', categorySlug: 'general', categoryName: '综合交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 12, replyCount: 206, followCount: 8, followed: false, lastActiveAt: null },
  { id: '2', slug: 'canon', name: '正剧交流', description: '一起聊聊喜欢的剧集。', icon: 'i-lucide-tv', categorySlug: 'pony', categoryName: '小马交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 8, replyCount: 20, followCount: 5, followed: false, lastActiveAt: null }
]
function topic(id: string, overrides: Partial<ForumTopicSummary> = {}): ForumTopicSummary {
  return {
    id, boardSlug: 'water', boardName: '聊天灌水', type: 'DISCUSSION', status: 'PUBLISHED', solved: false,
    title: '欢迎分享你最近的创作，与大家聊聊小马和生活中有趣的事情',
    excerpt: '从一个灵感开始，记录沿途的风景，也期待听到你的故事。',
    coverImage: '/forum-home-cover.svg', author: { id: '9', displayName: '云端旅行家', avatarUrl: '/forum-home-avatar.svg' },
    labels: [{ id: '1', kind: 'TOPIC', name: '创作交流' }, { id: '2', kind: 'TAG', name: '日常' }],
    pinnedScope: 'NONE', featured: false, locked: false, viewCount: 1024, replyCount: 206,
    favoriteCount: 5, scoreTotal: 0, createdAt: '2026-11-18T08:00:00Z', lastReplyAt: '2026-11-20T08:00:00Z',
    ...overrides
  }
}
const pins = ['社区使用指南', '分享创作时，请尊重作者与作品', '一起维护友好的讨论氛围', '网站更新公告'].map((title, index) => topic(String(index + 1), { title, pinnedScope: 'GLOBAL', coverImage: '' }))
const initial: ForumTopicPage = {
  pinned: pins,
  items: [topic('300', { featured: true }), topic('301', { title: '想找一款适合新手的小马游戏，有什么推荐？', type: 'QUESTION', solved: true, coverImage: '' }), topic('302', { replyCount: 0 }), topic('303')],
  hasMore: false, nextCursor: null
}

async function enterCommunity(page: Page) {
  await page.route('**/api/v1/forum/subjects**', route => fulfill(route, []))
  await page.route('**/api/v1/forum/highlights', route => fulfill(route, []))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/forum-home-*.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#a8c4d6"/><circle cx="300" cy="70" r="35" fill="#fff1cc"/><path d="M0 300L170 90L400 300" fill="#729d94"/></svg>'
  }))
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await expect(page.getByTestId('community-page')).toBeVisible()
}

test('illustrated discussions and a grouped board directory fit desktop and mobile in both themes', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, route => fulfill(route, initial))
  await enterCommunity(page)
  const forum = page.getByTestId('community-page')
  await expect(forum.getByTestId('forum-topic-list').getByTestId('forum-topic-item')).toHaveCount(4)
  await expect(forum.getByRole('heading', { level: 1 })).toHaveClass('sr-only')
  await expect(forum.getByTestId('forum-pinned').getByTestId('forum-topic-item')).toHaveCount(4)
  await expect(forum.getByTestId('forum-pinned').getByTestId('forum-topic-item').first()).not.toBeVisible()
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [2160, 1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      expect(await forum.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      const row = forum.getByTestId('forum-topic-list').getByTestId('forum-topic-item').first()
      const title = (await row.getByRole('heading').boundingBox())!
      const replies = row.getByTestId('topic-reply-bubble')
      await expect(replies).toBeVisible()
      const replyBounds = (await replies.boundingBox())!
      expect(replyBounds.y).toBeGreaterThanOrEqual(title.y + title.height)
      expect(await row.getByRole('heading').evaluate(element => element.clientHeight)).toBeLessThanOrEqual(48)
      await expect(row.getByTestId('forum-topic-excerpt')).toBeVisible()
      const preview = row.getByTestId('forum-topic-preview')
      await expect(preview).toBeVisible()
      await expect(preview).toHaveJSProperty('naturalWidth', 400)
      expect((await preview.boundingBox())!.width).toBeGreaterThanOrEqual(width < 640 ? 88 : 144)
      const compose = (await forum.getByTestId('forum-compose-button').boundingBox())!
      const toolbar = (await forum.getByTestId('forum-toolbar').boundingBox())!
      expect(compose.y + compose.height).toBeLessThanOrEqual(toolbar.y)
      if (width >= 1440) {
        const aside = (await forum.getByTestId('forum-home-sidebar').boundingBox())!
        const card = (await row.boundingBox())!
        expect(aside.x).toBeGreaterThanOrEqual(card.x + card.width)
      } else await expect(forum.getByTestId('forum-home-sidebar')).not.toBeVisible()
      expect((await row.boundingBox())!.x).toBeCloseTo((await forum.boundingBox())!.x, 0)
      expect((await forum.getByTestId('forum-pinned').boundingBox())!.height).toBeLessThanOrEqual(50)
      await page.screenshot({ path: info.outputPath(`forum-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
  }
  await page.getByTestId('forum-toggle-pins').focus()
  await page.keyboard.press('Enter')
  await expect(forum.getByTestId('forum-pinned')).toHaveAttribute('open', '')
  await expect(forum.getByTestId('forum-pinned').getByTestId('forum-topic-item')).toHaveCount(4)
  await expect(forum.getByTestId('forum-pinned').getByTestId('forum-topic-item').last()).toBeVisible()
  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(errors).toEqual([])
})

test('board, sort and question filters survive history navigation and menus support the keyboard', async ({ page }) => {
  const requests: URLSearchParams[] = []
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams
    requests.push(query)
    return fulfill(route, { ...initial, pinned: [], items: [topic('300', { title: query.get('board') === 'canon' ? '正剧版块的帖子' : '所有版块的帖子' })] })
  })
  await enterCommunity(page)
  await page.getByTestId('forum-board-menu').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('forum-board-menu')).toBeFocused()
  await page.getByTestId('forum-board-menu').click()
  await page.getByTestId('forum-board-menu-item-canon').click()
  await expect(page).toHaveURL(/board=canon/)
  await expect(page.getByTestId('forum-topic-list')).toContainText('正剧版块的帖子')
  await expect(page.getByTestId('forum-board-context')).toContainText('一起聊聊喜欢的剧集')
  await expect(page.getByTestId('forum-topic-list').getByTestId('forum-topic-board')).toHaveCount(0)
  await page.getByTestId('forum-sort-menu').click()
  await page.getByTestId('forum-sort-menu-item-hot').click()
  await expect(page).toHaveURL(/sort=hot/)
  await page.locator('[data-filter-key="question"]').click()
  await page.getByRole('button', { name: '已解决', exact: true }).click()
  await expect(page).toHaveURL(/filter=solved/)
  await expect.poll(() => requests.at(-1)?.get('filter')).toBe('solved')
  expect(requests.at(-1)?.get('board')).toBe('canon')
  expect(requests.at(-1)?.get('sort')).toBe('hot')
  await page.goBack()
  await expect(page).toHaveURL(/filter=question/)
  await expect(page.locator('[data-filter-key="question"]')).toHaveAttribute('aria-pressed', 'true')
  const filterIndicatorAligned = await page.evaluate(() => {
    const active = document.querySelector('[data-filter-key="question"]')!.getBoundingClientRect()
    const indicator = document.querySelector('[data-testid="forum-filter-indicator"]')!.getBoundingClientRect()
    return Math.abs(active.left - indicator.left) <= 1 && Math.abs(active.width - indicator.width) <= 1
  })
  expect(filterIndicatorAligned).toBe(true)
  await page.getByTestId('forum-sort-menu').click()
  await expect(page.getByRole('menu')).toBeVisible()
  const menu = (await page.getByRole('menu').boundingBox())!
  expect(menu.x).toBeGreaterThanOrEqual(0)
  expect(menu.x + menu.width).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('unavailable preview images leave usable text cards without empty image frames', async ({ page }) => {
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, route => fulfill(route, {
    ...initial, pinned: [], items: [topic('300', { coverImage: '/forum-missing-preview.jpg' })]
  }))
  await page.route('**/forum-missing-preview.jpg', route => route.fulfill({ status: 404, body: '' }))
  await enterCommunity(page)
  const card = page.getByTestId('forum-topic-list').getByTestId('forum-topic-item')
  await expect(card.getByTestId('forum-topic-preview')).toHaveCount(0)
  await expect(card.getByTestId('forum-topic-excerpt')).toHaveText(topic('300').excerpt)
  await expect(card.getByRole('heading')).toHaveText(topic('300').title)
  await expect(card.getByTestId('topic-reply-bubble')).toBeVisible()
  expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
})

test('one initial failure state retries all regions and preserves topics on a later page failure', async ({ page }) => {
  let recovering = false
  let nextReady = false
  let boardCalls = 0
  const queries: Array<string | null> = []
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/v1/forum/boards', async (route) => {
    boardCalls++
    if (!recovering) return unavailable(route)
    await gate
    return fulfill(route, boards)
  })
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor')
    queries.push(cursor)
    if (!recovering) return unavailable(route)
    await gate
    if (cursor && !nextReady) return unavailable(route)
    return fulfill(route, cursor
      ? { pinned: [], items: [topic('302')], hasMore: false, nextCursor: null }
      : { pinned: [], items: [topic('300')], hasMore: true, nextCursor: 'next' })
  })
  await enterCommunity(page)
  const forum = page.getByTestId('community-page')
  await expect(forum.getByTestId('forum-page-error')).toBeVisible()
  await expect(forum.getByRole('alert')).toHaveCount(1)
  await expect(forum.getByTestId('forum-skeleton')).toHaveCount(0)
  const initialBoardCalls = boardCalls
  recovering = true
  await page.getByTestId('forum-retry').click()
  await expect(page.getByTestId('forum-page-error').getByRole('button', { name: '重试', exact: true })).toBeDisabled()
  await expect.poll(() => queries).toEqual([null, null])
  await expect.poll(() => boardCalls).toBe(initialBoardCalls + 1)
  await page.getByTestId('forum-retry').evaluate(element => (element as HTMLElement).click())
  expect(queries).toEqual([null, null])
  release()
  await expect(forum.getByTestId('forum-topic-item')).toHaveCount(1)
  await expect(page.getByTestId('forum-load-more-error')).toBeVisible()
  await expect(forum.getByTestId('forum-topic-item')).toHaveCount(1)
  await expect(forum.getByTestId('forum-skeleton')).toHaveCount(0)
  nextReady = true
  await page.getByTestId('forum-load-more-retry').click()
  await expect(forum.getByTestId('forum-topic-item')).toHaveCount(2)
  await expect(forum.getByRole('alert')).toHaveCount(0)
  expect(queries).toEqual([null, null, 'next', 'next'])
})

test('global navigation has one community entry and local board navigation shares the directory', async ({ page }, info) => {
  let boardCalls = 0
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  await page.route('**/api/v1/forum/boards', (route) => {
    boardCalls++
    return fulfill(route, boards)
  })
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, route => fulfill(route, initial))
  await enterCommunity(page)
  const forum = page.getByTestId('community-page')
  const mobile = info.project.name.includes('mobile')
  if (mobile) await page.getByTestId('topbar-mobile-menu').click()
  const sidebar = page.getByTestId(mobile ? 'mobile-sidebar-drawer' : 'desktop-sidebar-region')
  await expect(sidebar.locator('[data-nav-toggle="discussions"]')).toHaveCount(0)
  await expect(sidebar.locator('a[href*="/community"]')).toHaveCount(1)
  if (mobile) {
    await sidebar.locator('[data-nav-key="discussions"]').click()
    await expect(sidebar).toHaveAttribute('data-open', 'false')
    await expect(sidebar).not.toBeInViewport()
    await forum.getByTestId('forum-board-menu').click()
    await page.getByTestId('forum-board-menu-item-canon').click()
  } else {
    await forum.getByTestId('forum-board-link-canon').click()
    await expect(forum.getByTestId('forum-board-link-canon')).toHaveAttribute('aria-current', 'page')
    const previousWidth = (await forum.boundingBox())!.width
    await sidebar.getByTestId('sidebar-toggle').click()
    await expect(page.getByTestId('app-shell')).toHaveAttribute('data-sidebar-collapsed', 'true')
    await expect.poll(async () => (await forum.boundingBox())!.width).toBeGreaterThan(previousWidth)
  }
  await expect(page).toHaveURL(/board=canon/)
  await expect(forum.getByTestId('forum-board-menu')).toContainText('正剧交流')
  await forum.getByTestId('forum-board-menu').click()
  await expect(page.getByRole('menuitem')).toHaveText(['全部版块', '聊天灌水', '正剧交流'])
  await page.getByTestId('forum-board-menu-item-water').click()
  await expect(page).toHaveURL(/board=water/)
  await expect(forum.getByTestId('forum-board-menu')).toContainText('聊天灌水')
  if (!mobile) await expect(page.getByTestId('app-shell')).toHaveAttribute('data-sidebar-collapsed', 'true')
  await forum.getByTestId('forum-tools-menu').click()
  await page.getByTestId('forum-tools-menu-item-directory').click()
  await expect(page.getByTestId('forum-directory-board')).toHaveCount(2)
  await page.goBack()
  await expect(forum.getByTestId('forum-board-menu')).toContainText('聊天灌水')
  expect(boardCalls).toBe(1)
  await page.screenshot({ path: info.outputPath('shared-board-navigation.png'), animations: 'disabled', scale: 'css' })
})

test('signed-in forum controls remain usable with a long board name on narrow screens', async ({ page, context }, info) => {
  let signedIn = false
  const user = { id: '42', username: 'forum-tools', nickname: '版主测试', role: 'USER', level: 2, experience: 100 }
  const longBoard = { ...boards[0]!, name: '一起讨论小马的创作、游戏与日常生活' }
  await mockAuthenticatedBackground(context)
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, user) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, user)
  })
  await page.route('**/api/v1/messages/**', route => fulfill(route, { total: 0, content: [] }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, [longBoard]))
  await page.route('**/api/v1/forum/moderation/scope', route => fulfill(route, { siteWide: false, boardSlugs: ['water'] }))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, route => fulfill(route, initial))
  await gotoWithLoginDialog(page, '/community?board=water')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(user.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  const forum = page.getByTestId('community-page')
  await expect(forum.getByTestId('forum-tools-menu')).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    const toolbar = forum.getByTestId('forum-toolbar')
    expect(await toolbar.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    const board = (await forum.getByTestId('forum-board-menu').boundingBox())!
    const actions = (await forum.getByTestId('forum-tools-menu').boundingBox())!
    expect(board.x + board.width).toBeLessThanOrEqual(actions.x)
    await expect(forum.locator('[data-filter-key="following"]')).toBeVisible()
    await forum.getByTestId('forum-board-menu').click()
    const menu = (await page.getByRole('menu').boundingBox())!
    expect(menu.x).toBeGreaterThanOrEqual(0)
    expect(menu.x + menu.width).toBeLessThanOrEqual(width)
    await page.keyboard.press('Escape')
    await forum.getByTestId('forum-tools-menu').click()
    await expect(page.getByRole('menuitem')).toHaveText(['完整编辑器', '版块目录', '待审队列'])
    await page.keyboard.press('Escape')
    await page.screenshot({ path: info.outputPath(`moderator-toolbar-${width}.png`), animations: 'disabled', scale: 'css' })
  }
})

test('the shared discussion row fits profile posts, saved topics and the moderator queue', async ({ page, context }, info) => {
  const profile = { id: '42', username: 'forum-review', nickname: '论坛排版测试', role: 'USER', level: 2, experience: 100,
    followerCount: 8, followingCount: 12, contentCount: 0, topicCount: 1, favoriteTopicCount: 1, favoriteProductCount: 0 }
  let signedIn = false
  await mockAuthenticatedBackground(context)
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, profile)
  })
  await page.route('**/api/v1/users/42', route => fulfill(route, profile))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/commerce/cart', route => fulfill(route, { items: [] }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route('**/api/v1/forum/moderation/scope', route => fulfill(route, { siteWide: false, boardSlugs: ['water'] }))
  await page.route('**/api/v1/forum/moderation/queue**', route => fulfill(route, { ...initial, pinned: [], items: [topic('302', { title: '待审核的讨论', status: 'PENDING', coverImage: '', author: { id: '42', displayName: profile.nickname, avatarUrl: '' } })] }))
  await page.route('**/api/v1/forum/users/42/topics**', route => fulfill(route, { ...initial, pinned: [], items: [topic('300', { title: '发布的讨论', coverImage: '', author: { id: '42', displayName: profile.nickname, avatarUrl: '' } })] }))
  await page.route('**/api/v1/forum/topics/favorites**', route => fulfill(route, { ...initial, pinned: [], items: [topic('301', { title: '收藏的讨论', coverImage: '', author: { id: '42', displayName: profile.nickname, avatarUrl: '' } })] }))
  await gotoWithLoginDialog(page, '/user/42?tab=posts')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('forum-review')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/user\/42\?tab=posts$/)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [destination, title] of [['/user/42?tab=posts', '发布的讨论'], ['/user/42?tab=favorites&kind=topics', '收藏的讨论'], ['/community/moderation', '待审核的讨论']] as const) {
    if (!page.url().endsWith(destination)) {
      await page.evaluate((path) => {
        history.pushState({}, '', path)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }, destination)
    }
    const isModeration = destination.includes('moderation')
    const row = page.getByTestId(isModeration ? 'forum-topic-item' : 'user-topic-card').filter({ hasText: title })
    await expect(row).toBeVisible()
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await row.scrollIntoViewIfNeeded()
      expect(await row.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      if (isModeration) {
        await expect(row.getByTestId('topic-reply-bubble')).toBeVisible()
      } else {
        await expect(row.locator('[aria-label*="回复"]')).toBeVisible()
      }
      await row.screenshot({ path: info.outputPath(`shared-${destination.includes('favorites') ? 'saved' : isModeration ? 'queue' : 'profile'}-${width}.png`), scale: 'css' })
    }
  }
})
