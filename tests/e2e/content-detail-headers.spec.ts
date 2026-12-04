import { readFileSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'
import type { ApiContentArticleDetail, ApiMediaSource } from '../../app/features/content/api/content-article'
import type { ContentArticleType } from '../../app/features/content/model/content-article'
import type { ContentFeedPreview } from '../../app/features/content/model/content-feed'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const articleId = '984810'
const date = '2026-11-18T00:00:00Z'
const playback = readFileSync(new URL('../fixtures/media/playback-fixture.mp4', import.meta.url))
const sections = [
  { type: 'VIDEO', path: 'video', prefix: 'video-detail', preview: { kind: 'VIDEO', durationMs: 20_000 } },
  { type: 'MUSIC', path: 'music', prefix: 'music-detail', preview: { kind: 'MUSIC', artist: '晨光乐团', album: '远方来信', durationMs: 20_000 } },
  { type: 'GALLERY', path: 'gallery', prefix: 'gallery-detail', preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '16:9' } },
  { type: 'LITERATURE', path: 'literature', prefix: 'literature-detail', preview: { kind: 'LITERATURE', wordCount: 3600, readingMinutes: 9 } },
  { type: 'GAME', path: 'games', prefix: 'game-detail', preview: { kind: 'GAME', engine: 'Godot' } }
] satisfies Array<{ type: ContentArticleType; path: string; prefix: string; preview: ContentFeedPreview }>

function media(id: string, url: string, mimeType: string): ApiMediaSource {
  return { id, url, mimeType, byteSize: playback.length, durationMs: 10_000, width: 800, height: 450 }
}

const cover = media('984820', '/detail-header-cover.svg', 'image/svg+xml')

function content(type: ContentArticleType): ApiContentArticleDetail['content'] {
  switch (type) {
    case 'VIDEO': return {
      kind: 'VIDEO', episodes: [0, 1].map(position => ({
        id: String(984830 + position), title: `旅程 ${position + 1}`, position, poster: null,
        source: media(String(984840 + position), `/detail-header-media/episode-${position + 1}.mp4`, 'video/mp4'),
        subtitles: [{ id: String(984850 + position), position: 0, languageTag: 'zh-CN', label: '中文字幕', format: 'VTT', defaultSubtitle: true,
          source: media(String(984860 + position), '/detail-header-subtitles.vtt', 'text/vtt') }]
      }))
    }
    case 'MUSIC': return {
      kind: 'MUSIC', albumTitle: '远方来信', albumArtist: '晨光乐团', releaseDate: '2026-11-01',
      tracks: [0, 1].map(position => ({
        id: String(984870 + position), title: `晨光 ${position + 1}`, artist: '晨光乐团', position, discNumber: 1, trackNumber: position + 1,
        source: media(String(984880 + position), `/detail-header-media/track-${position + 1}.mp4`, 'audio/mp4'), cover: null,
        lyrics: [{ id: String(984890 + position), languageTag: 'zh-CN', format: 'PLAIN', contentText: '晨光照亮归途。', source: null, offsetMs: 0, defaultLyrics: true }]
      }))
    }
    case 'GALLERY': return {
      kind: 'GALLERY', layoutStyle: 'GRID', images: [0, 1].map(position => ({
        id: String(984900 + position), position, title: `晨光画作 ${position + 1}`, caption: '宁静的晨光', altText: `晨光画作 ${position + 1}`,
        source: { ...cover, id: String(984910 + position) }, thumbnail: null
      }))
    }
    case 'LITERATURE': return {
      kind: 'LITERATURE', wordCount: 3600, readingMinutes: 9,
      chapters: [0, 1].map(position => ({ id: String(984920 + position), title: `第 ${position + 1} 章：远方的朋友`, position, wordCount: 1800, publishedAt: date }))
    }
    case 'GAME': return {
      kind: 'GAME', developer: '星光工作室', engine: 'Godot', releaseDate: '2026-11-01',
      releases: [{ id: '984930', versionName: '1.4.0', releaseDate: '2026-11-18', notes: '', position: 0, packages: [],
        links: [{ id: '984940', label: '官方发布页', platform: 'WINDOWS', host: 'example.com', position: 0, url: null, extractionCode: null }] }]
    }
  }
}

function article(type: ContentArticleType): ApiContentArticleDetail {
  return {
    id: articleId, authorId: '42', type, status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL', slug: null,
    title: `【${type}】星光旅行：写给远方朋友的来信，记录一路同行的故事与温柔晨光`,
    summary: '一段关于友情与探索的旅程。', bodyHtml: '<p>与朋友一起寻找线索，探索沿途的风景。</p>',
    version: 1, publishedAt: date, updatedAt: date, tags: ['友情', '探索'], taxonomy: [], cover,
    author: { id: '42', displayName: '作品发布者', avatarUrl: null },
    stats: { views: 1280, likes: 36, comments: 0, favorites: 12 }, content: content(type)
  }
}

const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

async function openDetail(page: Page, section: typeof sections[number]) {
  const detail = article(section.type)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => fulfill(route, { items: [{ ...detail, preview: section.preview }], nextCursor: null, hasMore: false, size: 20 }))
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route(`**/api/content/articles/${articleId}`, route => fulfill(route, detail))
  await page.route(`**/api/interaction/articles/${articleId}/comments?**`, route => fulfill(route, { items: [], nextCursor: null, hasMore: false, size: 20 }))
  await page.route(`**/api/interaction/articles/${articleId}/status`, route => fulfill(route, { liked: false }))
  await page.route(`**/api/collections/articles/${articleId}/status`, route => fulfill(route, { collected: false }))
  await page.route(`**/api/recommendations/related/${articleId}?**`, route => fulfill(route, []))
  await page.route('**/api/content/video-episodes/*/danmaku**', route => fulfill(route, { items: [], hasMore: false, nextCursor: null }))
  await page.route('**/api/content/video-episodes/*/watching', route => fulfill(route, { watching: 0 }))
  await page.route('**/api/users/42', route => fulfill(route, { id: '42', nickname: '作品发布者', role: 'USER', level: 1 }))
  await page.route('**/detail-header-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#40545e"/><circle cx="600" cy="120" r="80" fill="#eddaa7"/></svg>' }))
  await page.route('**/detail-header-media/*.mp4', route => route.fulfill({ contentType: route.request().url().includes('/track-') ? 'audio/mp4' : 'video/mp4', body: playback }))
  await page.route('**/detail-header-subtitles.vtt', route => route.fulfill({ contentType: 'text/vtt', body: 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n晨光照亮归途。\n' }))
  await page.route('**/ws/**', route => route.abort())
  await page.routeWebSocket('**/ws/**', socket => socket.close())
  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator(`[data-nav-key="${section.path}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${section.path}"]`).click()
  }
  const link = section.type === 'GAME'
    ? page.getByTestId('game-showcase-title-link')
    : page.locator(`a[href="/${section.path}/${articleId}"]`).filter({ visible: true }).first()
  await link.click()
  await expect(page.getByTestId(`${section.prefix}-title`)).toHaveText(detail.title)
}

async function verifyResource(page: Page, type: ContentArticleType) {
  switch (type) {
    case 'VIDEO': {
      const episodes = page.getByTestId('video-episode-item').filter({ visible: true })
      await expect(episodes).toHaveCount(2)
      await expect(episodes.first()).toContainText('00:10')
      await episodes.nth(1).click()
      await expect(episodes.nth(1)).toHaveAttribute('aria-current', 'true')
      await expect(page.getByTestId('artplayer-host').locator('video')).toHaveAttribute('src', /episode-2\.mp4$/)
      break
    }
    case 'MUSIC':
      await expect(page.getByTestId('music-track-subtitle')).toContainText('晨光乐团 · 远方来信')
      await page.getByTestId('music-queue-toggle').click()
      await expect(page.getByTestId('music-track-queue').locator('md-list-item')).toHaveCount(2)
      await page.getByTestId('music-queue-item-1').click()
      await expect(page.getByTestId('music-current-title')).toHaveText('晨光 2')
      break
    case 'GALLERY':
      await expect(page.getByTestId('gallery-detail-image')).toHaveCount(2)
      await expect(page.getByTestId('gallery-detail-image').first().locator('img')).toHaveJSProperty('naturalWidth', 800)
      await expect(page.getByTestId('gallery-detail-image').first().getByTestId('gallery-image-skeleton')).toHaveCount(0)
      await page.getByTestId('gallery-detail-image').first().click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      break
    case 'LITERATURE':
      await expect(page.getByTestId('literature-reading-metric-words')).toContainText('3,600 字')
      await page.getByTestId('literature-browse-contents').click()
      await expect(page.getByTestId('literature-toc-section')).toHaveAttribute('aria-hidden', 'false')
      await expect(page.getByTestId('literature-start-reading')).toHaveAttribute('href', `/literature/${articleId}/chapters/984920`)
      await page.getByTestId('literature-browse-contents').click()
      break
    case 'GAME':
      await expect(page.getByTestId('game-detail-hero-info')).toContainText('Godot')
      await expect(page.getByTestId('game-detail-hero-info')).toContainText('Windows')
      await page.getByTestId('game-detail-cover-expand').click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      break
  }
}

for (const section of sections) {
  test(`${section.type} keeps four base header fields while preserving its resource display`, async ({ page }, info) => {
    test.setTimeout(60_000)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await openDetail(page, section)
    const metadata = page.getByTestId(`${section.prefix}-metadata`)
    const title = page.getByTestId(`${section.prefix}-title`)
    await verifyResource(page, section.type)
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
        await page.setViewportSize({ width, height: 1000 })
        await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
        await expect(metadata.locator(':scope > *')).toHaveText([section.type, '2026/11/18', '1280', '36'])
        expect(await metadata.evaluate(element => Array.from(element.children).every(child => {
          const bounds = child.getBoundingClientRect()
          const container = element.getBoundingClientRect()
          return bounds.left >= container.left - 1 && bounds.right <= container.right + 1
        }))).toBe(true)
        expect(await page.getByTestId(`${section.prefix}-page`).evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        const toggle = page.getByTestId(`${section.prefix}-title-toggle`)
        if (await toggle.isVisible()) {
          await toggle.click()
          await expect(toggle).toHaveAttribute('aria-expanded', 'true')
          await expect(title).not.toHaveClass(/truncate/)
          await toggle.click()
          await expect(title).toHaveClass(/truncate/)
        }
        await page.screenshot({ path: info.outputPath(`header-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
      }
    }
    expect(errors).toEqual([])
  })
}
