import { expect, test, type BrowserContext, type Page, type Route, type Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const tag = 'C++ & MLP'
const video = readFileSync(new URL('../fixtures/media/playback-fixture.mp4', import.meta.url))
const profile = { id: '42', username: 'analytics-author', nickname: 'Analytics author', role: 'USER', level: 1, experience: 0 }
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
const source = (id: number, durationMs: number | null = null) => ({ id: String(id), url: `/api/content/media-assets/${id}/content`, mimeType: 'video/mp4', byteSize: 100, durationMs, width: 640, height: 400 })

type ArticleType = 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'

function article(type: ArticleType, title = `${type} metadata example`) {
  const content = type === 'VIDEO' ? { kind: type, episodes: [10_000, 20_000].map((durationMs, i) => ({ id: String(i + 1), title: `Episode ${i + 1}`, position: i, source: source(i + 1, durationMs), poster: null, subtitles: [{ id: String(i + 20), languageTag: 'zh-CN', label: '中文', format: 'VTT', defaultSubtitle: true, position: 0, source: { ...source(i + 20), mimeType: 'text/vtt' } }] })) }
    : type === 'MUSIC' ? { kind: type, albumTitle: 'Album', albumArtist: 'Artist name', releaseDate: null, tracks: [45_000, 15_000].map((durationMs, i) => ({ id: String(i + 1), title: `Track ${i + 1}`, artist: 'Artist name', position: i, discNumber: 1, trackNumber: i + 1, source: { ...source(i + 1, durationMs), mimeType: 'audio/mpeg' }, cover: null, lyrics: [] })) }
      : type === 'GALLERY' ? { kind: type, layoutStyle: 'GRID', images: [1, 2, 3].map(id => ({ id: String(id), position: id, title: '', caption: '', altText: 'Image', source: { ...source(id), mimeType: 'image/png' }, thumbnail: null })) }
        : type === 'LITERATURE' ? { kind: type, wordCount: 2400, readingMinutes: 8, chapters: [] }
          : { kind: type, developer: 'Studio', engine: 'Godot', releaseDate: null, releases: [{ id: '1', versionName: '1.5', position: 0, releaseDate: null, notes: '', links: [], packages: ['WINDOWS', 'ANDROID'].map((platform, i) => ({ id: String(i + 1), label: 'Game', fileName: 'game.zip', position: i, platform, architecture: 'ANY', source: { ...source(i + 1), mimeType: 'application/zip' } })) }] }
  return { id: '678', authorId: '42', type, status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL', slug: 'metadata', title, summary: '', bodyHtml: '<p>About this work.</p>',
    version: 1, tags: [tag], taxonomy: [{ termId: '9', termKey: 'fan-work', termNameZh: '同人创作', termNameEn: 'Fan work', dimensionKey: 'genre', dimensionNameZh: '类型', dimensionNameEn: 'Genre' }], cover: null, publishedAt: '2026-11-08T00:00:00Z', updatedAt: '2026-11-08T00:00:00Z',
    author: { id: '42', displayName: profile.nickname, avatarUrl: null }, stats: { views: 120, likes: 8, comments: 0, favorites: 1 }, content }
}

async function mockDetail(page: Page, type: ArticleType, title?: string, bodyHtml?: string) {
  await page.route('**/api/content/articles/678', route => fulfill(route, { ...article(type, title), ...(bodyHtml === undefined ? {} : { bodyHtml }) }))
  await page.route('**/api/interaction/articles/678/status', route => fulfill(route, { liked: false }))
  await page.route('**/api/collections/articles/678/status', route => fulfill(route, { collected: false }))
  await page.route('**/api/interaction/articles/678/comments?**', route => fulfill(route, { items: [], nextCursor: null, hasMore: false }))
  await page.route('**/api/recommendations/related/678?**', route => fulfill(route, []))
  await page.route('**/api/content/media-assets/*/content', route => {
    const id = Number(new URL(route.request().url()).pathname.split('/')[4])
    return id >= 20 ? route.fulfill({ contentType: 'text/vtt', body: 'WEBVTT\n\n00:00.000 --> 00:01.000\nTest' })
      : route.fulfill({ contentType: 'video/mp4', body: video })
  })
}

async function login(page: Page, context: BrowserContext, target: string) {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  await context.route('**/api/users/me', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, body: '{"code":401}' }))
  await context.route('**/api/messages/unread-total', route => fulfill(route, { total: 0 }))
  await context.route('**/api/messages/notifications/unread-count', route => fulfill(route, { total: 0 }))
  await context.route('**/api/view-history/**', route => fulfill(route, { recorded: true }))
  await context.route('**/api/auth/login', async route => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await page.goto(`/auth/login?redirect=${encodeURIComponent(target)}`)
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('analytics-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

for (const type of ['VIDEO', 'MUSIC', 'GALLERY', 'GAME'] as const) {
  test(`${type} shows useful header facts and navigates by an exact tag`, async ({ page, context }, info) => {
    if (!info.project.name.includes('mobile')) await page.setViewportSize({ width: 1600, height: 960 })
    await mockDetail(page, type)
    const queries: URLSearchParams[] = []
    await page.route('**/api/search/result?**', route => {
      const query = new URL(route.request().url()).searchParams
      queries.push(query)
      const pageNumber = Number(query.get('page') ?? '1')
      return fulfill(route, { content: [{ id: '1', authorId: '42', authorNickname: 'Author', authorAvatar: null,
        title: 'Tagged work', summary: '', coverUrl: null, type: 'MUSIC', rating: 'GENERAL', tags: [tag], viewCount: 12, likeCount: 3,
        createdAt: '2026-11-08T00:00:00Z', updatedAt: '2026-11-08T00:00:00Z', preview: { kind: 'MUSIC', artist: 'Artist', album: 'Album', durationMs: 60_000 } }],
      totalElements: 21, totalPages: 2, number: pageNumber - 1, size: 20, first: pageNumber === 1, last: pageNumber === 2 })
    })
    const routeName = { VIDEO: 'video', MUSIC: 'music', GALLERY: 'gallery', GAME: 'games' }[type]
    const prefix = type === 'GAME' ? 'game' : routeName
    await login(page, context, `/${routeName}/678`)
    const header = page.getByTestId(`${prefix}-detail-header`)
    await expect(header).toBeVisible()
    if (info.project.name.includes('mobile')) {
      await expect(page.getByTestId('footer-actions').getByTestId('article-action-rail')).toHaveCount(1)
      await expect(page.getByTestId('app-footer')).toBeVisible()
    }
    const expected = { VIDEO: ['2 集', '总时长 00:30'], MUSIC: ['Artist name', '2 首', '总时长 01:00'], GALLERY: ['3 张图片'], GAME: ['版本 1.5', 'Windows', 'Android'] }[type]
    for (const label of expected) await expect(header).toContainText(label)
    await expect(header.getByTestId('content-fact-categories')).toHaveCount(0)
    await expect(header.getByTestId('content-feature-facts')).toHaveCount(0)
    expect(await header.locator('[data-testid^="content-fact-"]').first().evaluate(element => element.parentElement?.querySelector('time') !== null)).toBe(true)
    if (type === 'MUSIC' && !info.project.name.includes('mobile')) {
      const date = (await header.locator('time').boundingBox())!
      const format = (await header.getByTestId('content-fact-formats').boundingBox())!
      expect(Math.abs(date.y + date.height / 2 - format.y - format.height / 2)).toBeLessThan(2)
    }
    const extra = { VIDEO: ['字幕语言', '中文', 'MP4', '640 × 400'], MUSIC: ['专辑', 'Album', 'MP3'], GALLERY: ['PNG'], GAME: ['开发者', 'Studio', '引擎', 'Godot'] }[type]
    for (const label of extra) await expect(header).toContainText(label)
    expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await header.screenshot({ path: info.outputPath(`${prefix}-header.png`) })
    await page.getByRole('link', { name: `浏览标签「${tag}」`, exact: true }).click()
    await expect(page.getByTestId('search-tag-filter')).toContainText(tag)
    await expect(page.getByTestId('search-content-feed')).toBeVisible()
    expect(queries.at(-1)?.get('tag')).toBe(tag)
    await page.getByTestId('search-tab-music').click()
    await expect.poll(() => queries.at(-1)?.get('type')).toBe('MUSIC')
    await page.getByTestId('search-pagination-next').click()
    await expect.poll(() => queries.at(-1)?.get('page')).toBe('2')
    expect(queries.at(-1)?.get('tag')).toBe(tag)
  })
}

async function expectSingleLine(title: Locator) {
  await expect(title).toHaveCSS('text-overflow', 'ellipsis')
  await expect.poll(() => title.evaluate(element => Math.abs(element.getBoundingClientRect().height - parseFloat(getComputedStyle(element).lineHeight)))).toBeLessThan(1)
}

for (const type of ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME'] as const) {
  test(`${type} long title expands and collapses without moving the header out of bounds`, async ({ page, context }, info) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    if (!info.project.name.includes('mobile')) await page.setViewportSize({ width: 1600, height: 960 })
    const fullTitle = type === 'GAME' ? 'LongTitleWithoutWordBreaks'.repeat(6)
      : '【熟肉】MLP：不良影响（MY LITTLE PONY: Bad Influence）——一段关于友谊、选择与成长的故事'
    await mockDetail(page, type, fullTitle)
    const routeName = { VIDEO: 'video', MUSIC: 'music', LITERATURE: 'literature', GALLERY: 'gallery', GAME: 'games' }[type]
    const prefix = type === 'GAME' ? 'game' : routeName
    await login(page, context, `/${routeName}/678`)
    const header = page.getByTestId(`${prefix}-detail-header`)
    const title = page.getByTestId(`${prefix}-detail-title`)
    const toggle = header.getByRole('button', { name: '展开完整标题' })
    await expect(toggle).toBeVisible()
    await expect(title).toHaveText(fullTitle)
    await expect(toggle).toHaveAttribute('aria-controls', (await title.getAttribute('id'))!)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const arrow = toggle.locator('svg')
    await expect(arrow).toBeVisible()
    const arrowPath = await arrow.locator('path').getAttribute('d')
    await expectSingleLine(title)
    const metadata = page.getByTestId(`${prefix}-detail-metadata`)
    const metadataBefore = await metadata.innerText()
    await header.screenshot({ path: info.outputPath(`${prefix}-title-collapsed.png`) })

    await toggle.click()
    const collapse = header.getByRole('button', { name: '收起标题' })
    await expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await expect(collapse.locator('svg path')).toHaveAttribute('d', arrowPath!)
    await expect(collapse.locator('svg')).toHaveCSS('rotate', '180deg')
    await expect.poll(() => title.evaluate(element => element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight))).toBeGreaterThan(1.5)
    expect(await title.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const rowBounds = (await page.getByTestId(`${prefix}-detail-title-row`).boundingBox())!
    const buttonBounds = (await collapse.boundingBox())!
    expect(Math.abs(buttonBounds.y - rowBounds.y)).toBeLessThan(1)
    expect(buttonBounds.x + buttonBounds.width).toBeLessThanOrEqual(rowBounds.x + rowBounds.width + 1)
    expect(await metadata.innerText()).toBe(metadataBefore)
    await header.screenshot({ path: info.outputPath(`${prefix}-title-expanded.png`) })

    await collapse.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expectSingleLine(title)
    await toggle.press('Space')
    await expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await collapse.click()
    await expectSingleLine(title)
    expect(errors).toEqual([])
  })
}

test('title toggle follows available width and resets when the full title fits', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockDetail(page, 'MUSIC', '标题随可用空间收起，点击展开完整内容')
  await login(page, context, '/music/678')
  const title = page.getByTestId('music-detail-title')
  const toggle = page.getByTestId('music-detail-title-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.setViewportSize({ width: 1600, height: 960 })
  await expect(toggle).toHaveCount(0)
  await expectSingleLine(title)
  expect(await title.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expectSingleLine(title)
})

test('mobile actions dock to the visible footer, hide while reading, and return at the end', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockDetail(page, 'LITERATURE', '阅读与页脚', '<p>正文段落，保留足够的滚动空间。</p>'.repeat(70))
  await page.route('**/api/content/articles/678', route => fulfill(route, {
    ...article('LITERATURE', '阅读与页脚'), authorId: '43', author: { id: '43', displayName: 'Test author', avatarUrl: null },
    bodyHtml: '<p>正文段落，保留足够的滚动空间。</p>'.repeat(70),
    content: { kind: 'LITERATURE', wordCount: 2400, readingMinutes: 8, chapters: [1, 2].map(id => ({ id: String(id), title: `第 ${id} 章`, position: id - 1, wordCount: 1200, publishedAt: '2026-11-08T00:00:00Z' })) },
    downloads: { resources: [], ebookPolicy: 'ALLOW', ebookAllowed: true }
  }))
  await page.route('**/api/users/43', route => fulfill(route, { id: '43', nickname: 'Test author', role: 'USER', level: 1 }))
  await login(page, context, '/literature/678')
  const content = page.getByTestId('app-content')
  const dock = page.getByTestId('app-footer-dock')
  const footer = page.getByTestId('app-footer')
  const rail = page.getByTestId('article-action-rail')
  await expect(footer).toBeVisible()
  await expect(page.getByTestId('footer-actions').getByTestId('article-action-rail')).toHaveCount(1)
  await expect(rail).toBeVisible()
  await expect(rail.locator('button')).toHaveCount(6)
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
  const railBounds = (await rail.boundingBox())!
  const footerBounds = (await footer.boundingBox())!
  expect(Math.abs(railBounds.y + railBounds.height - footerBounds.y)).toBeLessThan(1)
  expect(footerBounds.y + footerBounds.height).toBeLessThanOrEqual(844)
  expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('mobile-footer-shown.png'), scale: 'css' })

  await content.evaluate(element => element.scrollTo({ top: 400, behavior: 'instant' }))
  await expect(dock).toHaveAttribute('data-hidden', 'true')
  await expect(dock).toHaveAttribute('inert', '')
  await expect.poll(async () => (await dock.boundingBox())!.y).toBeGreaterThanOrEqual(844)
  await page.screenshot({ path: info.outputPath('mobile-footer-hidden.png'), scale: 'css' })
  await content.evaluate(element => element.scrollTo({ top: 340, behavior: 'instant' }))
  await expect(dock).toHaveAttribute('data-hidden', 'false')

  await content.evaluate(element => element.scrollTo({ top: element.scrollHeight, behavior: 'instant' }))
  await expect(dock).toHaveAttribute('data-hidden', 'false')
  await expect(footer).toBeInViewport()
  await expect.poll(async () => {
    const bounds = (await dock.boundingBox())!
    return Math.abs(bounds.y + bounds.height - 844)
  }).toBeLessThan(1)
  await page.screenshot({ path: info.outputPath('mobile-footer-page-end.png'), scale: 'css' })
  await page.setViewportSize({ width: 1600, height: 960 })
  await expect(page.getByTestId('footer-actions').getByTestId('article-action-rail')).toHaveCount(0)
  await expect(rail).toHaveCSS('position', 'sticky')
  await expect(footer).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByTestId('footer-actions').getByTestId('article-action-rail')).toHaveCount(1)

  await content.evaluate(element => element.scrollTo({ top: 400, behavior: 'instant' }))
  await expect(dock).toHaveAttribute('data-hidden', 'false')
  await content.evaluate(element => element.scrollTo({ top: 450, behavior: 'instant' }))
  await expect(dock).toHaveAttribute('data-hidden', 'true')
  await page.keyboard.press('Tab')
  await expect(dock).toHaveAttribute('data-hidden', 'false')
  await page.setViewportSize({ width: 320, height: 700 })
  await expect.poll(() => rail.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dock.screenshot({ path: info.outputPath('mobile-footer-narrow.png'), scale: 'css' })
})

test('video with no body keeps tags without an empty description notice', async ({ page, context }) => {
  await mockDetail(page, 'VIDEO', '只有视频与标签的作品', '')
  await login(page, context, '/video/678')
  const description = page.getByTestId('video-detail-description')
  await expect(description.getByRole('link', { name: `浏览标签「${tag}」`, exact: true })).toBeVisible()
  await expect(description.getByTestId('article-rich-text-empty')).toHaveCount(0)
  await expect(description.getByTestId('article-rich-text')).toHaveCount(0)
})

async function canvasContainsThemePrimary(chart: Locator): Promise<boolean> {
  return chart.locator('canvas').first().evaluate(element => {
    const canvas = element as HTMLCanvasElement
    const probe = document.createElement('canvas').getContext('2d')!
    probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim()
    probe.fillRect(0, 0, 1, 1)
    const expected = probe.getImageData(0, 0, 1, 1).data
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset] === expected[0] && pixels[offset + 1] === expected[1] && pixels[offset + 2] === expected[2] && pixels[offset + 3] === 255) return true
    }
    return false
  })
}

test('creator analytics visualizes all work types and status with exact figures', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/content/creator/dashboard', route => fulfill(route, {
    statusCounts: { DRAFT: 3, IN_REVIEW: 2, REJECTED: 1, PUBLISHED: 15, ARCHIVED: 1 },
    publishedByType: { VIDEO: 5, MUSIC: 4, LITERATURE: 3, GALLERY: 2, GAME: 1 },
    totals: { totalViews: 12_450, totalLikes: 830, totalComments: 120, totalFavorites: 405, totalWorks: 22 },
    pendingItems: [], recentItems: [], generatedAt: '2026-11-08T00:00:00Z',
    topItems: [{ id: '678', type: 'VIDEO', status: 'PUBLISHED', title: 'Top video work', summary: '', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-08T00:00:00Z', views: 5400, likes: 300, comments: 50, favorites: 100, version: 1, revisionStatus: null }]
  }))
  await login(page, context, '/creator/data')
  const chart = page.getByTestId('creator-type-chart')
  await expect(chart).toBeVisible()
  for (const host of await page.getByTestId('material-chart').all()) await expect(host).toHaveAttribute('data-ready', 'true')
  await expect(chart.locator('canvas')).toBeVisible()
  await expect.poll(() => canvasContainsThemePrimary(chart)).toBe(true)
  for (const label of ['视频', '音乐', '文学', '图集', '游戏']) await expect(chart).toContainText(label)
  await chart.getByRole('button', { name: /文学/ }).focus()
  await expect(chart.getByRole('button', { name: /文学/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('creator-status-chart')).toContainText('审核中')
  await expect(page.getByTestId('creator-interaction-chart')).toContainText('405')
  expect(await page.getByTestId('creator-data-page').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.getByTestId('creator-overview-charts').screenshot({ path: info.outputPath('creator-charts.png') })
  await page.getByTestId('creator-interaction-chart').screenshot({ path: info.outputPath('creator-interactions.png') })
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await expect.poll(() => canvasContainsThemePrimary(chart)).toBe(true)
  for (const host of await page.getByTestId('material-chart').all()) await expect(host).toHaveAttribute('data-ready', 'true')
  await page.getByTestId('creator-overview-charts').screenshot({ path: info.outputPath('creator-charts-dark.png') })
  await page.evaluate(() => document.documentElement.style.setProperty('--md-sys-color-primary', '#008577'))
  await expect.poll(() => canvasContainsThemePrimary(chart)).toBe(true)
  expect(errors).toEqual([])
})
