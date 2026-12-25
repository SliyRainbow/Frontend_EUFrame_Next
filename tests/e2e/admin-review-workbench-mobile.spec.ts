import { expect, test, type Page } from '@playwright/test'
import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

async function mockReviewSession(page: Page) {
  let signedIn = false
  const admin = { id: '1', username: 'admin', nickname: '管理员', role: 'ADMIN', level: 6, experience: 1200 }
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ data }) })

  await page.route('**/api/v1/me/profile', route =>
    signedIn
      ? route.fulfill(fulfill(admin))
      : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  )
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return route.fulfill(fulfill(admin))
  })
  await page.route('**/api/v1/recommendations/interests', route =>
    route.fulfill(fulfill({ options: [], declared: [], onboardingPending: false })))
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, route =>
    route.fulfill(fulfill({ items: [], nextCursor: null, hasMore: false, seed: null, personalized: false })))
  await page.route('**/api/v1/system/settings', route => route.fulfill(fulfill({})))
  await page.route('**/api/v1/content/documents**', route => route.fulfill(fulfill({ items: [], categories: [] })))
  await page.route('**/api/v1/content/taxonomy**', route => route.fulfill(fulfill({ terms: [] })))
  await page.route('**/api/v1/forum/boards**', route => route.fulfill(fulfill([])))
  return fulfill
}

async function signInToAdmin(page: Page, path: string) {
  await gotoWithLoginDialog(page, path)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('admin')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

async function enterReview(page: Page, section: 'forum' | 'content', id: string) {
  await signInToAdmin(page, `/admin/${section}?review=${id}`)
  await expect(page.getByTestId(section === 'forum' ? 'forum-topic-workbench' : 'review-workbench')).toBeVisible()
}

test('review lists keep titles, metadata and actions accessible across widths', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  const mobile = info.project.name.includes('mobile')
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 }
  const capture = (name: string) => page.screenshot({
    path: info.outputPath(name + '.png'), animations: 'disabled', scale: 'css',
    style: '#nuxt-devtools-container { display: none !important; }'
  })
  await page.setViewportSize(viewport)
  const fulfill = await mockReviewSession(page)
  const createdAt = '2026-12-16T09:00:00Z'
  const result = (content: unknown[]) => fulfill({ content, number: 0, size: 20, totalPages: 1, totalElements: content.length })
  const work = {
    id: '502', authorId: '25', authorNickname: '北境影像', authorUsername: '北境影像', status: 'PUBLISHED',
    type: 'VIDEO', title: '雪国纪行：沿着冬季铁路，去寻找北方的第一场雪', coverUrl: '/home/hero.png',
    summary: '', createdAt, updatedAt: createdAt
  }
  const works = [
    work,
    { ...work, id: '503', type: 'LITERATURE', title: '月光下的图书馆', authorNickname: '夜航', authorUsername: 'night',
      coverUrl: '/auth/panel.webp', revisionStatus: 'IN_REVIEW', chapterCount: 12, wordCount: 34220 },
    { ...work, id: '504', type: 'MUSIC', title: '远山回响', authorNickname: '黎明合奏团', coverUrl: '', summary: '冬季音乐会现场录音，含演奏曲目和幕后花絮。' },
    { ...work, id: '505', type: 'GALLERY', title: '冬日写生集', authorNickname: '南风', coverUrl: '/og-default.png' },
    { ...work, id: '506', type: 'GAME', title: '星海旅人', authorNickname: '逐光工作室', status: 'IN_REVIEW' },
    { ...work, id: '1234567890123456789', title: 'Snowfall'.repeat(18), authorNickname: 'Author'.repeat(8), coverUrl: '/unavailable-cover.png' }
  ]
  const topic = {
    id: '924', boardSlug: 'creative', boardName: '创作工坊', type: 'DISCUSSION', status: 'PUBLISHED',
    title: '冬季合志封面与版式讨论', coverImage: '', authorId: '18', authorName: '夜航',
    pinnedScope: 'NONE', featured: false, locked: false, replyCount: 21, viewCount: 358, createdAt
  }
  const topics = [
    { ...topic, pinnedScope: 'BOARD', featured: true },
    { ...topic, id: '925', title: '分享一下这次雪山之行拍到的日出和星空', boardName: '摄影交流', authorName: '北境影像', coverImage: '/home/hero.png' },
    { ...topic, id: '926', title: '如何为视频添加多语言字幕？', boardName: '站务问答', authorName: '南风', type: 'QUESTION' },
    { ...topic, id: '927', title: '十二月创作活动获奖名单', boardName: '公告', authorName: '编辑部', locked: true, coverImage: '/auth/panel.webp' },
    { ...topic, id: '928', title: '跨年音乐会曲目征集', boardName: '音乐分享', pinnedScope: 'GLOBAL', featured: true, locked: true },
    { ...topic, id: '929', title: 'Mountain'.repeat(16), boardName: '原创摄影作品交流与创作经验分享', authorName: 'Author'.repeat(8) }
  ]
  await page.route('**/api/v1/admin/content?**', route => route.fulfill(result(works)))
  await page.route('**/unavailable-cover.png', route => route.fulfill({ status: 404 }))
  await page.route('**/api/v1/admin/content/reviews**', route => route.fulfill(result(works.map(item => ({
    ...item, submittedAt: createdAt, subject: item.type === 'LITERATURE' ? 'REVISION' : 'SUBMISSION'
  })))))
  await page.route('**/api/v1/admin/forum/topics?**', route => {
    const pending = new URL(route.request().url()).searchParams.get('status') === 'PENDING'
    return route.fulfill(result(pending ? topics.map(item => ({ ...item, status: 'PENDING' })) : topics))
  })
  await page.route('**/api/v1/admin/forum/boards**', route => route.fulfill(fulfill([])))
  await page.route('**/api/v1/admin/content/502/review', route => route.fulfill(fulfill({
    ...work, version: 1, pending: null, revision: null, proposed: null, history: [], riskFlags: [], media: [],
    author: { id: work.authorId, username: work.authorUsername, nickname: work.authorNickname, submissionCount: 1, rejectedCount: 0 },
    current: {
      ...work, version: 1, visibility: 'PUBLIC', bodyHtml: '<p>冬季影像合集</p>', rating: 'GENERAL', tags: [], taxonomy: [],
      stats: { views: 12, likes: 0, comments: 0, favorites: 0 }, content: { kind: 'VIDEO', episodes: [] }
    }
  })))
  await page.route('**/api/v1/forum/topics/924', route => route.fulfill(fulfill({
    ...topic, contentHtml: '<p>冬季合志征稿</p>', viewAccess: 'PUBLIC', accessible: true, labels: [],
    author: { id: topic.authorId, displayName: topic.authorName, avatarUrl: '', level: 5 }
  })))

  await signInToAdmin(page, '/admin/content?view=all')
  for (const section of ['content', 'forum']) {
    if (section === 'forum') await page.goto('/admin/forum?view=all')
    const isWork = section === 'content'
    const table = page.getByTestId(isWork ? 'admin-content-works' : 'admin-forum-topics-table')
    const rows = table.locator('.ui-table__row')
    await expect(rows).toHaveCount(6)
    await expect(rows.first()).toBeVisible()
    await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 8000 })
    const covers = table.locator('img')
    await expect(covers).toHaveCount(isWork ? 4 : 2)
    await expect.poll(() => covers.evaluateAll(images => images.every(img => img instanceof HTMLImageElement && img.naturalWidth > 0))).toBe(true)
    const first = rows.first()
    const author = first.getByRole('link')
    await expect(author).toHaveAttribute('href', '/admin/users/' + (isWork ? work.authorId : topic.authorId))
    await author.click({ trial: true })
    if (isWork) {
      await expect(first).not.toContainText('作者未填写简介')
      await expect(author).toHaveText(work.authorNickname)
      await expect(table.getByTestId('work-revision-503')).toHaveText('修订稿待审')
      await expect(table.getByTestId('work-literature-scale-503')).toContainText('12 章')
    } else {
      await expect(first.locator('img')).toHaveCount(0)
      await expect(first).toContainText('版内置顶')
      await expect(rows.nth(4)).toContainText('已锁定')
    }
    const action = first.getByRole('button', { name: '打开 ' + (isWork ? work.title : topic.title) })
    for (const width of [viewport.width, mobile ? 320 : 1024]) {
      await page.setViewportSize({ ...viewport, width })
      await expect(first).toHaveCSS('display', width === 1440 ? 'table-row' : mobile ? 'flex' : 'grid')
      expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      expect(await rows.evaluateAll(elements => elements.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true)
      await expect(action).toBeInViewport()
      if (width === 390) await expect(rows.nth(isWork ? 4 : 3)).toBeInViewport({ ratio: 1 })
      await capture(section + '-' + width)
    }
    await page.setViewportSize(viewport)
    if (mobile) {
      const point = await first.locator(isWork ? 'img' : 'p').boundingBox()
      await page.touchscreen.tap(point!.x + 10, point!.y + 10)
    } else {
      await action.press('Enter')
    }
    await expect(page.getByTestId(isWork ? 'review-workbench-title' : 'forum-workbench-title')).toHaveText(isWork ? work.title : topic.title)
    await page.getByTestId(isWork ? 'review-back' : 'forum-workbench-back').click()
    await expect(table).toBeVisible()
    await page.getByTestId(isWork ? 'admin-content-toolbar-tab-queue' : 'admin-forum-topics-toolbar-tab-PENDING').click()
    const queue = isWork ? page.getByTestId('admin-review-queue') : table
    await expect(queue.locator('.ui-table__row')).toHaveCount(6)
    await expect(queue.locator('.ui-table__row').first()).toContainText(isWork ? '新投稿' : '讨论帖')
    if (isWork) await expect(queue.getByTestId('queue-subject-503')).toHaveText('修订稿')
    await expect(queue.getByRole('button', { name: '审核 ' + (isWork ? work.title : topic.title) })).toBeVisible()
    expect(await queue.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await capture(section + '-queue')
  }
})

const videoTitle = '雪国纪行：沿着冬季铁路，去寻找北方的第一场雪（Winter Railway Journey）'

async function enterVideoReview(page: Page, mobile: boolean) {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 })
  const fulfill = await mockReviewSession(page)
  const bodyHtml = [
    '<h2>沿着冬季铁路</h2>',
    '<p>凌晨五点，我们从山脚出发。车窗外的灯光越来越稀疏，远处的山脊渐渐有了轮廓。</p>',
    '<p>天亮的时候，列车慢慢驶过一座旧桥。风把桥上的积雪吹起来，掠过第一节车厢。</p>',
    '<h3>林间小站</h3>',
    '<p>火车在这里停靠了七分钟。站台尽头有一间小屋，窗台上放着一壶刚刚煮开的茶。</p>',
    '<p>山里的第一场雪比往年迟了些。我们在站台录下风声，把它放在了影片的开头。</p>',
    '<h3>拍摄手记</h3>',
    '<p>全片保留了沿途的环境声。透过车窗拍摄的片段中，偶尔能看见玻璃上淡淡的倒影。</p>',
    '<p>穿过隧道以后，河谷向东拐了一个弯。视野一下开阔起来，远处是被雪覆盖的田野。</p>',
    '<p>傍晚我们在终点站下车，回头看见列车停在月台旁，车厢里的暖光映在雪地上。</p>',
    '<h3>夜行列车</h3>',
    '<p>站台的灯亮起后，另一列火车从远处驶来。我们在天桥上等了半个小时，拍到了最后一个镜头。</p>',
    '<h3>片尾</h3>',
    '<p>感谢沿途的工作人员提供拍摄协助。下一段旅程将从这里继续向北。</p>'
  ].join('')
  const createdAt = '2026-12-16T09:00:00Z'
  const assets = ['序章', '初雪', '冬日列车', '夜航', '极光', '幕后花絮'].map((title, index) => ({
    id: String(701 + index), originalFilename: `雪国纪行 - ${title} - EP0${index + 1} - 1080p.mp4`,
    kind: 'VIDEO', mimeType: 'video/mp4', byteSize: 105400000, width: 1920, height: 1080,
    durationMs: 120000, status: 'READY', createdAt, previewable: true, usedInArticle: index === 0
  }))
  const source = { ...assets[0], url: '/api/v1/media/701/content' }
  const base = { id: '502', type: 'VIDEO', status: 'PUBLISHED', version: 2, createdAt, updatedAt: createdAt, publishedAt: createdAt }
  await page.route('**/api/v1/admin/content?**', route => route.fulfill(fulfill({ content: [], totalElements: 0 })))
  await page.route('**/api/v1/admin/content/502/review', route => route.fulfill(fulfill({
    ...base, author: { id: '25', username: 'winter', nickname: '北境影像', submissionCount: 15, rejectedCount: 0 },
    pending: null, revision: null, proposed: null, history: [], riskFlags: ['EMPTY_SUMMARY'],
    current: {
      ...base, authorId: '25', visibility: 'PUBLIC', title: videoTitle, summary: '', bodyHtml,
      rating: 'GENERAL', tags: ['旅行', '短片', '自然风光'], taxonomy: [], author: null,
      stats: { views: 12, likes: 0, comments: 0, favorites: 0 }, cover: { id: '9001', url: '/home/hero.png', mimeType: 'image/png' },
      content: { kind: 'VIDEO', episodes: [{ id: '11', title: '序章', position: 0, source, poster: null, subtitles: [] }] }
    },
    media: [{ ...source, mediaKind: 'VIDEO', role: 'VIDEO', previewUrl: source.url, editable: true }]
  })))
  const subtitleAssets = [
    {
      id: '751', originalFilename: '68ac5df293c6d-Bronies-201.zh-CN.ass',
      kind: 'SUBTITLE', mimeType: 'text/x-ssa', byteSize: 48200, width: null, height: null,
      durationMs: null, status: 'READY', createdAt, previewable: false, usedInArticle: false
    },
    {
      id: '752', originalFilename: '68ac5df293c6d-Bronies-201.en-US.srt',
      kind: 'SUBTITLE', mimeType: 'application/x-subrip', byteSize: 31400, width: null, height: null,
      durationMs: null, status: 'READY', createdAt, previewable: false, usedInArticle: false
    }
  ]
  await page.route('**/api/v1/admin/content/502/media**', (route) => {
    const params = new URL(route.request().url()).searchParams
    const kind = `${params.get('kind') || ''},${params.get('kinds') || ''}`
    return route.fulfill(fulfill({ items: kind.includes('SUBTITLE') ? subtitleAssets : assets }))
  })
  await page.route(url => assets.some(asset => url.pathname === `/api/v1/media/${asset.id}/grants`), route => route.fulfill(fulfill({
    url: source.url, expiresAt: '2099-01-01T00:00:00Z', method: 'GET', headers: {}, credentials: 'include'
  })))
  await page.route(url => url.pathname === source.url, route => route.fulfill({ path: 'tests/fixtures/media/playback-fixture.mp4' }))
  await enterReview(page, 'content', '502')
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 8000 })
  return assets
}

test('review toolbar follows the scroll area without masking its corners or changing row spacing', async ({ page }, info) => {
  const mobile = info.project.name.includes('mobile')
  await enterVideoReview(page, mobile)
  const toolbar = page.getByTestId('review-toolbar')
  const scroller = page.getByTestId('app-content')
  const drawer = page.getByRole('dialog', { name: '作品信息' })
  const capture = (name: string) => page.screenshot({
    path: info.outputPath(name + '.png'), animations: 'disabled', scale: 'css',
    style: '#nuxt-devtools-container { display: none !important; }'
  })
  const checkInfo = async () => {
    const panel = page.getByTestId('review-inspector')
    await expect.poll(() => panel.getByTestId('review-cover-thumb').locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    await expect(panel.getByTestId('review-check-EMPTY_SUMMARY')).toContainText('缺少简介')
    await expect(panel.getByTestId('review-work-info')).not.toContainText('未填写作品简介')
    const rows = panel.getByTestId('review-work-info').locator('.prop-row')
    await expect(rows.first()).toContainText('视频分集')
    const gaps = await rows.evaluateAll(items => items.slice(1, 5).map((item, i) =>
      item.getBoundingClientRect().top - items[i]!.getBoundingClientRect().bottom))
    expect(gaps).toHaveLength(4)
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1)
  }
  if (!mobile) {
    await checkInfo()
    const inspector = page.getByTestId('review-inspector')
    await inspector.getByTestId('review-inspector-tab-history').click()
    await expect(inspector.getByTestId('review-history-empty').locator('svg')).toBeInViewport()
    await capture('desktop-article-history-empty')
    await inspector.getByTestId('review-inspector-tab-overview').click()
  }
  const initial = (await toolbar.boundingBox())!
  const initialBack = (await page.getByTestId('review-back').boundingBox())!
  const initialMore = (await page.getByTestId('review-more').boundingBox())!
  const topbar = page.getByTestId('app-topbar')
  const veilColor = () => toolbar.evaluate(el => getComputedStyle(el, '::before').backgroundColor)
  const veilOpacity = () => toolbar.evaluate(el => getComputedStyle(el, '::before').opacity)
  await expect(toolbar).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await veilOpacity()).toBe('0')
  const body = page.getByTestId('review-article-card')
  const article = (await body.boundingBox())!
  const area = (await scroller.boundingBox())!
  const scrollerClientWidth = () => scroller.evaluate(el => el.clientWidth)
  const paragraph = (await body.locator('p').first().boundingBox())!
  await scroller.evaluate((el, y) => { el.scrollTop = y }, paragraph.y - area.y - initial.height - 16)
  await expect(toolbar).toHaveAttribute('data-viewport-pinned', 'true')
  await expect(toolbar).toHaveAttribute('data-viewport-pinned-bleed', 'true')
  await expect.poll(veilOpacity).toBe('1')
  const lightVeilColor = await veilColor()
  const backdrop = await toolbar.evaluate((el) => {
    const style = getComputedStyle(el, '::before')
    return style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter')
  })
  expect(backdrop).toContain('blur(')
  await expect(toolbar).toHaveCSS('border-top-left-radius', mobile ? '0px' : '16px')
  await expect(toolbar).toHaveCSS('border-top-right-radius', '0px')
  await expect(toolbar).toHaveCSS('border-bottom-left-radius', '0px')
  await expect(toolbar).toHaveCSS('border-bottom-right-radius', '0px')
  const pinned = (await toolbar.boundingBox())!
  const top = (await topbar.boundingBox())!
  expect(pinned.y).toBeCloseTo(top.y + top.height, 0)
  expect(pinned.y).toBeCloseTo(area.y, 0)
  expect(pinned.x).toBeCloseTo(area.x, 0)
  expect(pinned.width).toBeCloseTo(await scrollerClientWidth(), 0)
  expect(pinned.height).toBeCloseTo(initial.height, 0)
  expect((await page.getByTestId('review-back').boundingBox())!.x).toBeCloseTo(initialBack.x, 0)
  expect((await page.getByTestId('review-more').boundingBox())!.x).toBeCloseTo(initialMore.x, 0)
  const scroll = await scroller.evaluate(el => el.scrollTop)
  expect(Math.abs((await body.boundingBox())!.y + scroll - article.y)).toBeLessThan(1)
  expect(await toolbar.evaluate((el, isMobile) => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    const fullBottomAndRight = el.contains(document.elementFromPoint(left + 1, bottom - 1))
      && el.contains(document.elementFromPoint(right - 1, bottom - 1))
      && el.contains(document.elementFromPoint(right - 1, top + 1))
    const topLeft = el.contains(document.elementFromPoint(left + 1, top + 1))
    return fullBottomAndRight && (isMobile ? topLeft : !topLeft)
  }, mobile)).toBe(true)
  await capture(mobile ? 'mobile-toolbar' : 'desktop-toolbar')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(veilColor).not.toBe(lightVeilColor)
  await capture(mobile ? 'mobile-toolbar-dark' : 'desktop-toolbar-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(veilColor).toBe(lightVeilColor)
  await page.getByTestId('review-more').click()
  await expect(page.getByTestId('review-delete')).toBeInViewport()
  await expect(page.getByTestId(mobile ? 'review-menu-edit' : 'review-delete')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('review-delete')).toBeHidden()
  if (!mobile) {
    await page.setViewportSize({ width: 1024, height: 768 })
    await expect.poll(async () => (await toolbar.boundingBox())!.width).toBeCloseTo(await scrollerClientWidth(), 0)
    await expect(toolbar).toHaveCSS('border-top-left-radius', '16px')
    await capture('narrow-toolbar')
  }
  await page.getByTestId('review-inspector-toggle').click()
  await expect(drawer).toBeVisible()
  await checkInfo()
  await capture(mobile ? 'mobile-info' : 'narrow-info')
  const articleHistory = drawer.getByTestId('review-inspector-tab-history')
  await expect(articleHistory).toHaveText('记录')
  await articleHistory.click()
  await expect(drawer.getByRole('tab', { name: '记录', selected: true })).toBeVisible()
  await expect(drawer.getByRole('tabpanel', { name: '记录' })).toBeVisible()
  const empty = drawer.getByTestId('review-history-empty')
  await expect(empty).toHaveText('暂无审核记录')
  await expect(empty.locator('svg')).toBeInViewport()
  await capture('article-history-empty')
  await drawer.getByRole('button', { name: '关闭作品信息' }).click()
  await scroller.evaluate(el => { el.scrollTop = 0 })
  await expect(toolbar).not.toHaveAttribute('data-viewport-pinned', 'true')
  await expect.poll(veilOpacity).toBe('0')
  await expect(toolbar).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('video selection fills the card and keeps selection and usage marks clear of the filename', async ({ page }, info) => {
  const mobile = info.project.name.includes('mobile')
  const assets = await enterVideoReview(page, mobile)
  if (mobile) {
    await page.getByTestId('review-more').click()
  }
  await page.getByTestId(mobile ? 'review-menu-edit' : 'review-start-editing').click()
  await expect(page.getByTestId('review-workbench-title')).toHaveText(videoTitle)
  await page.getByTestId('review-toolbar').screenshot({ path: info.outputPath('work-revision-toolbar.png'), scale: 'css' })
  const policySelectBox = (await page.getByTestId('review-editor-video-episodes').locator('.inline-policy-select').first().boundingBox())!
  expect(policySelectBox.height).toBeLessThanOrEqual(46)
  await page.getByTestId('review-editor-video-episodes').screenshot({ path: info.outputPath('video-editor-compact.png'), animations: 'disabled', scale: 'css' })

  // 校验文件行（如字幕/歌词/压缩包）采用标准 MD3 线框选择圈，不使用画面缩略图的半透明灰底白边阴影
  await page.getByTestId('review-video-add-subtitle-library-0').click()
  const subDialog = page.getByTestId('media-asset-library-dialog')
  const subUnselected = subDialog.getByTestId('media-library-item-751')
  const subSelected = subDialog.getByTestId('media-library-item-752')
  await expect(subUnselected).toBeVisible()
  await expect(subUnselected.locator('.library-option__check')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(subUnselected.locator('.library-option__check')).toHaveCSS('box-shadow', 'none')
  await subSelected.click()
  await expect(subSelected).toHaveAttribute('aria-selected', 'true')
  await page.mouse.move(0, 0)
  await subDialog.screenshot({ path: info.outputPath('subtitle-row-md3-selection.png'), animations: 'disabled', scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(subDialog).toBeHidden()

  await page.getByTestId('review-video-add-episode-library').click()
  const library = page.getByTestId('media-asset-library-dialog')
  const used = library.getByTestId('media-library-item-701')
  const option = library.getByTestId('media-library-item-702')
  await expect(used).toHaveAttribute('aria-disabled', 'true')
  await expect(used).toContainText('已添加')
  await expect.poll(() => option.locator('video').evaluate((el: HTMLVideoElement) => el.videoWidth)).toBeGreaterThan(0)
  await expect(option.locator('video')).toHaveCSS('object-fit', 'cover')
  const badge = (await used.getByText('已添加').boundingBox())!
  const filename = (await used.getByText(assets[0]!.originalFilename).boundingBox())!
  expect(badge.y + badge.height).toBeLessThan(filename.y)
  const checkEdges = async () => {
    const gaps = await library.locator('.media-preview-surface').evaluateAll(frames => frames.map(frame => {
      const card = frame.closest('[role="option"]')!
      const bounds = card.getBoundingClientRect()
      const area = frame.getBoundingClientRect()
      return Math.max(area.left - bounds.left, bounds.right - area.right)
    }))
    expect(gaps).toHaveLength(assets.length)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1)
  }
  await checkEdges()
  await option.click()
  await expect(option).toHaveAttribute('aria-selected', 'true')
  const check = (await option.locator('.library-option__check').boundingBox())!
  const frame = (await option.locator('video').boundingBox())!
  expect(check.x + check.width).toBeLessThan(frame.x + frame.width)
  expect(check.y + check.height).toBeLessThan(frame.y + frame.height)
  await checkEdges()
  await library.screenshot({ path: info.outputPath('video-selection.png'), animations: 'disabled', scale: 'css' })
  if (!mobile) {
    await page.setViewportSize({ width: 1024, height: 768 })
    await checkEdges()
    await library.screenshot({ path: info.outputPath('video-selection-narrow.png'), animations: 'disabled', scale: 'css' })
  }
  await library.getByTestId('media-library-confirm').click()
  await expect(page.getByTestId('review-video-episode-1')).toContainText(assets[1]!.originalFilename)
  await page.getByTestId('review-toolbar-fill-note').click()
  const note = page.getByTestId('review-editor-note').locator('textarea')
  await expect(note).toBeFocused()
  await note.fill('补充分集')
  await expect(page.getByTestId('review-toolbar-save')).toHaveJSProperty('disabled', false)
  await page.getByTestId('review-toolbar-cancel').click()
  await expect(page.getByTestId('review-article-card')).toBeVisible()
})

test('forum inspector keeps overview and history separate from the body and comment management', async ({ page }, info) => {
  const mobile = info.project.name.includes('mobile')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 })
  const fulfill = await mockReviewSession(page)
  const capture = (name: string) => page.screenshot({
    path: info.outputPath(name + '.png'), animations: 'disabled', scale: 'css',
    style: '#nuxt-devtools-container { display: none !important; }'
  })
  const board = { id: '6', slug: 'creative', categoryId: '8', categoryName: '创作交流', name: '绘画工坊', icon: 'i-lucide-palette' }
  const topic = {
    id: '611', boardSlug: board.slug, boardName: board.name, type: 'QUESTION', status: 'PUBLISHED',
    title: '合志封面如何兼顾横版与手机裁切？', solved: true, acceptedReplyId: '19',
    contentHtml: '<p>在做下一期合志的封面，横图放到手机上时，两边的角色容易被裁掉。大家一般会留多少安全边距？</p>'
      + '<p><img src="/api/v1/media/610/content" alt="横版封面"></p>'
      + '<h3>竖版构图</h3><p>也试过重新安排主体，减少背景装饰，把标题放在上方。</p>'
      + '<p><img src="/api/v1/media/611/content" alt="竖版方案"></p>'
      + '<p>第三版尝试把标题和图案分开。<a href="https://example.org/print">印刷尺寸参考</a></p>'
      + '<img src="/api/v1/media/612/content" alt="排版参考">',
    coverImage: '', viewAccess: 'PUBLIC', accessible: true, contentMasked: false,
    author: { id: '18', displayName: '雪笺', avatarUrl: '/api/v1/media/615/content', level: 5 },
    labels: [{ id: '11', kind: 'TOPIC', name: '冬季合志' }, { id: '13', kind: 'TAG', name: '封面设计' }, { id: '14', kind: 'TAG', name: '排版' }],
    pinnedScope: 'NONE', featured: true, viewCount: 1284, replyCount: 3, favoriteCount: 16, scoreTotal: 32,
    poll: null, createdAt: '2026-12-16T12:00:00Z'
  }
  const history = [
    { id: '92', action: 'MODERATE', detail: 'featured=true', operatorName: '编辑部', createdAt: '2026-12-17T01:50:00Z' },
    { id: '91', action: 'REVISE', detail: '补充了第三版的印刷尺寸参考。', operatorName: '林夏', createdAt: '2026-12-16T18:30:00Z' },
    { id: '90', action: 'APPROVE', detail: '', operatorName: '林夏', createdAt: '2026-12-16T12:10:00Z' }
  ]
  await page.route('**/api/v1/admin/forum/boards**', route => route.fulfill(fulfill([board])))
  await page.route('**/api/v1/admin/forum/topics?**', route => route.fulfill(fulfill({ content: [], totalElements: 0 })))
  await page.route('**/api/v1/forum/topics/611', route => route.fulfill(fulfill(topic)))
  await page.route('**/api/v1/forum/topics/612', route => route.fulfill(fulfill({
    ...topic, id: '612', type: 'DISCUSSION', title: '周末合志校对招募', solved: false, acceptedReplyId: null,
    status: 'PENDING', viewCount: 0, replyCount: 0, favoriteCount: 0, scoreTotal: 0, labels: [], featured: false,
    contentHtml: '<p>本周六下午会有一次集体校对，欢迎有空的小伙伴一起参加。</p>'
      + '<div data-hide="reply"><p>校对安排与会议链接</p><img src="/api/v1/media/610/content"></div>',
    poll: { id: '7', kind: 'SINGLE', ended: false, voterCount: 0, endAt: '2026-12-19T10:00:00Z',
      options: [{ id: '1', label: '下午两点', voteCount: 0 }, { id: '2', label: '下午四点', voteCount: 0 }] }
  })))
  const options = [
    '封面绘制', '插图上色', '文字校对与排版检查', '整理作者署名、授权与印刷所需的文件',
    '样书检查', '联系印厂', '包装与寄送', '线上发布'
  ]
  const votes = [20, 19, 16, 13, 9, 3, 12, 8]
  await page.route('**/api/v1/forum/topics/613', route => route.fulfill(fulfill({
    ...topic, id: '613', type: 'DISCUSSION', title: '冬季合志，你想参与哪些工作？', solved: false, acceptedReplyId: null,
    featured: false, labels: [], contentHtml: '<p>欢迎选择感兴趣的工作。</p>',
    poll: { id: '8', kind: 'MULTIPLE', ended: false, voterCount: 45, endAt: null,
      options: options.map((label, index) => ({ id: String(index + 1), label, voteCount: votes[index] })) }
  })))
  await page.route('**/api/v1/forum/topics/614', route => route.fulfill(fulfill({
    ...topic, id: '614', type: 'DISCUSSION', title: '冬季合志的封面选哪种配色？', solved: false, acceptedReplyId: null,
    featured: false, labels: [], contentHtml: '<p>哪种配色更适合？</p>',
    poll: { id: '9', kind: 'PK', ended: true, voterCount: 40, endAt: '2026-12-17T10:00:00Z',
      options: [{ id: '1', label: '雾蓝与雪白', voteCount: 17 }, { id: '2', label: '松绿与暖金', voteCount: 23 }] }
  })))
  const assets = ['home/hero.png', 'auth/panel.webp', 'og-default.png', '', '', 'smilies/小马/cadencesmile.png']
  await page.route(/\/api\/v1\/media\/61[0125]\/content$/, route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-2))
    return route.fulfill({ path: 'public/' + assets[id - 610] })
  })
  const historyPages: string[] = []
  const replyRequests: string[] = []
  await page.route(/\/api\/v1\/admin\/forum\/(?:topics\/\d+\/)?replies(?:[/?]|$)/, route => {
    replyRequests.push(route.request().url())
    return route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0 }))
  })
  await page.route('**/api/v1/admin/forum/topics/612/history?**', route =>
    route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0 })))
  await page.route('**/api/v1/admin/forum/topics/611/history?**', route => {
    const current = new URL(route.request().url()).searchParams.get('page')
    historyPages.push(current ?? '')
    const first = current === '1'
    return route.fulfill(fulfill({ content: first ? history.slice(0, 2) : history.slice(2), totalElements: 3, totalPages: 2 }))
  })
  await enterReview(page, 'forum', topic.id)
  const inspector = page.getByTestId('forum-workbench-inspector')
  const toggle = page.getByTestId('forum-inspector-toggle')
  if (mobile) await toggle.click()
  const overview = inspector.getByTestId('forum-workbench-info')
  await expect(inspector.getByRole('tab')).toHaveText(['概览', '历史'])
  await expect(overview).toContainText('创作交流')
  await expect(overview).toContainText('已解决')
  await expect(overview).toContainText('封面设计')
  await expect(overview).not.toContainText(/浏览|评分|收藏/)
  await expect(overview.getByTestId('forum-workbench-poll')).toHaveCount(0)
  if (mobile) await expect(inspector.getByTestId('forum-inspector-title')).toHaveText(topic.title)
  await expect(overview.locator('img, a')).toHaveCount(0)
  await expect(overview).not.toContainText(/正文图片|外部链接|example.org|管理回复/)
  await expect(inspector.getByTestId('forum-topic-discussion')).toHaveCount(0)
  await expect(overview).not.toContainText('最近活跃')
  expect(historyPages).toEqual([])
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  const checkInspector = async () => {
    const overflow = await inspector.evaluate((el) => {
      const parts = el.querySelectorAll<HTMLElement>('.inspector-body, [role="tabpanel"], [role="tab"], .prop-list, button, .inspector-header, .poll-option')
      return [...parts].filter(node => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1).map(node => node.className)
    })
    expect(overflow).toEqual([])
  }
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => inspector.locator('img').evaluateAll(images => images.every(image => image instanceof HTMLImageElement && image.naturalWidth > 0))).toBe(true)
  await checkInspector()
  await capture('overview')
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 640 })
    await checkInspector()
    await capture('overview-320')
    await page.setViewportSize({ width: 390, height: 844 })
  }
  const start = await page.getByTestId('app-content').evaluate(el => el.scrollTop)
  await inspector.getByTestId('forum-inspector-tab-overview').press('ArrowRight')
  await expect(inspector.getByRole('tab', { name: '历史', selected: true })).toBeFocused()
  const events = inspector.getByRole('tabpanel', { name: '历史' })
  await expect(events).toContainText('设为精华')
  await events.getByText('加载更多').click()
  await expect(events).toContainText('审核通过')
  await checkInspector()
  await capture('history')
  await inspector.getByTestId('forum-inspector-tab-history').press('ArrowLeft')
  await expect(inspector.getByRole('tab', { name: '概览', selected: true })).toBeFocused()
  expect(await page.getByTestId('app-content').evaluate(el => el.scrollTop)).toBe(start)
  if (!mobile) {
    await page.setViewportSize({ width: 1024, height: 800 })
    await toggle.click()
    await expect(overview).toContainText('已解决')
    await expect(overview).toBeInViewport({ ratio: 1 })
    await checkInspector()
    await capture('narrow')
  }
  await page.getByRole('button', { name: '关闭帖子信息' }).click()
  await expect(inspector).toBeHidden()
  const body = page.getByTestId('forum-workbench-body')
  await expect(body.locator('img')).toHaveCount(3)
  await expect(body.getByRole('link')).toHaveAttribute('href', 'https://example.org/print')
  await body.locator('img').nth(1).click()
  await expect(page.locator('dialog.image-lightbox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.image-lightbox')).toBeHidden()
  await expect(page).toHaveURL(/review=611/)
  await page.goto('/admin/forum?review=612')
  await toggle.click()
  await expect(overview).toContainText('发布后可见范围')
  await expect(overview).not.toContainText('受限段落')
  await expect(overview.getByTestId('forum-inspector-images')).toHaveCount(0)
  const poll = overview.getByTestId('forum-workbench-poll')
  await expect(poll.getByRole('heading', { name: '单选投票' })).toBeVisible()
  await expect(poll).toContainText('2 个选项')
  await expect(poll).toContainText('下午两点')
  await expect(poll).toContainText('截止')
  await expect(poll).not.toContainText(/0 票|0%/)
  await expect(poll.locator('button, a, input, details, .poll-option__track')).toHaveCount(0)
  await expect(page.getByTestId('forum-workbench-poll')).toHaveCount(1)
  await checkInspector()
  await capture('pending')
  await inspector.getByTestId('forum-inspector-tab-history').click()
  const empty = inspector.getByTestId('review-history-empty')
  await expect(empty).toHaveText('暂无操作记录')
  await expect(empty.locator('svg')).toBeInViewport()
  await capture('forum-history-empty')
  await inspector.getByTestId('forum-inspector-tab-overview').click()
  await page.getByRole('button', { name: '关闭帖子信息' }).click()
  await expect(inspector).toBeHidden()
  await expect(body.locator('[data-hide="reply"]')).toContainText('校对安排与会议链接')

  await page.setViewportSize(mobile ? { width: 320, height: 640 } : { width: 1440, height: 920 })
  for (const item of [
    { id: '613', kind: '多选投票', headline: '45 人参与，共 100 票', last: '线上发布', percent: '8%' },
    { id: '614', kind: 'PK 投票', headline: '40 人参与', last: '松绿与暖金', percent: '57.5%' }
  ]) {
    await page.goto(`/admin/forum?review=${item.id}`)
    if (mobile) await toggle.click()
    await expect(poll.getByRole('heading', { name: item.kind })).toBeVisible()
    await expect(poll).toContainText(item.headline)
    const last = poll.getByRole('listitem').last()
    await expect(last).toContainText(item.last)
    await expect(last).toContainText(item.percent)
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport({ ratio: 1 })
    await expect(inspector).toBeVisible()
    if (item.id === '614') {
      await expect(poll).toContainText('42.5%')
      await expect(poll).toContainText('已截止')
    }
    await checkInspector()
    await capture(item.id === '613' ? 'multiple-results' : 'pk-results')
  }
  expect(historyPages).toEqual(['1', '2'])
  expect(replyRequests).toEqual([])
  expect(errors).toEqual([])
})

test('forum revisions pick a cover and ordered inline images from the scoped library', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  const mobile = info.project.name.includes('mobile')
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 })
  const fulfill = await mockReviewSession(page)
  const topic = {
    id: '924', boardSlug: 'creative', boardName: '创作工坊', type: 'DISCUSSION', status: 'PENDING',
    title: '冬季合志封面与版式讨论',
    contentHtml: '<p>征集本期合志的封面和插图。请在投票中选出你喜欢的配色方案。</p><div data-hide="reply"><p>插图征集截止于月底。</p></div>',
    coverImage: '/api/v1/media/915/content', viewAccess: 'SIGNIN', topicViewAccess: 'PUBLIC', accessible: true,
    author: { id: '18', displayName: '雪夜画师', avatarUrl: '', level: 5 },
    poll: {
      id: '15', kind: 'SINGLE', ended: false, voterCount: 0, endAt: null, votedOptionIds: [],
      options: [{ id: '1', label: '雾蓝与雪白', voteCount: 0 }, { id: '2', label: '松绿与暖金', voteCount: 0 }]
    },
    labels: [{ id: '11', kind: 'TAG', name: '插画' }], pinnedScope: 'NONE', viewCount: 0, replyCount: 0, createdAt: '2026-12-16T12:00:00Z'
  }
  const capture = (name: string) => page.screenshot({
    path: info.outputPath(name + '.png'), animations: 'disabled', scale: 'css',
    style: '#nuxt-devtools-container { display: none !important; }'
  })
  await page.route('**/api/v1/forum/subjects?**', route => route.fulfill(fulfill([{ id: '87', name: '冬季创作节', postCount: 18 }])))
  await page.route('**/api/v1/admin/forum/boards**', route => route.fulfill(fulfill([])))
  await page.route('**/api/v1/admin/forum/topics?**', route => route.fulfill(fulfill({ content: [], totalElements: 0 })))
  await page.route('**/api/v1/forum/topics/924', route => route.fulfill(fulfill(topic)))
  await page.route('**/api/v1/admin/forum/topics/924/media**', route => {
    const scope = new URL(route.request().url()).searchParams.get('scope')
    const ids = scope === 'SELF' ? ['917', '916'] : scope === 'TOPIC' ? ['915'] : []
    return route.fulfill(fulfill({ items: ids.map(id => ({
      id, originalFilename: 'winter-' + id + '.png', kind: 'IMAGE', mimeType: 'image/png', byteSize: 1024,
      width: 1200, height: 630, status: 'READY', previewable: true, createdAt: topic.createdAt
    })) }))
  })
  await page.route('**/api/v1/media/*/content', route => route.fulfill({
    path: route.request().url().includes('/916/') ? 'public/home/hero.png' : 'public/og-default.png'
  }))
  await page.route('**/api/v1/admin/forum/topics/924/revise', route => {
    const payload = route.request().postDataJSON()
    topic.coverImage = payload.coverImage
    topic.contentHtml = payload.content
    topic.labels = [
      { id: '87', kind: 'TOPIC', name: payload.topic },
      ...payload.tags.map((name: string, index: number) => ({ id: String(index + 11), kind: 'TAG', name }))
    ]
    return route.fulfill(fulfill('ok'))
  })
  await enterReview(page, 'forum', '924')
  const toolbar = page.getByTestId('review-toolbar')
  const saveButton = toolbar.getByTestId('forum-editor-save')
  const noteField = page.getByTestId('forum-editor-note').locator('textarea')
  const summary = page.getByTestId('forum-editor-change-summary')
  const edit = async () => {
    if (mobile) await page.getByTestId('forum-workbench-more').click()
    await page.getByTestId(mobile ? 'forum-workbench-menu-edit' : 'forum-workbench-start-editing').click()
    await expect(page.getByTestId('forum-editor-content')).toBeVisible()
    await expect(page.getByTestId('forum-editor-content').locator('.tiptap')).toContainText('征集本期合志')
    await expect(summary).toContainText('尚未修改内容')
    await expect(saveButton).toHaveJSProperty('disabled', true)
    await expect(toolbar.getByTestId('forum-workbench-approve')).toHaveCount(0)
  }
  const save = async (note: string) => {
    await toolbar.getByTestId('review-toolbar-fill-note').click()
    await expect(noteField).toBeFocused()
    await expect(noteField).toBeInViewport()
    await noteField.fill(note)
    await expect(toolbar.getByTestId('review-toolbar-changed-badge')).toBeVisible()
    await expect(saveButton).toHaveJSProperty('disabled', false)
    const posted = page.waitForRequest('**/api/v1/admin/forum/topics/924/revise')
    const refreshed = page.waitForResponse('**/api/v1/forum/topics/924')
    await saveButton.click()
    const payload = (await posted).postDataJSON()
    expect(payload).toMatchObject({ note, viewAccess: 'PUBLIC', topic: '冬季创作节', tags: ['插画', '合志'] })
    expect(payload).not.toHaveProperty('poll')
    expect(payload).not.toHaveProperty('type')
    expect(payload.content).toContain('data-hide="reply"')
    expect(payload.content).toContain('插图征集截止于月底。')
    await refreshed
    await expect(page.getByTestId('forum-workbench-body')).toBeVisible()
  }
  await edit()
  if (!mobile) await summary.screenshot({ path: info.outputPath('revision-unchanged.png'), scale: 'css' })
  await expect(page.getByTestId('forum-workbench-title')).toHaveText(topic.title)
  await page.getByTestId('review-toolbar').screenshot({ path: info.outputPath('topic-revision-toolbar.png'), scale: 'css' })
  const cover = page.getByTestId('forum-editor-cover-stage')
  const picker = page.getByTestId('forum-cover-pick-library')
  const confirm = page.getByTestId('media-library-confirm')
  const inline = page.getByTestId('forum-editor-content-image')
  const editor = page.getByTestId('forum-moderator-editor')
  await expect(editor).toContainText('讨论帖')
  await expect(editor.getByTestId('forum-workbench-poll')).toContainText('雾蓝与雪白')
  await page.getByTestId('forum-editor-choose-topic').click()
  await page.getByTestId('forum-subject-query').fill('冬季')
  await page.getByTestId('forum-subject-option-87').click()
  await expect(page.getByTestId('forum-editor-topic').locator('input')).toHaveValue('冬季创作节')
  await page.getByTestId('forum-editor-tag-input').locator('input').fill('合志')
  await page.getByTestId('forum-editor-tag-add').click()
  await expect(summary).toContainText('已改动 2 处')
  await expect(toolbar.getByTestId('review-toolbar-fill-note')).toBeInViewport()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 8000 })
  await page.getByTestId('app-content').evaluate(el => { el.scrollTop = 0 })
  await expect(toolbar).not.toHaveAttribute('data-viewport-pinned', 'true')
  if (mobile) {
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await expect.poll(() => toolbar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      await expect.poll(() => editor.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      const tools = editor.getByRole('toolbar')
      expect(await tools.evaluate(el => el.scrollWidth - el.clientWidth), 'rich-text toolbar at ' + width).toBeLessThanOrEqual(1)
    }
  } else {
    const aside = (await editor.locator('aside').first().boundingBox())!
    expect(aside.y).toBeCloseTo((await editor.boundingBox())!.y, 0)
  }
  await capture(mobile ? 'forum-editor-mobile' : 'forum-editor-desktop')
  if (!mobile) await summary.screenshot({ path: info.outputPath('revision-changed.png'), scale: 'css' })
  await expect(page.getByTestId('forum-cover-upload')).toBeVisible()
  await picker.click()
  await page.getByTestId('media-library-scope-TOPIC').click()
  await expect(page.getByTestId('media-library-item-915')).toHaveAttribute('aria-disabled', 'true')
  await page.getByTestId('media-library-scope-SELF').click()
  await page.getByTestId('media-library-item-916').click()
  await confirm.click()
  await expect(cover.locator('img')).toHaveAttribute('src', '/api/v1/media/916/content')
  await expect(cover).toContainText('winter-916.png')
  await expect(summary).toContainText('帖子封面')
  await expect.poll(() => cover.locator('img').evaluate(img => img instanceof HTMLImageElement && img.naturalWidth > 0)).toBe(true)
  await cover.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('topic-cover.png'), animations: 'disabled', scale: 'css' })
  expect(await editor.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  if (!mobile) {
    await page.setViewportSize({ width: 1024, height: 768 })
    await picker.scrollIntoViewIfNeeded()
    expect(await editor.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath('topic-cover-narrow.png'), animations: 'disabled', scale: 'css' })
  }
  await toolbar.getByTestId('review-toolbar-fill-note').click()
  await expect(noteField).toBeFocused()
  await expect.poll(async () => (await noteField.boundingBox())!.y).toBeGreaterThan((await toolbar.boundingBox())!.y + (await toolbar.boundingBox())!.height)
  await capture(mobile ? 'forum-note-mobile' : 'forum-note-narrow')
  await inline.click()
  await page.getByTestId('media-library-item-916').click()
  await page.keyboard.press('Escape')
  await expect(inline).toBeFocused()
  await expect(summary).toContainText('已改动 3 处')
  await expect(page.getByTestId('forum-editor-content').locator('img')).toHaveCount(0)
  await inline.click()
  await page.getByTestId('media-library-item-917').click()
  await page.getByTestId('media-library-scope-TOPIC').click()
  await page.getByTestId('media-library-item-915').click()
  await expect(confirm).toBeInViewport()
  await page.screenshot({ path: info.outputPath('topic-library.png'), animations: 'disabled', scale: 'css' })
  await confirm.click()
  const images = page.getByTestId('forum-editor-content').locator('img')
  await expect(images).toHaveCount(2)
  await expect(images.nth(0)).toHaveAttribute('src', '/api/v1/media/917/content')
  await expect(images.nth(1)).toHaveAttribute('src', '/api/v1/media/915/content')
  await expect(summary).toContainText('已改动 4 处')
  await expect(summary).toContainText('正文')
  if (!mobile) await page.setViewportSize({ width: 1440, height: 920 })
  await save('调整话题和标签，更新封面和插图')
  expect(topic.coverImage).toBe('/api/v1/media/916/content')
  await expect(page.getByTestId('forum-workbench-body').locator('img')).toHaveCount(2)
  await edit()
  await expect(cover.locator('img')).toHaveAttribute('src', '/api/v1/media/916/content')
  await page.getByTestId('forum-cover-clear').click()
  await save('清除封面')
  expect(topic.coverImage).toBe('')
  if (mobile) await page.getByTestId('forum-inspector-toggle').click()
  await expect(page.getByTestId('forum-workbench-inspector')).toBeVisible()
  await expect(page.getByTestId('forum-workbench-cover')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('forum and content review workbenches consolidate secondary/governance actions into MD3 overflow menu without scattered buttons on mobile and desktop', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  const mobile = info.project.name.includes('mobile')
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 })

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

  const fulfill = await mockReviewSession(page)
  await page.route('**/mock-meme.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs><rect width="800" height="450" rx="20" fill="url(#g)"/><circle cx="280" cy="240" r="110" fill="#c084fc"/></svg>'
  }))

  const publishedTopic = {
    id: '476',
    title: '什么鬼？？？',
    coverImage: '',
    boardSlug: 'bugs',
    boardName: 'BUG提交',
    authorId: '12',
    authorName: '紫悦观察员',
    type: 'DISCUSSION',
    status: 'PUBLISHED',
    pinnedScope: 'BOARD',
    featured: true,
    locked: true,
    viewCount: 20,
    replyCount: 0,
    createdAt: '2026-12-16T10:00:00Z',
    lastReplyAt: '2026-12-16T11:30:00Z'
  }

  const pendingTopic = {
    id: '701',
    title: '冬季同人合志封面征集与排版规范讨论',
    coverImage: '',
    boardSlug: 'creative',
    boardName: '创作工坊',
    authorId: '18',
    authorName: '雪夜画师',
    type: 'DISCUSSION',
    status: 'PENDING',
    pinnedScope: 'NONE',
    featured: false,
    locked: false,
    viewCount: 0,
    replyCount: 0,
    createdAt: '2026-12-16T12:00:00Z',
    lastReplyAt: '2026-12-16T12:00:00Z'
  }

  const publishedWithCoverTopic = {
    id: '473',
    title: '崔克茜现象 — 马国记忆站内文化观察',
    coverImage: '/mock-meme.svg',
    boardSlug: 'lore',
    boardName: '小马经验杂谈',
    authorId: '2713',
    authorName: '雪笺Snowscript',
    type: 'DISCUSSION',
    status: 'PUBLISHED',
    pinnedScope: 'NONE',
    featured: true,
    locked: false,
    viewCount: 95,
    replyCount: 0,
    createdAt: '2026-05-24T00:26:00Z',
    lastReplyAt: '2026-05-24T00:26:00Z'
  }

  await page.route('**/api/v1/admin/forum/topics**', route =>
    route.fulfill(fulfill({ content: [pendingTopic, publishedTopic, publishedWithCoverTopic], totalElements: 3, totalPages: 1, number: 0, size: 20 }))
  )

  await page.route('**/api/v1/forum/topics/473', route =>
    route.fulfill(fulfill({
      id: '473',
      boardSlug: 'lore',
      boardName: '小马经验杂谈',
      type: 'DISCUSSION',
      solved: false,
      acceptedReplyId: null,
      status: 'PUBLISHED',
      title: '崔克茜现象 — 马国记忆站内文化观察',
      contentHtml: '<h2>为什么一匹自恋的魔法小马，成了站内最靓的崽？</h2><p><strong>崔克茜·露拉梦（Trixie Lulamoon）</strong>，自称「伟大而强大的崔克茜」（The Great and Powerful Trixie），是一匹蓝色的独角兽，以巡回魔术表演为生。</p>'
        + '<p>但崔克茜的生命力远远超出了一次性反派的定位。编剧让她一次次回归，从搞笑的丑角到有血有肉的复杂角色。</p>'.repeat(mobile ? 10 : 1),
      coverImage: '/mock-meme.svg',
      viewAccess: 'PUBLIC',
      accessible: true,
      author: { id: '2713', displayName: '雪笺Snowscript', avatarUrl: '', level: 1 },
      labels: [{ id: '9', kind: 'TOPIC', name: '月下闲话' }],
      poll: null,
      pinnedScope: 'NONE',
      featured: publishedWithCoverTopic.featured,
      locked: false,
      viewCount: 95,
      replyCount: 0,
      favoriteCount: 0,
      favorited: false,
      scoreTotal: 4,
      myScore: 0,
      createdAt: '2026-05-24T00:26:00Z',
      authorBanned: false,
      contentMasked: false
    }))
  )

  await page.route('**/api/v1/forum/topics/476', route =>
    route.fulfill(fulfill({
      id: '476',
      boardSlug: 'bugs',
      boardName: 'BUG提交',
      type: 'DISCUSSION',
      solved: false,
      acceptedReplyId: null,
      status: 'PUBLISHED',
      title: '什么鬼？？？',
      contentHtml: '<p><img src="/mock-meme.svg" alt="截图"></p>',
      coverImage: '',
      viewAccess: 'PUBLIC',
      accessible: true,
      author: { id: '12', displayName: '紫悦观察员', avatarUrl: '', level: 4 },
      labels: [],
      poll: null,
      pinnedScope: 'BOARD',
      featured: publishedTopic.featured,
      locked: publishedTopic.locked,
      viewCount: 20,
      replyCount: 0,
      favoriteCount: 2,
      favorited: false,
      scoreTotal: 5,
      myScore: 0,
      createdAt: '2026-12-16T10:00:00Z',
      authorBanned: false,
      contentMasked: false
    }))
  )

  await page.route('**/api/v1/forum/topics/701', route =>
    route.fulfill(fulfill({
      id: '701',
      boardSlug: 'creative',
      boardName: '创作工坊',
      type: 'DISCUSSION',
      solved: false,
      acceptedReplyId: null,
      status: 'PENDING',
      title: '冬季同人合志封面征集与排版规范讨论',
      contentHtml: '<p>整理了本届冬季合志的出血线、色彩空间与字体嵌入说明，欢迎各位画师与写手补充建议。</p>',
      coverImage: '',
      viewAccess: 'PUBLIC',
      accessible: true,
      author: { id: '18', displayName: '雪夜画师', avatarUrl: '', level: 5 },
      labels: [{ id: '1', kind: 'TOPIC', name: '冬季创作节' }],
      poll: null,
      pinnedScope: 'NONE',
      featured: false,
      locked: false,
      viewCount: 0,
      replyCount: 0,
      favoriteCount: 0,
      favorited: false,
      scoreTotal: 0,
      myScore: 0,
      createdAt: '2026-12-16T12:00:00Z',
      authorBanned: false,
      contentMasked: false
    }))
  )

  await page.route('**/api/v1/admin/content/501/review', route =>
    route.fulfill(fulfill({
      id: '501',
      type: 'LITERATURE',
      status: 'PUBLISHED',
      version: 2,
      createdAt: '2026-12-15T09:00:00Z',
      updatedAt: '2026-12-16T09:00:00Z',
      publishedAt: '2026-12-15T10:00:00Z',
      rejectionReason: null,
      author: { id: '25', username: 'novelist', nickname: '星辰写手', submissionCount: 6, rejectedCount: 0 },
      pending: null,
      revision: null,
      current: {
        id: '501',
        authorId: '25',
        type: 'LITERATURE',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        title: '【MLP黑同/by: Scribber Productions】Parallel Worlds: A Rainbow Factory Story',
        summary: '',
        bodyHtml: '<p>引言</p>',
        rating: 'GENERAL',
        publishedAt: '2026-12-15T10:00:00Z',
        updatedAt: '2026-12-16T09:00:00Z',
        version: 1,
        tags: ['黑同', '译制'],
        taxonomy: [],
        cover: { id: '9001', url: '/mock-meme.svg', mimeType: 'image/svg+xml', byteSize: 2048, durationMs: null, width: 800, height: 450 },
        author: null,
        stats: { views: 120, likes: 18, comments: 4, favorites: 9 },
        content: {
          kind: 'LITERATURE',
          wordCount: 420,
          readingMinutes: 1,
          chapters: [{ id: '1', title: '第一章 初雪', position: 0, wordCount: 420, bodyHtml: '<p>雪落在中心城钟楼的尖顶上，阅览室的壁炉依然温暖。</p>' }]
        }
      },
      proposed: null,
      media: [],
      history: [],
      riskFlags: mobile ? ['EMPTY_SUMMARY'] : ['EMPTY_SUMMARY', 'MEDIA_NOT_READY']
    }))
  )
  await page.route('**/api/v1/admin/content/784/review', route =>
    route.fulfill(fulfill({
      id: '784',
      type: 'LITERATURE',
      status: 'PUBLISHED',
      version: 9,
      createdAt: '2026-11-10T09:00:00Z',
      updatedAt: '2026-12-16T09:00:00Z',
      publishedAt: '2026-11-10T10:00:00Z',
      rejectionReason: null,
      author: { id: '2176', username: 'sweetiebot_tl', nickname: '甜贝儿译者', submissionCount: 3, rejectedCount: 0 },
      pending: 'REVISION',
      revision: { status: 'IN_REVIEW', submittedAt: '2026-12-16T08:30:00Z', updatedAt: '2026-12-16T08:30:00Z', rejectionReason: null },
      current: {
        id: '784',
        authorId: '2176',
        type: 'LITERATURE',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        title: '【长篇/翻译】机械甜贝儿（Thunder Struck）',
        summary: '当甜贝儿醒来发现自己拥有了机械齿轮与过载电容，小马镇的日常开始偏离正轨。',
        bodyHtml: '<p>本译作已获原作者授权，阅读前请留意各章备注。</p>',
        rating: 'GENERAL',
        publishedAt: '2026-11-10T10:00:00Z',
        updatedAt: '2026-12-16T09:00:00Z',
        version: 9,
        tags: ['科幻', '甜贝儿', '长篇译作'],
        taxonomy: [{ termId: '4', termKey: 'scifi', termNameZh: '科幻奇幻', termNameEn: 'Sci-Fi' }],
        cover: { id: '9001', url: '/mock-meme.svg', mimeType: 'image/svg+xml', byteSize: 2048, durationMs: null, width: 800, height: 450 },
        author: null,
        stats: { views: 1281, likes: 12, comments: 4, favorites: 8 },
        content: {
          kind: 'LITERATURE',
          wordCount: 8276,
          readingMinutes: 17,
          chapters: [
            { id: '277', title: '第一章：充电请求（Power Acquisition Request）', position: 0, wordCount: 2602, publishedAt: '2026-11-10T10:00:00Z' },
            { id: '278', title: '第二章：霹雳五号（Short Circuit）', position: 1, wordCount: 5674, publishedAt: '2026-11-10T10:00:00Z' }
          ]
        }
      },
      proposed: {
        id: '784',
        authorId: '2176',
        type: 'LITERATURE',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        title: '【长篇/翻译】机械甜贝儿（Thunder Struck）',
        summary: '当甜贝儿醒来发现自己拥有了机械齿轮与过载电容，小马镇的日常开始偏离正轨。',
        bodyHtml: '<p>本译作已获原作者授权，阅读前请留意各章备注。</p>',
        rating: 'GENERAL',
        publishedAt: '2026-11-10T10:00:00Z',
        updatedAt: '2026-12-16T09:00:00Z',
        version: 9,
        tags: ['科幻', '甜贝儿', '长篇译作'],
        taxonomy: [{ termId: '4', termKey: 'scifi', termNameZh: '科幻奇幻', termNameEn: 'Sci-Fi' }],
        cover: { id: '9001', url: '/mock-meme.svg', mimeType: 'image/svg+xml', byteSize: 2048, durationMs: null, width: 800, height: 450 },
        author: null,
        stats: { views: 1281, likes: 12, comments: 4, favorites: 8 },
        content: {
          kind: 'LITERATURE',
          wordCount: 9124,
          readingMinutes: 19,
          chapters: [
            { id: '277', title: '第一章：充电请求（Power Acquisition Request）', position: 0, wordCount: 2602, publishedAt: '2026-11-10T10:00:00Z' },
            { id: '278', title: '第二章：霹雳五号（精校版）', position: 1, wordCount: 5674, publishedAt: '2026-11-10T10:00:00Z', bodyHtml: '<p>甜贝儿试着转动左前蹄的伺服电机，火花在夜色里一闪而过。</p><div data-hide="signin"><p>译注：此处致敬了经典科幻桥段。</p></div>' },
            { id: null, title: '第三章：机械甜贝儿（Sweetie Bot）', position: 2, wordCount: 848, publishedAt: null, bodyHtml: '<p>珍奇推开工坊大门时，桌面上的万用表还在滴滴作响，桌上留着一张<a href="https://example.com">电路草图</a>。</p>' }
          ]
        }
      },
      media: [
        { id: '9001', role: 'COVER', originalFilename: 'sweetie.png', mediaKind: 'IMAGE', mimeType: 'image/png', byteSize: 2048, sha256: null, status: 'READY', durationMs: null, previewUrl: '/mock-meme.svg', caption: null, editable: true }
      ],
      history: [],
      riskFlags: []
    }))
  )

  await page.route('**/api/v1/admin/content/784/chapters/277', route =>
    route.fulfill(fulfill({
      id: '277',
      title: '第一章：充电请求（Power Acquisition Request）',
      bodyHtml: '<p>清晨的旋转木马精品店格外安静，只有充电底座发出轻微的嗡鸣声。</p>',
      wordCount: 2602
    }))
  )

  await page.route('**/api/v1/admin/content/784/chapters/278', route =>
    route.fulfill(fulfill({
      id: '278',
      title: '第二章：霹雳五号（Short Circuit）',
      bodyHtml: '<p>甜贝儿试着抬起左前蹄，旧版译文里这里还没有伺服电机的描写。</p>',
      wordCount: 5674
    }))
  )

  let capturedRevisionPayload: unknown = null
  await page.route('**/api/v1/admin/content/784/revision', async (route) => {
    capturedRevisionPayload = route.request().postDataJSON()
    await route.fulfill(fulfill(10))
  })

  await page.route('**/api/v1/admin/content/963/review', route =>
    route.fulfill(fulfill({
      id: '963',
      type: 'GAME',
      status: 'PUBLISHED',
      version: 7,
      createdAt: '2026-12-10T09:00:00Z',
      updatedAt: '2026-12-16T09:00:00Z',
      publishedAt: '2026-12-10T10:00:00Z',
      rejectionReason: null,
      author: { id: '4', username: 'NontoxicMercury', nickname: '水银不毒', submissionCount: 52, rejectedCount: 0 },
      pending: null,
      revision: null,
      current: {
        id: '963',
        authorId: '4',
        type: 'GAME',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        title: '雪原彼岸：落红归途 正式版 v1.2.0',
        summary: '横版奇幻叙事冒险同人游戏，包含 Windows 本体安装包与设定集附件。',
        bodyHtml: '<p>游戏操作说明与更新日志正文。</p>',
        downloads: {
          ebookPolicy: 'ALLOW',
          ebookAllowed: true,
          resources: [
            { assetId: '8101', filename: 'Snowfield_v1.2.0_Win64.zip', kind: 'ARCHIVE', byteSize: 52428800, policy: 'ALLOW', allowed: true },
            { assetId: '8102', filename: '设定集与原声附赠包.7z', kind: 'ARCHIVE', byteSize: 10485760, policy: 'PASS', allowed: true }
          ]
        },
        rating: 'GENERAL',
        publishedAt: '2026-12-10T10:00:00Z',
        updatedAt: '2026-12-16T09:00:00Z',
        version: 7,
        tags: ['同人游戏', '叙事冒险'],
        taxonomy: [{ termId: '12', termKey: 'rpg', termNameZh: '角色扮演', termNameEn: 'RPG' }],
        cover: { id: '8100', url: '/mock-meme.svg', mimeType: 'image/svg+xml', byteSize: 4096, durationMs: null, width: 800, height: 450 },
        author: { id: '4', displayName: '水银不毒', avatarUrl: '' },
        stats: { views: 860, likes: 92, comments: 15, favorites: 44 },
        content: {
          kind: 'GAME',
          developer: '水银工坊',
          engine: 'Godot 4.3',
          releaseDate: '2026-12-10',
          media: [
            { position: 0, label: '雪原实机画面', source: { id: '8103', url: '/mock-meme.svg', mimeType: 'image/svg+xml', byteSize: 4096, durationMs: null, width: 800, height: 450 } }
          ],
          releases: [{
            id: '31',
            versionName: 'v1.2.0',
            releaseDate: '2026-12-10',
            notes: '修复第三章雪原光影与手柄震动反馈。',
            position: 0,
              packages: [{
                id: '51',
                label: 'Windows 64位正式版',
                fileName: 'Snowfield_v1.2.0_Win64.zip',
                platform: 'WINDOWS',
                architecture: 'X64',
                position: 0,
                source: { id: '8101', url: '/api/v1/media/8101/content', mimeType: 'application/zip', byteSize: 52428800, durationMs: null, width: null, height: null }
              }],
              links: [{
                id: '61',
                label: '百度网盘',
                platform: 'WINDOWS',
                host: 'pan.baidu.com',
                position: 0,
                url: 'https://pan.baidu.com/s/1snowfield',
                downloadPolicy: 'REPLY',
                extractionCode: '8899'
              }]
          }]
        }
      },
      proposed: null,
      media: [
        { id: '8100', role: 'COVER', originalFilename: 'cover.png', mediaKind: 'IMAGE', mimeType: 'image/png', byteSize: 4096, sha256: null, status: 'READY', durationMs: null, previewUrl: '/mock-meme.svg', caption: null, editable: true },
        { id: '8101', role: 'GAME_PACKAGE', originalFilename: 'Snowfield_v1.2.0_Win64.zip', mediaKind: 'ARCHIVE', mimeType: 'application/zip', byteSize: 52428800, sha256: null, status: 'READY', durationMs: null, previewUrl: '/api/v1/media/8101/content', caption: 'Windows 64位正式版', editable: true },
        { id: '8102', role: 'DOWNLOAD', originalFilename: '设定集与原声附赠包.7z', mediaKind: 'ARCHIVE', mimeType: 'application/x-7z-compressed', byteSize: 10485760, sha256: null, status: 'READY', durationMs: null, previewUrl: '/api/v1/media/8102/content', caption: '设定集与原声附赠包', editable: true },
        { id: '8103', role: 'GAME_MEDIA', originalFilename: 'shot-1.png', mediaKind: 'IMAGE', mimeType: 'image/png', byteSize: 4096, sha256: null, status: 'READY', durationMs: null, previewUrl: '/mock-meme.svg', caption: '雪原实机画面', editable: true }
      ],
      history: [],
      riskFlags: []
    }))
  )

  await page.route('**/mock-download-grant.bin', route => route.fulfill({
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="verified.zip"'
    },
    body: 'PK'
  }))

  const grantRequests: Array<{ assetId: string; body: unknown }> = []
  await page.route('**/api/v1/media/*/grants', async (route) => {
    const match = /\/api\/v1\/media\/([^/]+)\/grants/.exec(route.request().url())
    grantRequests.push({
      assetId: match?.[1] ?? '',
      body: route.request().postDataJSON()
    })
    await route.fulfill(fulfill({
      url: '/mock-download-grant.bin',
      expiresAt: '2026-12-16T12:00:00Z',
      method: 'GET',
      headers: {},
      credentials: 'include'
    }))
  })

  await page.route('**/api/v1/admin/content/reviews**', route =>
    route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }))
  )
  await page.route('**/api/v1/admin/content?**', route =>
    route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }))
  )
  await page.route('**/api/v1/admin/dashboard/badges**', route => route.fulfill(fulfill({})))
  await page.route('**/api/v1/admin/forum/boards**', route => route.fulfill(fulfill([])))

  // 1. 已发布帖子审阅（复刻 #476 场景）
  await enterReview(page, 'forum', '476')
  await expect(page.getByTestId('forum-workbench-title')).toHaveText('什么鬼？？？')

  const topicToggle = page.getByTestId('forum-inspector-toggle')
  const infoButton = topicToggle.getByRole('button', { name: '帖子信息' })
  const topicPanel = page.getByTestId('forum-workbench-inspector')
  const topicDrawer = page.getByRole('dialog', { name: '帖子信息' })
  const topicCover = page.getByTestId('forum-workbench-cover')
  const scroller = page.getByTestId('app-content')
  await page.screenshot({ path: info.outputPath('01-forum-published-clean.png'), animations: 'disabled', scale: 'css' })
  if (mobile) {
    await expect(topicPanel).toHaveCount(0)
    await topicToggle.click()
    await expect(topicDrawer).toBeVisible()
    await expect(infoButton).toHaveAttribute('aria-expanded', 'true')
  } else {
    await expect(topicToggle).toHaveCount(0)
    await expect(topicPanel.locator('.inspector-sheet')).not.toHaveCSS('border-radius', '0px')
  }
  const topicAuthor = topicPanel.getByTestId('forum-workbench-author')
  const status = page.getByTestId('forum-workbench-status')
  const featured = status.locator('..').getByText('精华', { exact: true })
  await expect(topicAuthor).toContainText(publishedTopic.authorName)
  await expect(featured).toBeVisible()
  const pinned = topicAuthor.getByText('版内置顶')
  const locked = topicAuthor.getByText('已锁定')
  for (const width of mobile ? [320, 390] : [1440]) {
    if (mobile) await page.setViewportSize({ width, height: 844 })
    expect(await topicAuthor.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    const authorLink = (await topicAuthor.getByRole('link').boundingBox())!
    const badges = (await topicAuthor.locator('.inspector-header__badges').boundingBox())!
    expect(authorLink.x + authorLink.width).toBeLessThan(badges.x)
    expect((await featured.boundingBox())!.y).toBeCloseTo((await status.boundingBox())!.y, 0)
    expect((await pinned.boundingBox())!.y).toBeCloseTo((await locked.boundingBox())!.y, 0)
  }
  await expect(topicPanel.getByTestId('forum-workbench-info')).toContainText(publishedTopic.boardName)
  await expect(page.getByTestId('forum-workbench-cover')).toHaveCount(0)
  await expect(page.locator('.inspector-sheet md-filled-tonal-button, .inspector-sheet md-outlined-button')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  if (mobile) {
    await topicAuthor.screenshot({ path: info.outputPath('topic-statuses.png'), scale: 'css' })
    await page.screenshot({ path: info.outputPath('01b-topic-info-dark.png'), animations: 'disabled', scale: 'css' })
    await topicDrawer.getByRole('button', { name: '关闭帖子信息' }).click()
    await expect(topicPanel).toHaveCount(0)
    await expect(infoButton).toHaveAttribute('aria-expanded', 'false')
  }

  // 点击右上角 `⋯` 展开统一 MD3 治理菜单（深色模式）
  await page.getByTestId('forum-workbench-more').click()
  await expect(page.getByTestId('forum-workbench-pin')).toBeVisible()
  await expect(page.getByTestId(mobile ? 'forum-workbench-menu-edit' : 'forum-workbench-pin')).toBeFocused()
  if (mobile) {
    await expect(page.getByTestId('forum-workbench-menu-take-down')).toBeVisible()
  } else {
    await expect(page.getByTestId('forum-workbench-start-editing')).toBeVisible()
    await expect(page.getByTestId('forum-workbench-take-down')).toBeVisible()
  }
  await page.screenshot({ path: info.outputPath('02-forum-published-more-menu-dark.png'), animations: 'disabled', scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('forum-workbench-pin')).toBeHidden()

  // 1b. 浅色模式含封面与话题帖子审阅（复刻 #473 浅色模式截图场景）
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/admin/forum?review=473')
  await expect(page.getByTestId('forum-workbench-title')).toContainText('崔克茜现象')
  if (mobile) {
    await expect(page.getByTestId('forum-workbench-body')).toContainText('巡回魔术表演')
    await scroller.evaluate(el => { el.scrollTop = 180 })
    await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await expect(page.getByTestId('review-toolbar')).toHaveAttribute('data-viewport-pinned', 'true')
    await expect(topicToggle).toBeInViewport()
  } else {
    await expect(topicCover).toBeVisible()
    await page.screenshot({ path: info.outputPath('02c-topic-info-wide.png'), animations: 'disabled', scale: 'css' })
    await page.setViewportSize({ width: 1024, height: 768 })
  }
  await expect(topicPanel).toHaveCount(0)
  const startScroll = await scroller.evaluate(el => el.scrollTop)
  await topicToggle.click()
  await expect(topicDrawer).toBeVisible()
  await expect(topicPanel).toHaveCount(1)
  const topicBar = topicDrawer.locator('.side-sheet__header')
  await expect(topicBar.getByRole('button')).toHaveCount(1)
  await expect(topicBar.getByTestId('forum-workbench-status')).toBeVisible()
  const back = (await topicBar.getByRole('button').boundingBox())!
  const heading = (await topicBar.getByRole('heading').boundingBox())!
  expect(back.x + back.width).toBeLessThan(heading.x)
  expect(Math.min(back.width, back.height)).toBeGreaterThanOrEqual(48)
  await expect(topicBar).toHaveCSS('background-color', await topicDrawer.evaluate(el => getComputedStyle(el).backgroundColor))
  await expect(topicDrawer.locator('.inspector-sheet')).toHaveCSS('border-radius', '0px')
  await expect(topicDrawer).toContainText('#月下闲话')
  await expect(featured).toBeVisible()
  const statusBox = (await status.boundingBox())!
  const featuredBox = (await featured.boundingBox())!
  expect(featuredBox.y).toBeCloseTo(statusBox.y, 0)
  expect(featuredBox.x).toBeGreaterThan(statusBox.x + statusBox.width)
  await topicBar.screenshot({ path: info.outputPath('topic-featured.png'), scale: 'css' })
  const topicProps = topicPanel.getByTestId('forum-workbench-info').locator('.prop-list')
  await expect(topicProps).toHaveCSS('display', 'grid')
  await expect(topicProps.locator('.prop-row').first()).toHaveCSS('display', 'flex')
  await expect(topicAuthor).toHaveCSS('display', 'flex')
  const authorBounds = (await topicAuthor.boundingBox())!
  const propBounds = (await topicProps.boundingBox())!
  expect(propBounds.x).toBeCloseTo(authorBounds.x, 0)
  expect(propBounds.width).toBeCloseTo(authorBounds.width, 0)
  expect(await topicPanel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  const topicScroll = topicDrawer.locator('.side-sheet__body')
  await expect(topicScroll).toHaveCSS('scrollbar-width', 'none')
  const sheetBounds = (await topicScroll.boundingBox())!
  const coverBounds = (await topicCover.boundingBox())!
  expect(coverBounds.y).toBeCloseTo(sheetBounds.y, 0)
  expect(coverBounds.width).toBeCloseTo(sheetBounds.width, 0)
  await page.screenshot({ path: info.outputPath('02d-topic-info-light.png'), animations: 'disabled', scale: 'css' })
  await topicCover.click()
  await expect(page.locator('dialog.image-lightbox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.image-lightbox')).toBeHidden()
  await expect(topicDrawer).toBeVisible()
  if (mobile) {
    await page.setViewportSize({ width: 390, height: 480 })
    await topicScroll.evaluate(el => { el.scrollTop = el.scrollHeight })
    await expect.poll(() => topicScroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await expect(topicBar).not.toHaveCSS('box-shadow', 'none')
    await expect(topicDrawer.getByRole('heading', { name: '帖子信息' })).toBeInViewport()
    await expect(topicDrawer.getByText('#月下闲话')).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(topicPanel).toHaveCount(0)
    await page.setViewportSize({ width: 390, height: 844 })
  } else {
    await page.setViewportSize({ width: 1440, height: 920 })
    await expect(topicToggle).toHaveCount(0)
    await expect(topicPanel).toHaveCount(1)
    await expect(topicCover).toBeVisible()
  }
  await expect(topicDrawer).toBeHidden()
  expect(await scroller.evaluate(el => el.scrollTop)).toBe(startScroll)
  await page.getByTestId('forum-workbench-more').click()
  await expect(page.getByTestId('forum-workbench-pin')).toBeVisible()
  await page.screenshot({ path: info.outputPath('02b-forum-published-light-with-cover-and-menu.png'), animations: 'disabled', scale: 'css' })
  await page.keyboard.press('Escape')
  await page.emulateMedia({ colorScheme: 'dark' })

  // 2. 待审帖子审阅（验证移动端双列等宽「驳回 / 通过」主决策条）
  await page.goto('/admin/forum?review=701')
  await expect(page.getByTestId('forum-workbench-decision')).toBeVisible()
  await expect(page.getByTestId('forum-workbench-approve')).toBeVisible()
  await expect(page.getByTestId('forum-workbench-reject')).toBeVisible()
  if (mobile) {
    await expect(topicToggle).toBeVisible()
    await expect(topicPanel).toHaveCount(0)
  }
  await page.screenshot({ path: info.outputPath('03-forum-pending-decision.png'), animations: 'disabled', scale: 'css' })

  // 3. 已发布含封面与长标题文学作品审阅（浅色模式与深色模式双态核验，无毛玻璃模糊）
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/admin/content?review=501')
  await expect(page.getByTestId('review-workbench')).toBeVisible()
  await expect(page.getByTestId('review-more')).toBeVisible()
  if (mobile) await page.getByTestId('review-inspector-toggle').click()
  await expect(page.getByTestId('review-inspector')).not.toContainText('#501')
  await expect(page.getByTestId('review-inspector')).not.toContainText('点击查看原图')
  await page.screenshot({ path: info.outputPath('04-content-integrated-cover-light.png'), animations: 'disabled', scale: 'css' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: info.outputPath('04b-content-integrated-cover-dark.png'), animations: 'disabled', scale: 'css' })

  if (!mobile) {
    await expect(page.getByTestId('review-inspector-toggle')).toHaveCount(0)
    await expect(page.locator('.inspector-sheet')).not.toHaveCSS('border-radius', '0px')
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.getByTestId('review-inspector-toggle').click()
  }
  const drawer = page.getByRole('dialog').filter({ has: page.getByTestId('review-inspector') })
  const appBar = drawer.locator('.side-sheet__header')
  await expect(appBar).toHaveCSS('border-bottom-width', '0px')
  await expect(appBar).toHaveCSS('background-color', await drawer.evaluate(el => getComputedStyle(el).backgroundColor))
  await expect(appBar).toHaveCSS('box-shadow', 'none')
  await expect(drawer).toHaveCSS('border-radius', '0px')
  await expect(drawer.locator('.inspector-sheet')).toHaveCSS('border-radius', '0px')
  const cover = await drawer.getByTestId('review-cover-thumb').boundingBox()
  const bounds = await drawer.boundingBox()
  expect(Math.abs(cover!.width - bounds!.width)).toBeLessThanOrEqual(1)
  const alerts = drawer.locator('[data-testid^="review-check-"]')
  await expect(alerts).toHaveCount(mobile ? 1 : 2)
  const first = (await alerts.first().boundingBox())!
  const last = (await alerts.last().boundingBox())!
  const scrollArea = drawer.locator('.side-sheet__body')
  const content = (await scrollArea.boundingBox())!
  const author = (await drawer.locator('.inspector-header').boundingBox())!
  expect(author.x - content.x).toBeCloseTo(authorBounds.x - sheetBounds.x, 0)
  await expect(alerts.first()).toHaveCSS('display', 'flex')
  await expect(alerts.first()).toHaveCSS('border-radius', '0px')
  expect(first.x).toBeCloseTo(cover!.x, 0)
  expect(first.width).toBeCloseTo(cover!.width, 0)
  expect(first.y).toBeCloseTo(content.y, 0)
  expect(last.y + last.height).toBeCloseTo(cover!.y, 0)
  expect((await alerts.first().locator(':scope > :first-child').boundingBox())!.x).toBeCloseTo(author.x, 0)
  if (!mobile) {
    expect(last.y).toBeCloseTo(first.y + first.height, 0)
    await expect(alerts.last()).not.toHaveCSS('background-color', await alerts.first().evaluate(el => getComputedStyle(el).backgroundColor))
    await page.screenshot({ path: info.outputPath('04c-content-narrow-drawer.png'), animations: 'disabled', scale: 'css' })
  }
  // 长概览与空素材页切换时，滚动区域应始终占满抽屉内宽。
  await expect(scrollArea).toHaveCSS('scrollbar-width', 'none')
  const hasOverflow = () => scrollArea.evaluate(el => el.scrollHeight > el.clientHeight)
  expect(await hasOverflow()).toBe(true)
  const availableWidth = await scrollArea.evaluate(el => el.clientWidth)
  await drawer.getByTestId('review-inspector-tab-media').click()
  await expect(drawer.getByTestId('review-work-info')).toBeHidden()
  expect(await hasOverflow()).toBe(false)
  expect(await scrollArea.evaluate(el => el.clientWidth)).toBe(availableWidth)
  await page.screenshot({ path: info.outputPath('04d-content-media-drawer.png'), animations: 'disabled', scale: 'css' })
  await drawer.getByTestId('review-inspector-tab-overview').click()
  await expect(drawer.getByTestId('review-work-info')).toBeVisible()
  expect(await scrollArea.evaluate(el => el.clientWidth)).toBe(availableWidth)
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  if (!mobile) await page.setViewportSize({ width: 1440, height: 920 })

  // 4. 横版 16:9 游戏作品（#963 场景）：左栏纯粹还原前台视图（展映舞台 + 正文，零重复文件卡），右栏「素材」统一收口版本包体、网盘提取码与展示媒体
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/admin/content?review=963')
  await expect(page.getByTestId('review-workbench')).toBeVisible()
  await expect(page.getByTestId('review-game-showcase')).toBeVisible()
  await expect(page.getByTestId('review-article-preview')).not.toContainText('Snowfield_v1.2.0_Win64.zip')
  if (mobile) await page.getByTestId('review-inspector-toggle').click()
  await expect(page.getByTestId('review-inspector')).not.toContainText('#963')
  await expect(page.getByTestId('review-inspector')).not.toContainText('版本 7')
  await expect(page.getByTestId('review-inspector')).not.toContainText('点击查看原图')
  await expect(page.getByTestId('review-basics').getByTestId('review-inspector-taxonomy')).toContainText('角色扮演')
  await expect(page.getByTestId('review-basics').getByTestId('review-inspector-tags')).toContainText('#同人游戏')
  expect(await page.locator('.inspector-sheet').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('05-game-cover-and-segmented-light.png'), animations: 'disabled', scale: 'css' })

  // 从右栏概览「核验资源」一键切入「素材」分段胶囊：核验安装包、附加文件、网盘外链与封面图片统一收口且零重复、走 /grants 授权下载
  if (mobile) {
    const body = drawer.locator('.side-sheet__body')
    const thumb = await drawer.getByTestId('review-cover-thumb').boundingBox()
    expect(thumb!.y).toBeCloseTo((await body.boundingBox())!.y, 0)
    const background = page.getByTestId('review-game-showcase')
    const start = (await background.boundingBox())!.y
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 690 }] })
    for (let y = 650; y >= 150; y -= 50) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y }] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await expect.poll(() => body.evaluate(el => el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop < 2)).toBe(true)
    await expect(appBar).not.toHaveCSS('box-shadow', 'none')
    await expect(appBar.getByRole('heading')).toBeInViewport()
    await body.evaluate(el => { el.scrollTop = 0 })
    await expect(appBar).toHaveCSS('box-shadow', 'none')
    expect((await background.boundingBox())!.y).toBe(start)
  }
  await page.getByTestId('review-inspector-jump-media').click()
  await expect(page.getByTestId('inspector-game-deliverables')).toContainText('修复第三章雪原光影与手柄震动反馈')
  await expect(page.getByTestId('review-game-link-0')).toContainText('百度网盘')
  await expect(page.getByTestId('review-game-link-0')).toContainText('8899')
  await expect(page.getByTestId('review-media-preview-8100')).toBeVisible()
  await expect(page.getByTestId('review-media-download-8101')).toHaveCount(1)
  expect(await page.locator('.inspector-sheet').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.getByTestId('review-media-download-8101').click()
  await page.getByTestId('review-media-download-8102').click()
  await expect.poll(() => grantRequests.map(r => r.assetId)).toEqual(['8101', '8102'])
  await page.screenshot({ path: info.outputPath('05b-game-media-tab-light.png'), animations: 'disabled', scale: 'css' })

  // 5. 多章小说修订稿沉浸式审阅舞台 + 抽屉目录 + Aa 排版 + 待审修订稿原位修订/移除单章核验
  await page.goto('/admin/content?review=784')
  await expect(page.getByTestId('review-literature-preview')).toBeVisible()
  await expect(page.getByTestId('review-literature-foreword')).toContainText('本译作已获原作者授权')
  await expect(page.getByTestId('review-article-card')).toHaveCount(0)
  await expect(page.getByTestId('review-literature-revision-bar')).toContainText('本次新增 1 章 · 修改 1 章')
  // 自动聚焦首个变更章节（第 2 章），且审核雷达自动标出权限隐藏块
  await expect(page.getByTestId('review-chapter-body')).toContainText('伺服电机')
  await expect(page.getByTestId('review-chapter-radar-hidden')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('06-novel-multichapter-stage-light.png'), animations: 'disabled', scale: 'css' })

  // 展开多列目录浮层并切换到第 3 章（新增章节），随后展开 Aa 阅读排版紧凑浮层：核验桌面与移动端均为悬浮覆盖、不将正文向下挤推
  const bodyYBeforeToc = (await page.getByTestId('review-chapter-body').boundingBox())!.y
  await page.getByTestId('review-literature-toc-toggle').click()
  await expect(page.getByTestId('review-literature-toc-popover')).toBeVisible()
  const bodyYDuringToc = (await page.getByTestId('review-chapter-body').boundingBox())!.y
  expect(Math.abs(bodyYDuringToc - bodyYBeforeToc)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: info.outputPath('06b-novel-toc-popover-light.png'), animations: 'disabled', scale: 'css' })
  await page.getByTestId('review-chapter-2').click()
  await expect(page.getByTestId('review-literature-toc-popover')).toBeHidden()
  await expect(page.getByTestId('review-chapter-radar-link')).toBeVisible()
  const actions = (await page.getByTestId('review-toolbar').boundingBox())!
  expect((await page.locator('.review-novel__chapter-title').boundingBox())!.y).toBeGreaterThan(actions.y + actions.height)

  const bodyYBeforeTypo = (await page.getByTestId('review-chapter-body').boundingBox())!.y
  await page.getByTestId('review-literature-typography-toggle').click()
  await expect(page.getByTestId('review-literature-typography-panel')).toBeVisible()
  const bodyYDuringTypo = (await page.getByTestId('review-chapter-body').boundingBox())!.y
  expect(Math.abs(bodyYDuringTypo - bodyYBeforeTypo)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: info.outputPath('06c-novel-typography-popover-light.png'), animations: 'disabled', scale: 'css' })
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('review-literature-typography-panel')).toBeHidden()

  // 在待审修订稿上直接打开审核员原位修订（PC 在顶栏，移动端在 `⋯` 菜单），标记移除单章并提交
  if (mobile) {
    await page.getByTestId('review-more').click()
    await page.getByTestId('review-menu-edit').click()
  } else {
    await page.getByTestId('review-start-editing').click()
  }
  await expect(page.getByTestId('review-moderator-editor')).toBeVisible()
  await expect(page.getByTestId('review-download-empty').locator('svg')).toBeVisible()
  await expect(page.getByTestId('review-download-empty')).toHaveText('暂无附加文件')
  await page.screenshot({ path: info.outputPath('07a-moderator-editor-clean.png'), animations: 'disabled', scale: 'css' })
  await page.getByTestId('review-download-editor').screenshot({ path: info.outputPath('07b-extra-downloads-empty.png'), animations: 'disabled', scale: 'css' })
  await page.getByTestId('review-editor-chapter-remove').click()
  await expect(page.getByTestId('review-editor-chapter-removed-notice')).toBeVisible()
  if (mobile) {
    const header = page.getByTestId('review-download-add-library').locator('xpath=ancestor::header')
    await expect(header).toBeVisible()
    await header.screenshot({ path: info.outputPath('07-download-header.png'), scale: 'css' })
    expect(await header.evaluate(el => el.querySelector('h3')!.clientWidth > 160 && el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
  await page.getByTestId('review-editor-note').locator('textarea').fill('移除第一章重复导言后保留正式章节')
  await page.getByTestId('review-editor-save').click()
  await expect.poll(() => capturedRevisionPayload).toEqual(expect.objectContaining({
    removedChapterIds: ['277'],
    version: 9
  }))

  expect(consoleIssues).toEqual([])
})
