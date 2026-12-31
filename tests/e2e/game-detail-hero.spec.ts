import { readFileSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'
import type { ApiContentArticleDetail } from '../../app/features/content/api/article'
import { apiProblem } from '../fixtures/api-problem'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

const trailerFixture = readFileSync(new URL('../fixtures/media/playback-fixture.mp4', import.meta.url))

test.use({ locale: 'zh-CN' })
const articleId = '984710'
const date = '2026-11-18T00:00:00Z'
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

function article(): ApiContentArticleDetail {
  const cover = { id: '984720', url: '/game-authored-cover.svg', mimeType: 'image/svg+xml', byteSize: 5772, durationMs: null, width: 1600, height: 900 }
  return {
    id: articleId, authorId: '42', type: 'GAME', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL',
    title: '星光旅行：与远方的朋友同行', summary: '一段关于友情与探索的冒险。',
    bodyHtml: '<p>在宁静的小镇中寻找线索，与朋友一起开启新的旅程。</p>', version: 1,
    publishedAt: date, updatedAt: date, tags: ['冒险', '剧情'], taxonomy: [], cover,
    author: { id: '42', displayName: '游戏发布者', avatarUrl: null },
    stats: { views: 1280, likes: 36, comments: 0, favorites: 12 },
    content: {
      kind: 'GAME', developer: '星光工作室', engine: 'Godot', releaseDate: '2026-11-01',
      media: [],
      releases: [{
        id: '984730', versionName: '1.4.0', releaseDate: '2026-11-18', notes: '', position: 0, packages: [],
        links: [{ id: '984731', label: '官方发布页', platform: 'WINDOWS', host: 'example.com', position: 0, url: null, extractionCode: null }]
      }]
    }
  }
}

async function mockGame(page: Page, detail = article(), options: { gate?: Promise<void>, failCover?: () => boolean, size?: [number, number] } = {}) {
  let promotionRequests = 0
  await mockAuthenticatedBackground(page)
  await page.route('**/api/v1/me/profile', route => route.fulfill({
    status: 401,
    contentType: 'application/problem+json',
    json: apiProblem(401, 'api.authentication_required')
  }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => fulfill(route, { items: [{ ...detail, preview: { kind: 'GAME', engine: 'Godot' } }], nextCursor: null, hasMore: false, size: 20 }))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route(`**/api/v1/content/articles/${articleId}`, async (route) => { await options.gate; await fulfill(route, detail) })
  await page.route(`**/api/v1/interaction/articles/${articleId}/comments?**`, route => fulfill(route, { items: [], nextCursor: null, hasMore: false, size: 20 }))
  await page.route(`**/api/v1/interaction/articles/${articleId}/status`, route => fulfill(route, { liked: false }))
  await page.route(`**/api/v1/collections/articles/${articleId}/status`, route => fulfill(route, { collected: false }))
  await page.route(`**/api/v1/recommendations/related/${articleId}?**`, route => fulfill(route, []))
  await page.route('**/showcase-shot-*.svg', (route) => {
    promotionRequests++
    const label = route.request().url().includes('shot-1') ? 'SHOT-1' : 'SHOT-2'
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="100%" height="100%" fill="#263849"/><text x="10%" y="50%" fill="#a8e6cf" font-size="64">${label}</text></svg>`
    })
  })
  await page.route('**/showcase-trailer.mp4', (route) => {
    promotionRequests++
    return route.fulfill({ status: 200, contentType: 'video/mp4', body: trailerFixture })
  })
  await page.route('**/game-authored-cover.svg', (route) => {
    if (options.failCover?.()) return route.fulfill({ status: 404, body: '' })
    const [width, height] = options.size ?? [1600, 900]
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#40545e"/><circle cx="75%" cy="25%" r="15%" fill="#eddaa7"/><text x="10%" y="40%" fill="white" font-size="48">STARLIGHT</text></svg>` })
  })
  return () => promotionRequests
}

async function openGame(page: Page) {
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="games"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="games"]').click()
  }
  await page.getByTestId('game-showcase-cover-link').click()
  await expect(page).toHaveURL(new RegExp(`/games/${articleId}$`))
}

test('single-cover games render a clean hero without filmstrip controls while multi-media games render the showcase filmstrip', async ({ page }) => {
  await mockGame(page)
  await openGame(page)
  await expect(page.getByTestId('game-detail-cover')).toHaveAttribute('src', '/game-authored-cover.svg')
  await expect(page.getByTestId('game-detail-cover')).toHaveJSProperty('naturalWidth', 1600)
  await expect(page.getByTestId('game-showcase-filmstrip')).toHaveCount(0)
  await expect(page.getByTestId('game-detail-hero').locator('video')).toHaveCount(0)
  await expect(page.getByTestId('game-detail-hero').getByRole('button')).toHaveCount(1)
  await expect(page.getByTestId('game-detail-hero-info')).toContainText('Godot')
  await expect(page.getByTestId('game-detail-header')).not.toContainText('Godot')
})

test('multi-modal showcase orders trailers first, includes the authored cover once, keeps screenshots stationary and links to lightbox', async ({ page }) => {
  const detail = article()
  if (detail.content.kind !== 'GAME') throw new Error('Expected game fixture')
  const cover = detail.cover!
  detail.content.media = [
    { position: 0, label: '实机战斗画面', source: { ...cover, id: '984722', url: '/showcase-shot-1.svg', mimeType: 'image/svg+xml' } },
    { position: 1, label: '首发试玩宣传片', source: { ...cover, id: '984721', url: '/showcase-trailer.mp4', mimeType: 'video/mp4', durationMs: 18000 } },
    { position: 2, label: '探索地图画面', source: { ...cover, id: '984723', url: '/showcase-shot-2.svg', mimeType: 'image/svg+xml' } }
  ]
  await mockGame(page, detail)
  await openGame(page)

  // 视频排最前，随后是投稿封面与两张实机截图，共 4 项
  const filmstrip = page.getByTestId('game-showcase-filmstrip')
  await expect(filmstrip).toBeVisible()
  await expect(filmstrip.getByRole('tab')).toHaveCount(4)
  await expect(page.getByTestId('game-showcase-counter')).toHaveText('1 / 4')
  await expect(page.getByTestId('game-showcase-video-stage')).toBeVisible()

  // 切换到第 2 项（投稿主封面），视频舞台卸载暂停，展示主封面图片
  await page.getByTestId('game-showcase-thumb-1').click()
  await expect(page.getByTestId('game-showcase-video-stage')).toHaveCount(0)
  await expect(page.getByTestId('game-detail-cover')).toHaveAttribute('src', '/game-authored-cover.svg')
  await expect(page.getByTestId('game-showcase-counter')).toHaveText('2 / 4')

  // 切换到第 3 项（实机截图），显示说明胶囊，等待后静止不自动乱跳
  await page.getByTestId('game-showcase-thumb-2').click()
  await expect(page.getByTestId('game-detail-cover')).toHaveAttribute('src', '/showcase-shot-1.svg')
  await expect(page.getByTestId('game-showcase-caption')).toHaveText('实机战斗画面')
  await page.waitForTimeout(600)
  await expect(page.getByTestId('game-showcase-counter')).toHaveText('3 / 4')

  // 点击截图打开全屏灯箱，包含封面 + 2 张截图共 3 张图片且定位在第 2 张
  await page.getByTestId('game-detail-cover').click()
  const lightbox = page.getByTestId('game-detail-cover-preview')
  await expect(lightbox).toBeVisible()
  await expect(lightbox.getByTestId('image-lightbox-toggle')).toContainText('2 / 3')
  await page.keyboard.press('Escape')
  await expect(lightbox).toHaveCount(0)
})

test('cover and information share one responsive contour with matching loading geometry', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  const widths = info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]
  const skeleton = new Map<number, { frame: number, card: number }>()
  await mockGame(page, article(), { gate })
  try {
    await openGame(page)
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await expect(page.getByTestId('game-detail-cover-skeleton')).toBeVisible()
      skeleton.set(width, { frame: (await page.getByTestId('game-detail-cover-skeleton').boundingBox())!.height, card: (await page.getByTestId('game-detail-hero').boundingBox())!.height })
    }
  } finally { release() }
  await expect(page.getByTestId('game-detail-cover')).toHaveJSProperty('naturalWidth', 1600)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate((element) => { element.scrollTop = 0 })
      const card = (await page.getByTestId('game-detail-hero').boundingBox())!
      const frame = (await page.getByTestId('game-detail-cover-frame').boundingBox())!
      const facts = (await page.getByTestId('game-detail-info').boundingBox())!
      const main = (await page.getByTestId('game-detail-main').boundingBox())!
      expect(card.x).toBeCloseTo(main.x, 0)
      expect(card.width).toBeCloseTo(main.width, 0)
      expect(card.height).toBeCloseTo(skeleton.get(width)!.card, 0)
      expect(frame.height).toBeCloseTo(skeleton.get(width)!.frame, 0)
      expect(facts.y).toBeGreaterThanOrEqual(frame.y + frame.height)
      expect(facts.y + facts.height).toBeLessThanOrEqual(card.y + card.height)
      await expect(page.getByTestId('game-detail-hero-info')).toHaveCSS('border-top-left-radius', '0px')
      await expect(page.getByTestId('game-detail-cover')).toHaveCSS('border-bottom-left-radius', '0px')
      expect(await page.getByTestId('game-detail-info').getByTestId('game-detail-releaseDate').locator('dd span').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      expect(await page.getByTestId('game-detail-page').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`single-cover-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
})

test('the full-cover dialog preserves image proportions, keyboard access and focus', async ({ page }) => {
  const detail = article()
  detail.title = '小呆的白日梦'
  await mockGame(page, detail, { size: [204, 192] })
  await openGame(page)
  const frame = page.getByTestId('game-detail-cover-frame')
  await expect(page.getByTestId('game-detail-cover')).toHaveJSProperty('naturalWidth', 204)
  await page.getByTestId('game-detail-hero-info').click()
  await expect(page.getByTestId('game-detail-cover-preview')).toHaveCount(0)
  await frame.focus()
  await page.keyboard.press('Enter')
  const preview = page.getByTestId('game-detail-cover-preview')
  await expect(preview).toHaveAccessibleName(detail.title)
  expect(await preview.evaluate(element => element.matches(':modal'))).toBe(true)
  const image = preview.getByRole('img')
  await expect(image).toHaveJSProperty('naturalWidth', 204)
  const bounds = (await image.boundingBox())!
  expect(bounds.height / bounds.width).toBeCloseTo(192 / 204)
  await page.keyboard.press('Escape')
  await expect(frame).toBeFocused()
  await page.getByTestId('game-detail-cover-expand').click()
  await expect(preview).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('game-detail-cover-expand')).toBeFocused()
  await page.getByTestId('article-action-rail').filter({ visible: true }).getByRole('button', { name: '下载', exact: true }).click()
  await expect(page.getByTestId('content-download-dialog')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('content-download-dialog')).toBeHidden()
})

test('failed cover loading retains the game information and retries the same image', async ({ page }) => {
  let failed = true
  await mockGame(page, article(), { failCover: () => failed })
  await openGame(page)
  await expect(page.getByTestId('game-detail-cover-retry')).toBeVisible()
  await expect(page.getByTestId('game-detail-hero-info')).toContainText('Godot')
  failed = false
  await page.getByTestId('game-detail-cover-retry').click()
  await expect(page.getByTestId('game-detail-cover')).toHaveJSProperty('naturalWidth', 1600)
  await expect(page.getByTestId('game-detail-cover-retry')).toHaveCount(0)
})

test('missing authored covers retain information in the hero without an empty picture', async ({ page }) => {
  const detail = article()
  detail.cover = null
  const requests = await mockGame(page, detail)
  await openGame(page)
  await expect(page.getByTestId('game-detail-hero-info')).toContainText('Godot')
  await expect(page.getByTestId('game-detail-cover-frame')).toHaveCount(0)
  await expect(page.getByTestId('game-detail-cover-skeleton')).toHaveCount(0)
  await expect(page.getByTestId('game-detail-header')).not.toContainText('Godot')
  await expect(page.getByTestId('game-detail-info')).toHaveCount(1)
  expect(requests()).toBe(0)
})

test('sparse game information stays compact and left aligned instead of stretching across the card', async ({ page }, info) => {
  const detail = article()
  if (detail.content.kind !== 'GAME') throw new Error('Expected a game fixture')
  detail.content.releases = []
  detail.content.releaseDate = null
  detail.content.developer = 'futzi01'
  detail.content.engine = 'Adobe Flash'
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockGame(page, detail)
  await openGame(page)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      const facts = page.getByTestId('game-detail-info')
      await expect(facts.locator('dt')).toHaveCount(2)
      const developer = (await facts.getByTestId('game-detail-developer').boundingBox())!
      const engine = (await facts.getByTestId('game-detail-engine').boundingBox())!
      expect(engine.y).toBeCloseTo(developer.y, 0)
      expect(engine.x - developer.x - developer.width).toBeCloseTo(16, 0)
      expect(developer.width).toBeLessThan((await facts.boundingBox())!.width / 2)
      await page.screenshot({ path: info.outputPath(`sparse-info-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
})

test('three-field game information distributes evenly across the continuous plaque without leaving a blank right half', async ({ page }, info) => {
  const detail = article()
  if (detail.content.kind !== 'GAME') throw new Error('Expected a game fixture')
  detail.title = '【25.7.21/生/Win/平台】拉娜·内达 Rana Neida'
  detail.content.releaseDate = null
  detail.content.developer = 'Bit Assembly'
  detail.content.engine = 'Godot'
  detail.content.releases = [{
    id: '984730', versionName: '', releaseDate: null, notes: '', position: 0, packages: [],
    links: [{ id: '984731', label: '官方发布页', platform: 'WINDOWS', host: 'example.com', position: 0, url: null, extractionCode: null }]
  }]
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockGame(page, detail)
  await openGame(page)
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412] : [1920, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      const plaque = (await page.getByTestId('game-detail-info').boundingBox())!
      const frame = (await page.getByTestId('game-detail-cover-frame').boundingBox())!
      const engine = (await page.getByTestId('game-detail-engine').boundingBox())!
      expect(plaque.width).toBeCloseTo(frame.width, 0)
      if (!info.project.name.includes('mobile')) {
        expect(engine.x + engine.width).toBeGreaterThan(plaque.x + plaque.width * 0.85)
      }
      await page.screenshot({ path: info.outputPath(`three-field-plaque-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
})

test('inline rich-text screenshots in the game introduction open in the shared lightbox', async ({ page }, info) => {
  const detail = article()
  detail.bodyHtml = '<p>操作说明：方向键移动，空格跳跃。</p><h3>游戏截图：</h3><p><img src="/api/v1/media/988001/content" alt="小呆的白日梦 · 关卡一"></p><p><img src="/api/v1/media/988002/content" alt="小呆的白日梦 · 关卡二"></p>'
  await page.route('**/api/v1/media/988001/content', route => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==', 'base64')
  }))
  await page.route('**/api/v1/media/988002/content', route => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==', 'base64')
  }))
  await mockGame(page, detail)
  await openGame(page)

  const bodyImages = page.getByTestId('game-description-surface').locator('img')
  await expect(bodyImages).toHaveCount(2)
  await expect(bodyImages.first()).toHaveCSS('cursor', 'zoom-in')
  await bodyImages.first().click()

  const lightbox = page.getByTestId('rich-text-image-lightbox')
  await expect(lightbox).toBeVisible()
  await expect(lightbox.locator('.image-lightbox__image')).toHaveAttribute('src', '/api/v1/media/988001/content')
  await expect(lightbox.getByTestId('image-lightbox-toggle')).toContainText('1 / 2')

  await lightbox.getByRole('button', { name: '下一张', exact: true }).click()
  await expect(lightbox.locator('.image-lightbox__image')).toHaveAttribute('src', '/api/v1/media/988002/content')
  await expect(lightbox.getByTestId('image-lightbox-toggle')).toContainText('2 / 2')

  if (!info.project.name.includes('mobile')) {
    await lightbox.getByTestId('image-lightbox-toggle').click()
    await page.screenshot({ path: info.outputPath('rich-text-screenshot-lightbox.png'), scale: 'css', animations: 'disabled' })
    await page.keyboard.press('Escape')
  }

  await page.keyboard.press('Escape')
  await expect(lightbox).toHaveCount(0)
})
