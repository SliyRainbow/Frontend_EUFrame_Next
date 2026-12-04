import { expect, test, type Page, type Route } from '@playwright/test'
import type { ApiContentArticleDetail } from '../../app/features/content/api/content-article'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })
const articleId = '989100'
const date = '2026-11-20T00:00:00Z'
/** Generates a valid 2-second 8kHz mono PCM WAV buffer so headless Chromium plays real audio. */
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
function silentWavBuffer(seconds = 2): Buffer {
  const sampleRate = 8000
  const dataSize = sampleRate * seconds
  const buffer = Buffer.alloc(44 + dataSize, 128)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate, 28)
  buffer.writeUInt16LE(1, 32)
  buffer.writeUInt16LE(8, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  return buffer
}

function musicArticle(withLyrics: boolean): ApiContentArticleDetail {
  const cover = { id: '989101', url: '/music-album-cover.svg', mimeType: 'image/svg+xml', byteSize: 900, durationMs: null, width: 1000, height: 1000 }
  return {
    id: articleId,
    authorId: '42',
    type: 'MUSIC',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    rating: 'GENERAL',
    slug: 'moonlight-sonata-mlp',
    title: '月下序曲：星夜回响',
    summary: '献给夜空的交响诗与双曲目特辑。',
    bodyHtml: '<p>收录管弦主旋律与钢琴独奏伴奏两首曲目。</p>',
    version: 1,
    publishedAt: date,
    updatedAt: date,
    tags: ['交响', '原创音乐'],
    taxonomy: [],
    cover,
    author: { id: '42', displayName: '星夜乐团', avatarUrl: null },
    stats: { views: 2480, likes: 128, comments: 0, favorites: 64 },
    content: {
      kind: 'MUSIC',
      albumTitle: '夜之章 Original Soundtrack',
      albumArtist: '星夜乐团',
      releaseDate: '2026-11-20',
      tracks: [
        {
          id: '989201',
          discNumber: 1,
          trackNumber: 1,
          position: 0,
          title: '第一乐章：银色月湾',
          artist: '星夜乐团',
          cover: null,
          source: { id: '989301', url: '/mock-track-1.mp3', mimeType: 'audio/mpeg', byteSize: 1024, durationMs: 195_000, width: null, height: null },
          lyrics: withLyrics
            ? [{
                id: '989401',
                languageTag: 'zh-CN',
                format: 'LRC',
                contentText: '[00:00.00]银色月光洒满宁静的港湾\n[00:04.00]晚风轻拂过古老的钟楼与星群\n[00:08.00]在梦境交汇处听见熟悉的旋律\n[00:12.00]与远道而来的旅人共谱夜曲\n[00:16.00]直到第一缕晨星点亮天际',
                source: null,
                offsetMs: 0,
                defaultLyrics: true
              }]
            : []
        },
        {
          id: '989202',
          discNumber: 1,
          trackNumber: 2,
          position: 1,
          title: '第二乐章：破晓微光（伴奏版）',
          artist: '星夜乐团',
          cover: null,
          source: { id: '989302', url: '/mock-track-2.mp3', mimeType: 'audio/mpeg', byteSize: 1024, durationMs: 162_000, width: null, height: null },
          lyrics: []
        }
      ]
    }
  }
}

async function openMusicDetail(page: Page, withLyrics: boolean) {
  const detail = musicArticle(withLyrics)
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => fulfill(route, {
    items: [{ ...detail, coverUrl: detail.cover?.url, preview: { kind: 'MUSIC', artist: '星夜乐团', album: '夜之章', durationMs: 195_000 } }],
    nextCursor: null,
    hasMore: false,
    size: 12
  }))
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route(`**/api/content/articles/${articleId}`, route => fulfill(route, detail))
  await page.route(`**/api/interaction/articles/${articleId}/comments?**`, route => fulfill(route, { items: [], nextCursor: null, hasMore: false, size: 20 }))
  await page.route(`**/api/interaction/articles/${articleId}/status`, route => fulfill(route, { liked: false }))
  await page.route(`**/api/collections/articles/${articleId}/status`, route => fulfill(route, { collected: false }))
  await page.route(`**/api/recommendations/related/${articleId}?**`, route => fulfill(route, []))
  await page.route('**/api/users/42', route => fulfill(route, { id: '42', nickname: '星夜乐团', role: 'USER', level: 2 }))
  await page.route('**/music-album-cover.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b2667"/><stop offset="100%" stop-color="#bc78ec"/></linearGradient></defs><rect width="1000" height="1000" fill="url(#g)"/><circle cx="680" cy="280" r="140" fill="#fceabb"/><text x="90" y="840" fill="#ffffff" font-size="68" font-weight="bold">MOONLIGHT</text></svg>'
  }))
  await page.route('**/mock-track-1.lrc', route => route.fulfill({
    contentType: 'text/plain; charset=utf-8',
    body: '[00:00.00]银色月光洒满宁静的港湾\n[00:04.00]晚风轻拂过古老的钟楼与星群\n[00:08.00]在梦境交汇处听见熟悉的旋律\n[00:12.00]与远道而来的旅人共谱夜曲\n[00:16.00]直到第一缕晨星点亮天际'
  }))
  await page.route('**/mock-track-*.mp3', route => route.fulfill({ contentType: 'audio/wav', body: silentWavBuffer(3) }))

  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="music"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="music"]').click()
  }
  await page.locator(`a[href="/music/${articleId}"]`).filter({ visible: true }).first().click()
  await expect(page.getByTestId('music-player')).toBeVisible()
}

test('music player keeps desktop volume slider visible without lyrics and renders spacious lyrics and immersive queue', async ({ page }, info) => {
  const isMobile = info.project.name.includes('mobile')
  const hydrationWarnings: string[] = []
  page.on('console', msg => {
    const text = msg.text()
    if (text.includes('Hydration') && text.includes('mismatch')) hydrationWarnings.push(text)
  })
  await page.addInitScript(() => {
    localStorage.setItem('euframe-music-prefs', JSON.stringify({ volume: 0.64, muted: false, repeat: 'one' }))
  })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 960 })

  await openMusicDetail(page, false)
  expect(hydrationWarnings).toEqual([])
  if (!isMobile) {
    await expect(page.getByTestId('music-volume')).toBeVisible()
  }
  await page.screenshot({ path: info.outputPath('music-player-no-lyrics-light.png'), scale: 'css', animations: 'disabled' })

  await openMusicDetail(page, true)
  await expect(page.getByTestId('music-lyrics-scroller')).toBeVisible()
  await page.getByTestId('music-queue-toggle').click()
  await expect(page.getByTestId('music-track-queue')).toBeVisible()
  await page.screenshot({ path: info.outputPath('music-player-lyrics-light.png'), scale: 'css', animations: 'disabled' })

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: info.outputPath('music-player-lyrics-dark.png'), scale: 'css', animations: 'disabled' })

  await page.getByTestId('music-play-toggle').click()
  await page.getByTestId('music-player-expand').click()
  const overlay = page.getByTestId('music-immersive-overlay')
  await expect(overlay).toBeVisible()
  await expect(overlay.getByTestId('music-immersive-author')).toContainText('星夜乐团')

  if (isMobile) {
    await expect(overlay.getByTestId('music-immersive-title')).toBeVisible()
    await expect(overlay.getByTestId('music-lyrics-scroller')).toBeHidden()
    await overlay.getByTestId('music-immersive-tab-lyrics').click()
    await expect(overlay.getByTestId('music-lyrics-scroller')).toBeVisible()
  }
  const hasHorizontalOverflow = await overlay.evaluate(el => el.scrollWidth > el.clientWidth + 1)
  expect(hasHorizontalOverflow).toBe(false)

  await overlay.getByTestId('music-immersive-queue-toggle').click()
  await expect(overlay.getByTestId('music-immersive-queue')).toBeVisible()
  await page.screenshot({ path: info.outputPath('music-immersive-queue-dark.png'), scale: 'css', animations: 'disabled' })
})
