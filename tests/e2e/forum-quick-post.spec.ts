import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import type { CreateForumTopicPayload, ForumTopicDetail } from '../../app/features/forum/api/forum'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const imageUrl = '/api/v1/media/995701/content'
const boards = [
  { id: '1', slug: 'water', name: '聊天灌水', description: '分享创作与日常。', icon: 'i-lucide-messages-square', categorySlug: 'general', categoryName: '综合交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 1, replyCount: 2, followCount: 3, followed: false },
  { id: '2', slug: 'canon', name: '正剧交流', description: '聊聊喜欢的剧集。', categorySlug: 'pony', categoryName: '小马交流', viewAccess: 'PUBLIC', postAccess: 'SIGNIN', topicCount: 1, replyCount: 0, followCount: 0, followed: false },
  { id: '3', slug: 'staff', name: '站务公告', description: '版主发布公告。', categorySlug: 'site', categoryName: '站务', viewAccess: 'PUBLIC', postAccess: 'MODERATOR', topicCount: 1, replyCount: 0, followCount: 0, followed: false }
]
function detail(payload: CreateForumTopicPayload, status: ForumTopicDetail['status']): ForumTopicDetail {
  return {
    id: '995700', boardSlug: payload.board, boardName: boards.find(board => board.slug === payload.board)?.name ?? '',
    type: payload.type, solved: false, acceptedReplyId: null, status, title: payload.title, contentHtml: payload.content,
    coverImage: payload.coverImage ?? '', viewAccess: 'PUBLIC', accessible: true,
    author: { id: '42', displayName: '快速发帖用户', avatarUrl: '' }, labels: [], poll: null,
    pinnedScope: 'NONE', featured: false, locked: false, viewCount: 0, replyCount: 0, favoriteCount: 0,
    scoreTotal: 0, myScore: 0, favorited: false, createdAt: '2026-11-20T10:00:00Z', authorBanned: false, contentMasked: false
  }
}
async function openComposer(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  let signedIn = false
  const user = { id: '42', username: 'quick-poster', nickname: '快速发帖用户', role: 'USER', level: 2, experience: 100 }
  const writes: CreateForumTopicPayload[] = []
  const errors: string[] = []
  const state = { fail: false, feedFail: false, pending: false, wait: Promise.resolve(), saved: null as ForumTopicDetail | null, uploads: 0, uploadWait: Promise.resolve(), uploadFail: false }
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', (message) => { if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text()) })
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, user) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, user)
  })
  await page.route('**/api/v1/messages/**', route => fulfill(route, { total: 0, content: [] }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/forum/boards', route => fulfill(route, boards))
  await page.route('**/api/v1/forum/subjects**', route => fulfill(route, []))
  await page.route('**/api/v1/forum/moderation/scope', route => fulfill(route, { siteWide: false, boardSlugs: [] }))
  await page.route(/\/api\/v1\/forum\/topics(?:\?.*)?$/, async (route) => {
    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON() as CreateForumTopicPayload
      writes.push(payload)
      await state.wait
      if (state.fail) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', '暂时无法提交') })
      state.saved = detail(payload, payload.draft ? 'DRAFT' : state.pending ? 'PENDING' : 'PUBLISHED')
      return fulfill(route, state.saved)
    }
    if (state.feedFail) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', '帖子列表暂时不可用') })
    const board = new URL(route.request().url()).searchParams.get('board')
    const items = state.saved?.status === 'PUBLISHED' && (!board || state.saved.boardSlug === board)
      ? [{ ...state.saved, excerpt: '已经发布的正文', lastReplyAt: state.saved.createdAt }]
      : []
    return fulfill(route, { pinned: [], items, nextCursor: null, hasMore: false })
  })
  await page.route('**/api/v1/forum/topics/995700', route => fulfill(route, state.saved))
  const upload = { sessionId: 'quick-post-image', strategy: 'PROXY_MULTIPART', uploadMethod: 'PUT', partSize: 1048576,
    totalParts: 1, maxConcurrency: 1, expiresAt: '2099-01-01T00:00:00Z', expectedSize: 3, status: 'CREATED', replayed: false }
  await page.route('**/api/v1/media/uploads', (route) => {
    state.uploads++
    return fulfill(route, upload)
  })
  await page.route('**/api/v1/media/uploads/quick-post-image/parts', route => fulfill(route, []))
  await page.route('**/api/v1/media/uploads/quick-post-image/parts/1', route => fulfill(route, { partNumber: 1, byteSize: 3, etag: 'fixture' }))
  await page.route('**/api/v1/media/uploads/quick-post-image/complete', async (route) => {
    await state.uploadWait
    if (state.uploadFail) return route.fulfill({ status: 400, contentType: 'application/problem+json', json: apiProblem(400, 'api.invalid_request', '图片无法处理') })
    return fulfill(route, { sessionId: upload.sessionId, status: 'COMPLETED', assetId: '995701', mimeType: 'image/png', byteSize: 3 })
  })
  await page.route('**' + imageUrl, route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#b7c8da"/><circle cx="290" cy="70" r="40" fill="#ffe9ab"/><path d="M0 300L190 100L400 300Z" fill="#83998d"/></svg>' }))
  await gotoWithLoginDialog(page, '/community?board=water')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('quick-poster')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('quick-post-body')).toBeVisible()
  return { state, writes, errors }
}
async function fill(page: Page) {
  await page.getByTestId('quick-post-title').fill('在首页分享一段新故事')
  await page.getByTestId('quick-post-body').fill('第一行 <script>alert(1)</script>\n第二行 & 分享内容')
}

test('quick publishing validates, preserves failures, avoids duplicate submissions and stays on the homepage', async ({ page }, info) => {
  const { state, writes, errors } = await openComposer(page)
  const composer = page.getByTestId('forum-quick-post')
  await expect(page.getByTestId('quick-post-text-count')).not.toBeVisible()
  await page.getByTestId('quick-post-body').fill('字'.repeat(4999))
  await expect(page.getByTestId('quick-post-text-count')).toHaveText('4999/5000')
  await page.getByTestId('quick-post-body').fill('')
  await expect(page.getByTestId('quick-post-text-count')).not.toBeVisible()
  await composer.screenshot({ path: info.outputPath('quick-post-empty.png'), animations: 'disabled', scale: 'css' })
  await composer.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-error')).toContainText('标题')
  expect(writes).toHaveLength(0)
  await page.getByTestId('quick-post-board').click()
  await expect(page.getByTestId('quick-post-board-item-staff')).toBeDisabled()
  await page.keyboard.press('Escape')
  await fill(page)
  await page.getByTestId('quick-post-type').click()
  await page.getByTestId('quick-post-type-item-QUESTION').click()
  state.fail = true
  await composer.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-error')).toContainText('暂时无法提交')
  await expect(page.getByTestId('quick-post-title')).toHaveValue('在首页分享一段新故事')
  state.fail = false
  let release!: () => void
  state.wait = new Promise<void>((resolve) => { release = resolve })
  await composer.getByTestId('forum-compose-button').click()
  await expect(composer.getByTestId('forum-compose-button').getByRole('button')).toBeDisabled()
  await composer.getByTestId('forum-compose-button').evaluate(element => (element as HTMLElement).click())
  await expect.poll(() => writes.length).toBe(2)
  release()
  await expect(page.getByTestId('quick-post-result')).toContainText('发布成功')
  await expect(page).toHaveURL(/\/community\?board=water$/)
  await expect(page.getByTestId('quick-post-body')).toHaveValue('')
  await expect(page.getByTestId('forum-topic-list').getByTestId('forum-topic-item')).toHaveCount(1)
  expect(writes[1]).toMatchObject({ board: 'water', type: 'QUESTION', draft: false, content: '<p>第一行 &lt;script&gt;alert(1)&lt;/script&gt;<br>第二行 &amp; 分享内容</p>' })
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      expect(await composer.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`quick-post-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
  }
  expect(errors).toEqual([])
})

test('pending topics show a review result and are not inserted into the public feed', async ({ page }) => {
  const { state, writes } = await openComposer(page)
  state.pending = true
  await fill(page)
  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-result')).toContainText('等待审核')
  await expect(page.getByTestId('quick-post-result').getByRole('link')).toHaveAttribute('href', '/creator/topics')
  await expect(page.getByTestId('forum-topic-list').getByTestId('forum-topic-item')).toHaveCount(0)
  expect(writes).toHaveLength(1)
})

test('images use the shared upload flow and publish with the selected cover', async ({ page }, info) => {
  const { state, writes } = await openComposer(page)
  await fill(page)
  let finish!: () => void
  state.uploadWait = new Promise<void>((resolve) => { finish = resolve })
  state.uploadFail = true
  await page.getByTestId('quick-post-image-input').setInputFiles({ name: 'story.png', mimeType: 'image/png', buffer: Buffer.from('png') })
  await expect(page.getByTestId('forum-compose-button').getByRole('button')).toBeDisabled()
  finish()
  await expect(page.getByTestId('quick-post-image-retry')).toBeVisible()
  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-error')).toContainText('图片')
  expect(writes).toHaveLength(0)
  state.uploadFail = false
  await page.getByTestId('quick-post-image-retry').click()
  await expect(page.getByTestId('quick-post-images').getByRole('img')).toHaveJSProperty('naturalWidth', 400)
  await expect(page.getByTestId('quick-post-error')).not.toBeVisible()
  expect(state.uploads).toBe(2)
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.getByTestId('forum-quick-post').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.getByTestId('forum-quick-post').screenshot({ path: info.outputPath(`quick-post-image-${width}.png`), scale: 'css' })
  }
  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-result')).toContainText('发布成功')
  await expect(page).toHaveURL(/\/community\?board=water$/)
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({ draft: false, coverImage: imageUrl })
  const attachment = await page.evaluate((html) => {
    const document = new DOMParser().parseFromString(html, 'text/html')
    const image = document.querySelector('img')
    return { src: image?.getAttribute('src'), alt: image?.getAttribute('alt') }
  }, writes[0]!.content)
  expect(attachment).toEqual({ src: imageUrl, alt: '' })
})

test('changing filters preserves the local draft and leaving prompts before discarding it', async ({ page }) => {
  await openComposer(page)
  await fill(page)
  await page.getByTestId('forum-board-menu').click()
  await page.getByTestId('forum-board-menu-item-canon').click()
  await expect(page.getByTestId('quick-post-board')).toContainText('聊天灌水')
  await expect(page.getByTestId('quick-post-title')).toHaveValue('在首页分享一段新故事')
  await page.getByTestId('forum-tools-menu').click()
  await page.getByTestId('forum-tools-menu-item-directory').click()
  await expect(page.getByTestId('unsaved-changes-dialog')).toBeVisible()
  await page.getByTestId('unsaved-changes-stay').click()
  await expect(page).toHaveURL(/board=canon/)
  await expect(page.getByTestId('quick-post-body')).toHaveValue(/第二行/)
})

test('feed failures preserve the composer through publishing and retrying the list', async ({ page }) => {
  const { state, writes, errors } = await openComposer(page)
  await fill(page)
  state.feedFail = true
  await page.getByTestId('forum-board-menu').click()
  await page.getByTestId('forum-board-menu-item-canon').click()
  await expect(page.locator('[data-testid="forum-page-error"], [data-testid="forum-partial-error"]')).toBeVisible()
  await expect(page.getByTestId('quick-post-title')).toHaveValue('在首页分享一段新故事')
  await expect(page.getByTestId('quick-post-board')).toContainText('聊天灌水')

  await page.getByTestId('forum-compose-button').click()
  await expect(page.getByTestId('quick-post-result')).toContainText('发布成功')
  await expect(page.getByTestId('quick-post-body')).toHaveValue('')
  expect(writes).toHaveLength(1)
  expect(writes[0]?.board).toBe('water')
  await expect(page).toHaveURL(/board=canon/)

  await page.getByTestId('quick-post-title').fill('下一篇未完成的帖子')
  state.feedFail = false
  await page.getByTestId('forum-retry').click()
  await expect(page.getByTestId('forum-page-error')).not.toBeVisible()
  await expect(page.getByTestId('quick-post-title')).toHaveValue('下一篇未完成的帖子')
  await expect(page.getByTestId('quick-post-result')).toContainText('发布成功')
  await expect(page.getByTestId('forum-topic-list').getByTestId('forum-topic-item')).toHaveCount(0)
  expect(writes).toHaveLength(1)
  expect(errors).toEqual([])
})
