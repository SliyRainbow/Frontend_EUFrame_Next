import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

const SAMPLE_COVER_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">'
  + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b4fd8"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs>'
  + '<rect width="320" height="180" fill="url(#g)"/>'
  + '<circle cx="255" cy="48" r="38" fill="#ffffff" fill-opacity="0.16"/>'
  + '<rect x="24" y="116" width="144" height="14" rx="7" fill="#ffffff" fill-opacity="0.85"/>'
  + '<rect x="24" y="138" width="96" height="10" rx="5" fill="#ffffff" fill-opacity="0.55"/>'
  + '</svg>'
)}`

async function signInMockedCreator(page: Page) {
  const context = page.context()
  await mockAuthenticatedBackground(context)
  const profile = {
    id: '42',
    username: 'luna-creator',
    nickname: '星夜创作者',
    role: 'USER',
    avatar: null,
    banner: null,
    level: 5,
    experience: 1200
  }
  const fulfill = (route: Route, data: unknown) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ data })
  })
  let signedIn = false
  await context.route('**/api/v1/me/profile', route => signedIn
    ? fulfill(route, profile)
    : route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        json: apiProblem(401, 'api.authentication_required')
      }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  return fulfill
}

test('forum topic editor settings, my works, my topics, and analytics methodology render cohesively', async ({ page }, info) => {
  const isMobile = info.project.name.includes('mobile')
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 980 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const fulfill = await signInMockedCreator(page)

  await page.route('**/api/v1/forum/boards', route => fulfill(route, [
    {
      id: '1',
      slug: 'creative-talk',
      name: '创作交流',
      description: '交流创作经验与灵感',
      icon: '',
      categorySlug: 'community',
      categoryName: '社区',
      viewAccess: 'PUBLIC',
      postAccess: 'SIGNIN',
      topicCount: 28,
      replyCount: 164,
      followCount: 52,
      followed: false,
      lastActiveAt: '2026-12-06T12:00:00Z'
    }
  ]))
  await page.route('**/api/v1/forum/moderation/boards', route => fulfill(route, []))
  await page.route('**/api/v1/forum/subjects?**', route => fulfill(route, []))
  await page.route('**/api/v1/media?**', route => fulfill(route, {
    items: [],
    nextCursor: null
  }))
  await page.route('**/api/v1/media/9101/content', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: decodeURIComponent(SAMPLE_COVER_SVG.slice('data:image/svg+xml;utf8,'.length))
  }))

  await page.route('**/api/v1/content/creator/works**', route => fulfill(route, {
    content: [
      {
        id: '501',
        type: 'VIDEO',
        status: 'PUBLISHED',
        title: '月影之下 · 第四幕实机混剪与幕后花絮',
        summary: '完整收录分镜草稿、配乐混音工程与多语字幕时间轴校对记录。',
        coverUrl: '/api/v1/media/9101/content',
        updatedAt: '2026-12-05T16:30:00Z',
        createdAt: '2026-12-01T10:00:00Z',
        views: 3842,
        likes: 416,
        comments: 58,
        favorites: 192,
        version: 3,
        revisionStatus: 'DRAFT'
      },
      {
        id: '502',
        type: 'GAME',
        status: 'DRAFT',
        title: 'Luna Quest 冬季试玩版 v1.0.2',
        summary: null,
        coverUrl: null,
        updatedAt: '2026-12-06T09:15:00Z',
        createdAt: '2026-12-06T08:00:00Z',
        views: 0,
        likes: 0,
        comments: 0,
        favorites: 0,
        version: 1,
        revisionStatus: null
      }
    ],
    number: 0,
    size: 20,
    totalElements: 2,
    totalPages: 1
  }))

  await page.route('**/api/v1/forum/topics/mine**', route => fulfill(route, {
    pinned: [],
    items: [
      {
        id: '701',
        boardSlug: 'creative-talk',
        boardName: '创作交流',
        type: 'DISCUSSION',
        status: 'PUBLISHED',
        solved: false,
        title: '分享一套适合同人动画团队的多语字幕与分集交付规范',
        excerpt: '整理了 VTT / ASS 双轨字幕命名规则、时间轴容差校验与工程附件归档经验。',
        coverImage: '/api/v1/media/9101/content',
        author: { id: '42', displayName: '星夜创作者', avatarUrl: '' },
        labels: [{ id: '1', kind: 'TAG', name: '后期制作' }],
        pinnedScope: 'NONE',
        featured: true,
        locked: false,
        viewCount: 1290,
        replyCount: 34,
        favoriteCount: 87,
        scoreTotal: 15,
        lastReplyAt: '2026-12-06T14:20:00Z',
        createdAt: '2026-12-04T11:00:00Z'
      },
      {
        id: '702',
        boardSlug: 'creative-talk',
        boardName: '创作交流',
        type: 'QUESTION',
        status: 'DRAFT',
        solved: false,
        title: 'Godot 4 导出 WebGL 与桌面包时的音频总线混音参数建议？',
        excerpt: '',
        coverImage: '',
        author: { id: '42', displayName: '星夜创作者', avatarUrl: '' },
        labels: [{ id: '2', kind: 'TAG', name: 'Godot' }, { id: '3', kind: 'TAG', name: '音频' }],
        pinnedScope: 'NONE',
        featured: false,
        locked: false,
        viewCount: 0,
        replyCount: 0,
        favoriteCount: 0,
        scoreTotal: 0,
        lastReplyAt: '',
        createdAt: '2026-12-06T18:05:00Z'
      }
    ],
    nextCursor: null,
    hasMore: false
  }))

  await page.route('**/api/v1/content/creator/dashboard', route => fulfill(route, {
    statusCounts: { DRAFT: 1, IN_REVIEW: 0, REJECTED: 0, PUBLISHED: 3, ARCHIVED: 0 },
    publishedByType: { VIDEO: 1, MUSIC: 1, LITERATURE: 0, GALLERY: 1, GAME: 0 },
    totals: { totalViews: 5620, totalLikes: 640, totalComments: 92, totalFavorites: 310, totalWorks: 4 },
    pendingItems: [],
    recentItems: [],
    topItems: [
      {
        id: '501',
        type: 'VIDEO',
        status: 'PUBLISHED',
        title: '月影之下 · 第四幕实机混剪与幕后花絮',
        summary: '',
        coverUrl: '/api/v1/media/9101/content',
        updatedAt: '2026-12-05T16:30:00Z',
        createdAt: '2026-12-01T10:00:00Z',
        views: 3842,
        likes: 416,
        comments: 58,
        favorites: 192,
        version: 3,
        revisionStatus: null
      }
    ],
    generatedAt: '2026-12-06T19:00:00Z'
  }))

  // 1. 登录并进入发布帖子页面，校验「互动与权限」双栏布局与投票展开交互
  await gotoWithLoginDialog(page, '/creator/new?type=FORUM')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('luna-creator')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  const pollCard = page.getByTestId('forum-poll-card')
  await expect(pollCard).toBeVisible()
  await expect(page.getByTestId('editor-view-access')).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })

  // 未开启投票时，开关条保持单行紧凑高度（不占大块面积），且阅读权限位于右侧设置栏与版块选择同列对齐
  const collapsedPollBox = (await pollCard.boundingBox())!
  expect(collapsedPollBox.height).toBeLessThanOrEqual(56)
  if (!isMobile) {
    const titleFieldBox = (await page.locator('.forum-field-title').boundingBox())!
    const coverFieldBox = (await page.locator('.forum-field-cover').boundingBox())!
    const boardBox = (await page.getByTestId('editor-board').boundingBox())!
    const accessBox = (await page.getByTestId('editor-view-access').boundingBox())!
    expect(Math.abs(titleFieldBox.y - coverFieldBox.y)).toBeLessThanOrEqual(1)
    expect(coverFieldBox.y).toBeLessThan(boardBox.y)
    expect(Math.abs(boardBox.x - accessBox.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(boardBox.width - accessBox.width)).toBeLessThanOrEqual(1)
  }

  await page.screenshot({
    path: info.outputPath('forum-editor-collapsed-full-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })

  await page.getByTestId('editor-view-access').getByRole('combobox').click()
  await page.getByRole('option', { name: '回复后可见', exact: true }).click()

  await page.getByTestId('editor-poll-toggle').check()
  await page.getByTestId('editor-poll-duration').getByRole('combobox').click()
  await page.getByRole('option', { name: '7 天', exact: true }).click()
  await page.getByPlaceholder('选项 1').fill('支持统一双语字幕轨')
  await page.getByPlaceholder('选项 2').fill('分开提供中英独立字幕轨')
  await page.getByPlaceholder('选项 2').blur()

  if (!isMobile) {
    const opt1 = (await page.getByPlaceholder('选项 1').boundingBox())!
    const opt2 = (await page.getByPlaceholder('选项 2').boundingBox())!
    expect(Math.abs(opt1.y - opt2.y)).toBeLessThanOrEqual(1)
  }

  await page.evaluate(() => {
    document.querySelectorAll('*').forEach((el) => {
      if (el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight
    })
    window.scrollTo(0, document.body.scrollHeight)
  })
  await page.screenshot({
    path: info.outputPath('forum-editor-expanded-full-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })

  // 2. 通过客户端导航进入「我的文件」，校验导航栏与标题统一为「我的文件」
  if (isMobile) {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').getByRole('link', { name: '我的文件', exact: true }).click()
  } else {
    await page.getByTestId('desktop-sidebar-region').getByRole('link', { name: '我的文件', exact: true }).click()
  }
  await expect(page.getByTestId('unsaved-changes-dialog')).toBeVisible()
  await page.getByTestId('unsaved-changes-leave').click()
  await expect(page).toHaveURL(/\/creator\/media$/)
  await expect(page.getByTestId('creator-media-page').getByRole('heading', { level: 1 })).toHaveText('我的文件')
  await expect(page.locator('body')).not.toContainText('媒体库')

  // 3. 进入「我的作品」，校验命名、固定规格封面缩略图与卡片样式
  if (isMobile) {
    await page.goto('/creator/content')
  } else {
    await page.getByRole('link', { name: '我的作品' }).first().click()
  }
  const worksPage = page.getByTestId('creator-works-page')
  await expect(worksPage.getByRole('heading', { level: 1 })).toHaveText('我的作品')
  await expect(page.locator('body')).not.toContainText('作品管理')
  await expect(page.getByTestId('creator-work-cover-501-img')).toBeVisible()
  await expect(page.getByTestId('creator-work-cover-502-fallback')).toBeVisible()
  const workCoverBox = (await page.getByTestId('creator-work-cover-501').boundingBox())!
  expect(Math.round(workCoverBox.width)).toBe(112)
  expect(Math.round(workCoverBox.height)).toBe(64)
  await page.screenshot({
    path: info.outputPath('creator-my-works-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })

  // 4. 校验「我的帖子」封面展示、深浅双色按钮语义色与操作区对齐
  if (isMobile) {
    await page.goto('/creator/topics')
  } else {
    await page.getByRole('link', { name: '我的帖子' }).first().click()
  }
  await expect(page.getByTestId('creator-topic-cover-701-img')).toBeVisible()
  await expect(page.getByTestId('creator-topic-cover-702-fallback')).toBeVisible()
  const topicCoverBox = (await page.getByTestId('creator-topic-cover-701').boundingBox())!
  expect(Math.round(topicCoverBox.width)).toBe(112)
  expect(Math.round(topicCoverBox.height)).toBe(64)
  const composeColors = await page.getByTestId('creator-topics-compose').evaluate((el) => {
    const style = getComputedStyle(el)
    return { bg: style.backgroundColor, fg: style.color }
  })
  // 深色模式下主按钮文字不应退化为纯白配浅紫背景
  expect(composeColors.fg).not.toBe('rgb(255, 255, 255)')

  await page.screenshot({
    path: info.outputPath('creator-my-topics-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })

  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.screenshot({
    path: info.outputPath('creator-my-topics-light.png'),
    scale: 'css',
    animations: 'disabled'
  })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })

  // 5. 校验「数据概览 · 统计说明」新文案
  if (isMobile) {
    await page.goto('/creator/data')
  } else {
    await page.getByRole('link', { name: '数据概览' }).first().click()
  }
  const methodology = page.getByTestId('creator-data-methodology')
  await expect(methodology).toContainText('统计说明')
  await expect(methodology).toContainText('同一访客单日重复打开仅计 1 次')
  await expect(methodology).not.toContainText('统计投影')
  await methodology.scrollIntoViewIfNeeded()
  await page.screenshot({
    path: info.outputPath('creator-data-methodology-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
