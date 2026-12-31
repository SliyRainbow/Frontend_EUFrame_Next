import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import type { CreateForumTopicPayload, ForumTopicDetail, ForumTopicSummary } from '../../app/features/forum/api/forum'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const subjects = [{ id: '11', name: '月下闲话', postCount: 3 }, { id: '12', name: '山谷绘画', postCount: 1 }]
const boards = [{ id: '1', slug: 'water', name: '聊天灌水', description: '分享创作与日常', icon: '', categorySlug: 'general', categoryName: '综合交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 4, replyCount: 0, followCount: 0, followed: false, lastActiveAt: null }]
function post(id: string, subjectId: string): ForumTopicSummary {
  return { id, boardSlug: 'water', boardName: '聊天灌水', title: `话题里的创作记录 ${id}`, excerpt: '分享故事和创作过程', coverImage: '', type: 'DISCUSSION', status: 'PUBLISHED', solved: false,
    author: { id: '42', displayName: '话题作者', avatarUrl: '' }, labels: [{ id: subjectId, kind: 'TOPIC', name: subjects.find(item => item.id === subjectId)!.name }],
    pinnedScope: 'NONE', featured: false, locked: false, viewCount: 10, replyCount: 0, favoriteCount: 0, scoreTotal: 0, createdAt: '2026-11-20T10:00:00Z', lastReplyAt: '2026-11-20T10:00:00Z' }
}
async function openForum(page: Page, redirect = '/community') {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let signedIn = false
  const user = { id: '42', username: 'subject-author', nickname: '话题作者', role: 'USER', level: 1, experience: 0 }
  const state = { failPage: false, pending: false }
  const writes: CreateForumTopicPayload[] = []
  const queries: string[] = []
  const rows = [post('995901', '11'), post('995902', '11'), post('995903', '11'), post('995904', '12')]
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', (message) => { if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text()) })
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, user) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, user)
  })
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route('**/api/v1/forum/highlights', route => fulfill(route, []))
  await page.route('**/api/v1/forum/moderation/scope', route => fulfill(route, { siteWide: false, boardSlugs: [] }))
  await page.route(/\/api\/v1\/forum\/subjects(?:\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams.get('query') ?? ''
    return fulfill(route, subjects.filter(item => item.name.includes(query)))
  })
  await page.route(/\/api\/v1\/forum\/subjects\/\d+$/, (route) => {
    const item = subjects.find(subject => route.request().url().endsWith('/' + subject.id))
    return item ? fulfill(route, item) : route.fulfill({ status: 404, contentType: 'application/problem+json', json: apiProblem(404, 'forum.subject.not_found') })
  })
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, (route) => {
    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON() as CreateForumTopicPayload
      writes.push(payload)
      const result: ForumTopicDetail = { ...post('995905', '11'), title: payload.title, status: payload.draft ? 'DRAFT' : state.pending ? 'PENDING' : 'PUBLISHED',
        contentHtml: payload.content, acceptedReplyId: null, viewAccess: 'PUBLIC', accessible: true, poll: null, myScore: 0, favorited: false, authorBanned: false, contentMasked: false }
      return fulfill(route, result)
    }
    const url = new URL(route.request().url())
    queries.push(url.search)
    if (url.searchParams.has('cursor') && state.failPage) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable') })
    const subject = url.searchParams.get('subject')
    const matches = subject ? rows.filter(row => row.labels.some(label => label.id === subject)) : rows
    const offset = url.searchParams.has('cursor') ? 2 : 0
    return fulfill(route, { pinned: [], items: matches.slice(offset, offset + 2), nextCursor: offset + 2 < matches.length ? '2_995902' : null, hasMore: offset + 2 < matches.length })
  })
  await gotoWithLoginDialog(page, redirect)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('subject-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('community-page').or(page.getByTestId('creator-forum-step'))).toBeVisible()
  return { state, writes, queries, errors }
}

test('subjects link to a filtered feed and keep sorting, pagination and quick publishing in scope', async ({ page }, info) => {
  const { state, writes, queries, errors } = await openForum(page)
  const feed = page.getByTestId('forum-topic-list')
  await feed.getByTestId('forum-subject-link').first().click()
  await expect(page).toHaveURL(/\/community\?subject=11$/)
  await expect(page.getByTestId('forum-subject-context')).toContainText('月下闲话')
  await expect(page.getByTestId('forum-subject-context')).toContainText('3 篇')
  await expect(page.getByTestId('forum-subject-picker')).toHaveText('月下闲话')
  await expect(feed.getByTestId('forum-topic-item')).toHaveCount(2)
  state.failPage = true
  const requestsBeforeSort = queries.length
  await page.getByTestId('forum-sort-menu').click()
  await page.getByTestId('forum-sort-menu-item-newest').click()
  await expect(page).toHaveURL(/subject=11.*sort=newest/)
  await page.getByTestId('forum-feed-sentinel').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('forum-load-more-error')).toBeVisible()
  await expect(feed.getByTestId('forum-topic-item')).toHaveCount(2)
  state.failPage = false
  await page.getByTestId('forum-load-more-retry').click()
  await expect(feed.getByTestId('forum-topic-item')).toHaveCount(3)
  const pagedRequests = queries.slice(requestsBeforeSort).map(query => new URLSearchParams(query)).filter(query => query.has('cursor'))
  expect(pagedRequests.length).toBeGreaterThanOrEqual(2)
  for (const request of pagedRequests) {
    expect(request.get('subject')).toBe('11')
    expect(request.get('sort')).toBe('newest')
  }

  await page.getByTestId('quick-post-board').click()
  await page.getByTestId('quick-post-board-item-water').click()
  await page.getByTestId('quick-post-title').fill('我的月下创作记录')
  await page.getByTestId('quick-post-body').fill('今晚想分享一个新的故事。')
  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-result')).toContainText('发布成功')
  expect(writes[0]).toMatchObject({ topic: '月下闲话', board: 'water', draft: false })
  await expect(page.getByTestId('forum-subject-picker')).toHaveText('月下闲话')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate((el) => { el.scrollTop = 0 })
      expect(await page.getByTestId('community-page').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`forum-subject-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
  }
  await page.getByTestId('forum-subject-reset').click()
  await expect(page).toHaveURL(/\/community\?sort=newest$/)
  await expect(page.getByTestId('forum-subject-context')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('subject discovery works on desktop and mobile and preserves the selected scope in browser history', async ({ page }, info) => {
  const { errors } = await openForum(page)
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 390 : 1440, height: 1000 })
  if (info.project.name.includes('mobile')) await page.locator('.forum-subjects-mobile > summary').click()
  const discovery = page.locator('[data-testid="forum-subject-discovery"]:visible')
  await discovery.getByTestId('forum-subject-discovery-search').fill('山谷')
  await expect(discovery.getByTestId('forum-subject-discovery-11')).toHaveCount(0)
  await discovery.getByTestId('forum-subject-discovery-12').click()
  await expect(page).toHaveURL(/subject=12/)
  await expect(page.getByTestId('forum-subject-context')).toContainText('山谷绘画')
  await expect(page.getByTestId('forum-topic-list').getByTestId('forum-topic-item')).toHaveCount(1)
  await page.getByTestId('forum-subject-reset').click()
  await expect(page).toHaveURL(url => url.pathname === '/community' && !url.searchParams.has('subject'))
  await page.goBack()
  await expect(page).toHaveURL(/subject=12/)
  await expect(page.getByTestId('forum-subject-context')).toContainText('山谷绘画')
  expect(errors).toEqual([])
})

test('the shared picker searches, changes and clears subjects in quick posts and the full editor', async ({ page }, info) => {
  const { writes } = await openForum(page)
  await page.getByTestId('forum-subject-picker').click()
  await expect(page.getByTestId('forum-subject-option-11')).toBeVisible()
  if (!info.project.name.includes('mobile')) {
    await page.getByTestId('forum-subject-dialog').screenshot({ path: info.outputPath('forum-subject-dialog-light.png'), animations: 'disabled', scale: 'css' })
  }
  await page.getByTestId('forum-subject-query').fill('山谷绘画')
  await expect(page.getByTestId('forum-subject-option-12')).toBeVisible()
  if (!info.project.name.includes('mobile')) {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.getByTestId('forum-subject-dialog').screenshot({ path: info.outputPath('forum-subject-dialog-selected-dark.png'), animations: 'disabled', scale: 'css' })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.getByTestId('forum-subject-dialog').screenshot({ path: info.outputPath('forum-subject-dialog-selected-light.png'), animations: 'disabled', scale: 'css' })
  }
  await page.getByTestId('forum-subject-option-12').click()
  await expect(page.getByTestId('forum-subject-picker')).toHaveText('山谷绘画')
  await page.getByTestId('forum-subject-picker').click()
  await page.getByTestId('forum-subject-clear').click()
  await page.getByTestId('forum-subject-picker').click()
  await page.getByTestId('forum-subject-query').fill('本周的新灵感')
  await page.getByTestId('forum-subject-confirm').click()
  await page.getByTestId('quick-post-board').click()
  await page.getByTestId('quick-post-board-item-water').click()
  await page.getByTestId('quick-post-title').fill('新的创作话题')
  await page.getByTestId('quick-post-body').fill('和大家分享新想法')
  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-result')).toBeVisible()
  expect(writes[0]!.topic).toBe('本周的新灵感')
  await page.goto('/creator/new?type=FORUM')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('forum-subject-picker').click()
  await page.getByTestId('forum-subject-query').fill('月下')
  await page.getByTestId('forum-subject-option-11').click()
  await expect(page.getByTestId('forum-subject-picker')).toHaveText('月下闲话')
  await page.getByTestId('editor-title').fill('完整编辑器的话题草稿')
  await page.getByTestId('editor-content').locator('.tiptap').fill('保存时应保留所选话题')
  await page.getByTestId('editor-save-draft').click()
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[1]).toMatchObject({ topic: '月下闲话', draft: true })
  await page.screenshot({ path: info.outputPath('forum-subject-editor.png'), animations: 'disabled', scale: 'css' })
})

test('backoffice subjects & tags governance drives cold-start pinned official subjects into community discovery with zero console warnings', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 390 : 1440, height: 1000 })

  let signedIn = false
  const editor = { id: '42', username: 'forum-editor', nickname: '社区编辑', role: 'EDITOR', level: 5, experience: 500 }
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

  type TagRow = {
    id: string
    kind: 'TOPIC' | 'TAG'
    name: string
    pinned: boolean
    usageCount: number
    publishedCount: number
    createdAt: string
  }

  let catalog: TagRow[] = [
    { id: '11', kind: 'TOPIC', name: '月下闲话', pinned: false, usageCount: 3, publishedCount: 3, createdAt: '2026-11-20T10:00:00Z' },
    { id: '12', kind: 'TOPIC', name: '新人报到', pinned: false, usageCount: 12, publishedCount: 11, createdAt: '2026-11-18T10:00:00Z' },
    { id: '13', kind: 'TOPIC', name: '新人报道', pinned: false, usageCount: 2, publishedCount: 2, createdAt: '2026-11-19T10:00:00Z' },
    { id: '21', kind: 'TAG', name: '创作心得', pinned: false, usageCount: 5, publishedCount: 5, createdAt: '2026-11-21T10:00:00Z' },
    { id: '31', kind: 'TAG', name: '废弃旧标签', pinned: false, usageCount: 0, publishedCount: 0, createdAt: '2026-11-10T10:00:00Z' }
  ]

  await page.route('**/api/v1/me/profile', route =>
    signedIn
      ? fulfill(route, editor)
      : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  )
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, editor)
  })
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route('**/api/v1/forum/highlights', route => fulfill(route, []))
  await page.route('**/api/v1/forum/moderation/scope', route => fulfill(route, { siteWide: true, boardSlugs: ['water'] }))

  await page.route(/\/api\/v1\/admin\/forum\/tags(?:\/[^?]*)?(?:\?.*)?$/, async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    const path = url.pathname

    if (method === 'GET' && path === '/api/v1/admin/forum/tags') {
      const filter = (url.searchParams.get('filter') ?? 'TOPIC').toUpperCase()
      const kw = (url.searchParams.get('keyword') ?? '').trim().replace(/^#+/, '').toLowerCase()
      const filtered = catalog
        .filter((row) => {
          if (filter === 'UNUSED') return !row.pinned && row.usageCount === 0
          return row.kind === filter
        })
        .filter(row => !kw || row.name.toLowerCase().includes(kw))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.usageCount - a.usageCount)
      return fulfill(route, {
        content: filtered,
        number: 0,
        size: 20,
        totalPages: filtered.length ? 1 : 0,
        totalElements: filtered.length
      })
    }

    if (method === 'POST' && path === '/api/v1/admin/forum/tags') {
      const body = route.request().postDataJSON() as { kind?: 'TOPIC' | 'TAG', name: string, pinned?: boolean }
      const cleaned = body.name.trim().replace(/^#+/, '').trim()
      const created: TagRow = {
        id: '15',
        kind: body.kind ?? 'TOPIC',
        name: cleaned,
        pinned: Boolean(body.pinned),
        usageCount: 0,
        publishedCount: 0,
        createdAt: '2026-12-16T06:00:00Z'
      }
      catalog = [created, ...catalog]
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: created }) })
    }

    const mergeMatch = path.match(/^\/api\/v1\/admin\/forum\/tags\/(\d+)\/merge$/)
    if (method === 'POST' && mergeMatch) {
      const sourceId = mergeMatch[1]!
      const { targetTagId } = route.request().postDataJSON() as { targetTagId: string }
      const source = catalog.find(r => r.id === sourceId)!
      const target = catalog.find(r => r.id === String(targetTagId))!
      target.usageCount += source.usageCount
      target.publishedCount += source.publishedCount
      catalog = catalog.filter(r => r.id !== sourceId)
      return fulfill(route, { sourceId, sourceName: source.name, target, affectedTopics: source.usageCount })
    }

    if (method === 'DELETE' && path === '/api/v1/admin/forum/tags/unused') {
      const before = catalog.length
      catalog = catalog.filter(r => r.pinned || r.usageCount > 0)
      return fulfill(route, { deletedCount: before - catalog.length })
    }

    return route.fallback()
  })

  await page.route(/\/api\/v1\/forum\/subjects(?:\?.*)?$/, (route) => {
    const query = (new URL(route.request().url()).searchParams.get('query') ?? '').trim()
    const visible = catalog
      .filter(row => row.kind === 'TOPIC' && (row.pinned || row.publishedCount > 0))
      .filter(row => !query || row.name.includes(query))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedCount - a.publishedCount)
      .map(row => ({ id: row.id, name: row.name, postCount: row.publishedCount, pinned: row.pinned }))
    return fulfill(route, visible)
  })

  await page.route(/\/api\/v1\/forum\/subjects\/(\d+)$/, (route) => {
    const id = route.request().url().split('/').pop()!
    const found = catalog.find(row => row.kind === 'TOPIC' && row.id === id && (row.pinned || row.publishedCount > 0))
    return found
      ? fulfill(route, { id: found.id, name: found.name, postCount: found.publishedCount, pinned: found.pinned })
      : route.fulfill({ status: 404, contentType: 'application/problem+json', json: apiProblem(404, 'forum.subject.not_found') })
  })

  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, (route) => {
    const subject = new URL(route.request().url()).searchParams.get('subject')
    if (subject === '15') {
      return fulfill(route, { pinned: [], items: [], nextCursor: null, hasMore: false })
    }
    return fulfill(route, { pinned: [], items: [post('995901', '11')], nextCursor: null, hasMore: false })
  })

  await gotoWithLoginDialog(page, '/admin/forum/tags')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('forum-editor')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('admin-forum-tags-page')).toBeVisible()

  // 1. 新建 0 帖置顶官方话题「#冬季创作接力」
  await page.getByTestId('admin-forum-tag-create-trigger').click()
  await page.getByTestId('admin-forum-tag-name-input').fill('#冬季创作接力')
  await page.getByTestId('admin-forum-tag-form-confirm').click()
  await expect(page.getByTestId('admin-forum-tags-table')).toContainText('冬季创作接力')
  await expect(page.getByTestId('admin-forum-tags-table')).toContainText('置顶推荐')

  // 2. 合并散落错词「#新人报道」→「#新人报到」
  await page.getByTestId('admin-forum-tag-merge-13').click()
  await page.getByTestId('admin-forum-tag-merge-search').locator('input').fill('新人')
  await page.getByTestId('admin-forum-tag-merge-search').locator('input').press('Enter')
  await page.getByTestId('admin-forum-tag-merge-candidate-12').click()
  await page.getByTestId('admin-forum-tag-merge-confirm').click()
  await expect(page.getByTestId('admin-forum-tags-table')).not.toContainText('新人报道')

  await page.screenshot({ path: info.outputPath('admin-forum-tags-topics.png'), animations: 'disabled', scale: 'css' })

  // 3. 切到「空置词条」并一键清理（验证 0 帖置顶官方话题不会被误删，且清理后空状态无裁剪）
  await page.getByTestId('admin-forum-tags-tab-UNUSED').click()
  await expect(page.getByTestId('admin-forum-tags-table')).toContainText('废弃旧标签')
  await expect(page.getByTestId('admin-forum-tags-table')).not.toContainText('冬季创作接力')
  await page.getByTestId('admin-forum-tag-purge-trigger').click()
  await page.getByTestId('admin-forum-tag-purge-confirm').click()
  await expect(page.getByTestId('admin-forum-tags-table')).toContainText('当前没有零引用的空置话题或标签')

  // 验证单滚动条（表格宿主无冗余纵向滚动条）与无横向溢出
  const tableOverflowY = await page.getByTestId('admin-forum-tags-table').evaluate(el => getComputedStyle(el).overflowY)
  expect(['hidden', 'visible', 'clip']).toContain(tableOverflowY)
  expect(await page.getByTestId('admin-forum-tags-page').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)

  await page.screenshot({ path: info.outputPath('admin-forum-tags-unused-empty.png'), animations: 'disabled', scale: 'css' })

  // 4. 通过真实用户菜单「返回首页」→「社区讨论」进入社区前台，验证 0 帖置顶官方话题在热门话题榜与发帖选择器顶部冷启动露出，点击即自动预填
  const openSidebarRegion = async () => {
    const desktop = page.getByTestId('desktop-sidebar-region')
    if (await desktop.isVisible()) return desktop
    const drawer = page.getByTestId('mobile-sidebar-drawer')
    if (await drawer.getAttribute('data-open') !== 'true') {
      await page.getByTestId('topbar-mobile-menu').click()
    }
    return drawer
  }
  await (await openSidebarRegion()).getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-return-home').click()
  await (await openSidebarRegion()).locator('a[href="/community"]').click()
  await expect(page.getByTestId('community-page')).toBeVisible()
  if (info.project.name.includes('mobile')) {
    await page.locator('.forum-subjects-mobile > summary').click()
  }
  const discovery = page.locator('[data-testid="forum-subject-discovery"]:visible')
  await expect(discovery.getByTestId('forum-subject-discovery-15')).toContainText('冬季创作接力')
  await expect(discovery.getByTestId('forum-subject-discovery-15')).toContainText('推荐')

  await page.getByTestId('forum-subject-picker').click()
  await expect(page.getByTestId('forum-subject-option-15')).toContainText('冬季创作接力')
  await expect(page.getByTestId('forum-subject-option-15')).toContainText('推荐')
  await page.keyboard.press('Escape')

  await discovery.getByTestId('forum-subject-discovery-15').click()
  await expect(page).toHaveURL(/\/community\?subject=15$/)
  await expect(page.getByTestId('forum-subject-context')).toContainText('冬季创作接力')
  await expect(page.getByTestId('forum-subject-picker')).toHaveText('冬季创作接力')
  await page.screenshot({ path: info.outputPath('community-pinned-zero-post-subject.png'), animations: 'disabled', scale: 'css' })

  expect(consoleIssues).toEqual([])
})
