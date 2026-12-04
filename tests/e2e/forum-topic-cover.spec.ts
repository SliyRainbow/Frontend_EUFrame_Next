import { expect, test, type Page, type Route } from '@playwright/test'
import type { ForumTopicDetail, ForumTopicSummary } from '../../app/features/forum/api/forum'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })
const topicId = '994601'
const nextTopicId = '994602'
const coverUrl = '/forum-topic-authored-cover.svg'
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

function topic(id = topicId, overrides: Partial<ForumTopicDetail> = {}): ForumTopicDetail {
  return {
    id, boardSlug: 'general', boardName: '社区讨论', type: 'DISCUSSION', solved: false,
    acceptedReplyId: null, status: 'PUBLISHED', title: id === topicId ? '星光旅行：分享沿途的风景' : '下一段旅程',
    contentHtml: '<p>与朋友一起寻找沿途的风景，记录值得分享的故事。</p>', coverImage: coverUrl,
    viewAccess: 'PUBLIC', accessible: true, author: { id: '994609', displayName: '旅行记录员', avatarUrl: '' },
    labels: [{ id: '11', kind: 'TOPIC', name: '旅途故事' }], poll: null, pinnedScope: 'NONE', featured: false, locked: false,
    viewCount: 128, replyCount: 0, favoriteCount: 3, favorited: false, scoreTotal: 8, myScore: 0,
    createdAt: '2026-11-19T08:00:00Z', authorBanned: false, contentMasked: false, ...overrides
  }
}

function summary(detail: ForumTopicDetail): ForumTopicSummary {
  return { ...detail, coverImage: '', excerpt: '分享沿途风景与故事。', lastReplyAt: detail.createdAt }
}

async function mockForum(page: Page, detail: ForumTopicDetail, options: {
  size?: [number, number]
  failCover?: () => boolean
  next?: ForumTopicDetail
} = {}) {
  const coverRequests: string[] = []
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('requestfailed', request => {
    const path = new URL(request.url()).pathname
    if (request.failure()?.errorText === 'net::ERR_ABORTED' && /\/api\/forum\/topics\/\d+\/related$/.test(path)) return
    if (path.startsWith('/api/')) errors.push(`${request.failure()?.errorText} ${path}`)
  })
  page.on('response', response => {
    const path = new URL(response.url()).pathname
    if (path.startsWith('/api/') && path !== '/api/users/me' && response.status() >= 400) errors.push(`${response.status()} ${path}`)
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/system/settings', route => fulfill(route, {}))
  await page.route('**/api/forum/highlights', route => fulfill(route, []))
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/api/forum/subjects**', route => fulfill(route, []))
  await page.route('**/api/forum/boards', route => fulfill(route, [{ id: '994600', slug: 'general', name: '社区讨论', description: '分享创作与日常。',
    icon: 'i-lucide-messages-square', categorySlug: 'community', categoryName: '社区', viewAccess: 'PUBLIC', postAccess: 'SIGNIN',
    topicCount: 2, replyCount: 0, followCount: 0, followed: false, lastActiveAt: detail.createdAt }]))
  await page.route('**/api/forum/moderation/boards/*/moderators', route => fulfill(route, []))
  await page.route(/\/api\/forum\/topics(?:\?.*)?$/, route => fulfill(route, { pinned: [], items: [summary(detail)], nextCursor: null, hasMore: false }))
  await page.route(`**/api/forum/topics/${detail.id}`, route => fulfill(route, detail))
  if (options.next) await page.route(`**/api/forum/topics/${options.next.id}`, route => fulfill(route, options.next))
  await page.route(/\/api\/forum\/topics\/\d+\/replies(?:\?.*)?$/, route => fulfill(route, { items: [], highlighted: [], nextCursor: null, hasMore: false }))
  await page.route(/\/api\/forum\/topics\/\d+\/related(?:\?.*)?$/, route => fulfill(route, options.next ? [summary(options.next)] : []))
  await page.route('**/api/users/994609', route => fulfill(route, { id: '994609', username: 'cover-fixture', nickname: '旅行记录员', role: 'USER',
    avatar: '', banner: '', bio: '记录旅途中的故事。', level: 1, experience: 0, followed: false, contentCount: 2, followingCount: 0, followerCount: 0 }))
  await page.route(`**${coverUrl}`, async route => {
    coverRequests.push(route.request().url())
    if (options.failCover?.()) return route.fulfill({ status: 404, headers: { 'cache-control': 'no-store' }, body: '' })
    const [width, height] = options.size ?? [1600, 900]
    await route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#40545e"/><circle cx="75%" cy="25%" r="15%" fill="#eddaa7"/><path d="M0 ${height} L${width * .35} ${height * .4} L${width * .7} ${height} Z" fill="#9dbab0"/></svg>` })
  })
  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await page.getByTestId('forum-topic-item').click()
  await expect(page.getByTestId('forum-topic-heading')).toBeVisible()
  await expect(page.getByTestId('forum-subject-link')).toHaveAttribute('href', '/community?subject=11')
  await expect(page.getByText('网络异常，请检查连接后重试', { exact: true })).toHaveCount(0)
  return { coverRequests, errors }
}

for (const size of [[1600, 900], [600, 900], [120, 80], [600, 2400]] as Array<[number, number]>) {
  test(`forum cover ${size.join('x')} fills a proportional banner without empty sides`, async ({ page }, info) => {
    test.setTimeout(60_000)
    const detail = topic()
    const { errors } = await mockForum(page, detail, { size })
    const cover = page.getByTestId('forum-topic-cover')
    const image = cover.getByRole('img')
    await expect(image).toHaveJSProperty('naturalWidth', size[0])
    await expect(image).toHaveAttribute('src', coverUrl)
    await expect(image).toHaveAttribute('alt', `《${detail.title}》的封面`)
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of info.project.name.includes('mobile') ? [412, 320] : [2560, 1920, 1440, 1024]) {
        const height = width === 320 ? 650 : width === 2560 ? 1440 : 1000
        await page.setViewportSize({ width, height })
        await page.locator('html').evaluate((element, enlarged) => { element.style.fontSize = enlarged ? '125%' : '' }, width === 2560)
        await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
        const bounds = (await cover.boundingBox())!
        const main = (await page.getByTestId('forum-topic-main').boundingBox())!
        const heading = (await page.getByTestId('forum-topic-heading').boundingBox())!
        const body = (await page.getByTestId('forum-topic-body').boundingBox())!
        expect(bounds.x).toBeCloseTo(main.x, 0)
        expect(bounds.width).toBeCloseTo(main.width, 0)
        const ratio = width >= 640 ? 2 : 16 / 9
        expect(bounds.height).toBeCloseTo(main.width / ratio, 0)
        await expect(image).toHaveCSS('object-fit', 'cover')
        const imageBounds = (await image.boundingBox())!
        expect(imageBounds.width).toBeCloseTo(bounds.width, 0)
        expect(imageBounds.height).toBeCloseTo(bounds.height, 0)
        expect(bounds.y).toBeGreaterThan(heading.y + heading.height)
        expect(body.y).toBeGreaterThanOrEqual(bounds.y + bounds.height)
        expect(await page.getByTestId('forum-topic-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`cover-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
      }
    }
    expect(errors).toEqual([])
  })
}

test('full-cover preview supports keyboard activation and returns focus when closed', async ({ page }) => {
  await mockForum(page, topic(), { size: [600, 2400] })
  const trigger = page.getByTestId('forum-topic-cover-open')
  await expect(trigger.getByRole('img')).toHaveJSProperty('naturalHeight', 2400)
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByTestId('forum-topic-cover-preview')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAccessibleName(topic().title)
  await expect(dialog.getByRole('img')).toHaveJSProperty('naturalHeight', 2400)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

for (const title of ['专用水楼处', '一段很长的讨论标题：与朋友们分享沿途的风景、创作和日常故事']) {
  test(`topic badges remain beside the title or wrap below it: ${title}`, async ({ page }, info) => {
    await mockForum(page, topic(topicId, { title, featured: true, type: 'QUESTION', coverImage: '' }))
    const heading = page.getByTestId('forum-topic-heading')
    const titleNode = heading.getByRole('heading', { level: 1 })
    const badges = page.getByTestId('forum-topic-badges')
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]) {
        await page.setViewportSize({ width, height: 1000 })
        const titleBounds = (await titleNode.boundingBox())!
        const badgeBounds = (await badges.boundingBox())!
        const headingBounds = (await heading.boundingBox())!
        if (badgeBounds.y >= titleBounds.y + titleBounds.height) {
          expect(badgeBounds.x).toBeCloseTo(headingBounds.x, 0)
          expect(badgeBounds.y - titleBounds.y - titleBounds.height).toBeLessThanOrEqual(9)
        } else {
          expect(badgeBounds.x - titleBounds.x - titleBounds.width).toBeCloseTo(8, 0)
        }
        expect(badgeBounds.x + badgeBounds.width).toBeLessThanOrEqual(headingBounds.x + headingBounds.width + 1)
        expect(await heading.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        await heading.screenshot({ path: info.outputPath(`heading-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
      }
    }
  })
}

test('a failed cover retries without hiding the topic body or replies', async ({ page }) => {
  let failed = true
  const { coverRequests, errors } = await mockForum(page, topic(), { failCover: () => failed })
  await expect(page.getByTestId('forum-topic-cover-error')).toContainText('帖子封面加载失败')
  await expect(page.getByTestId('forum-topic-body')).toContainText('记录值得分享的故事')
  await expect(page.getByTestId('forum-comment-panel')).toBeVisible()
  failed = false
  await page.getByTestId('forum-topic-cover-retry').click()
  await expect(page.getByTestId('forum-topic-cover').getByRole('img')).toHaveJSProperty('naturalWidth', 1600)
  await expect(page.getByTestId('forum-topic-cover-error')).toHaveCount(0)
  expect(coverRequests).toHaveLength(2)
  expect(errors).toEqual([])
})

test('switching topics resets cover errors even when both topics use the same image', async ({ page }) => {
  let failed = true
  await mockForum(page, topic(), { failCover: () => failed, next: topic(nextTopicId) })
  await expect(page.getByTestId('forum-topic-cover-retry')).toBeVisible()
  failed = false
  await page.locator(`a[href="/community/topic/${nextTopicId}"]`).click()
  await expect(page.getByTestId('forum-topic-heading')).toContainText('下一段旅程')
  await expect(page.getByTestId('forum-topic-cover').getByRole('img')).toHaveJSProperty('naturalWidth', 1600)
  await expect(page.getByTestId('forum-topic-cover-error')).toHaveCount(0)
})

test('topic context uses the desktop sidebar and precedes replies when the layout stacks', async ({ page }, info) => {
  const { errors } = await mockForum(page, topic(topicId, { coverImage: '' }), { next: topic(nextTopicId, { coverImage: '' }) })
  const board = page.getByTestId('forum-board-card')
  const related = page.getByTestId('forum-related')
  const comments = page.getByTestId('forum-comment-panel')
  await expect(board).toHaveCount(1)
  await expect(related).toHaveCount(1)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1280, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
      const bodyBounds = (await page.getByTestId('forum-topic-body').boundingBox())!
      const boardBounds = (await board.boundingBox())!
      const relatedBounds = (await related.boundingBox())!
      const commentBounds = (await comments.boundingBox())!
      expect(relatedBounds.y).toBeGreaterThanOrEqual(boardBounds.y + boardBounds.height)
      if (width >= 1280) {
        expect(boardBounds.x).toBeGreaterThan(bodyBounds.x + bodyBounds.width)
        expect(relatedBounds.x).toBeCloseTo(boardBounds.x, 0)
        expect(commentBounds.x).toBeCloseTo(bodyBounds.x, 0)
        expect(commentBounds.y - bodyBounds.y - bodyBounds.height).toBeLessThanOrEqual(25)
      } else {
        expect(boardBounds.y).toBeGreaterThanOrEqual(bodyBounds.y + bodyBounds.height)
        expect(commentBounds.y).toBeGreaterThanOrEqual(relatedBounds.y + relatedBounds.height)
        expect(boardBounds.x).toBeCloseTo(bodyBounds.x, 0)
      }
      expect(await page.getByTestId('forum-topic-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`topic-context-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
  }
  await page.locator('[data-action-key="comment"]').click()
  await expect(comments.getByRole('heading')).toBeInViewport()
  await related.getByRole('link').click()
  await expect(page.getByTestId('forum-topic-heading')).toContainText('下一段旅程')
  expect(errors).toEqual([])
})

for (const state of ['missing', 'masked', 'restricted'] as const) {
  test(`forum covers respect the ${state} content state`, async ({ page }) => {
    const overrides: Partial<ForumTopicDetail> = state === 'missing' ? { coverImage: '' }
      : state === 'masked' ? { contentMasked: true, authorBanned: true, contentHtml: '', title: '' }
        : { accessible: false, viewAccess: 'SIGNIN', contentHtml: '' }
    const { coverRequests, errors } = await mockForum(page, topic(topicId, overrides))
    if (state === 'restricted') {
      await expect(page.getByTestId('forum-topic-cover').getByRole('img')).toHaveJSProperty('naturalWidth', 1600)
      await expect(page.getByTestId('forum-topic-gate')).toContainText('登录')
      await expect(page.getByTestId('forum-topic-body')).toHaveCount(0)
    } else {
      await expect(page.getByTestId('forum-topic-cover')).toHaveCount(0)
      await expect(page.getByTestId('forum-topic-cover-error')).toHaveCount(0)
      expect(coverRequests).toHaveLength(0)
      await expect(page.getByTestId(state === 'masked' ? 'forum-topic-masked' : 'forum-topic-body')).toBeVisible()
    }
    expect(errors).toEqual([])
  })
}
