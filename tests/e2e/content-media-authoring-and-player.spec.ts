import { expect, test, type Route } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { apiProblem } from '../fixtures/api-problem'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import type { ContentArticleWriteRequest } from '../../app/features/content/model/draft'
import type { MediaAssetSummary } from '../../app/features/media/model/asset'

test.use({ locale: 'zh-CN' })

const albumCoverSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#4338ca"/></linearGradient></defs><rect width="600" height="600" fill="url(#g1)"/><circle cx="300" cy="300" r="150" fill="#818cf8" opacity="0.35"/><text x="300" y="315" text-anchor="middle" fill="#ffffff" font-size="38" font-family="sans-serif">ALBUM COVER</text></svg>'
const singleCoverSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#064e3b"/><stop offset="100%" stop-color="#0d9488"/></linearGradient></defs><rect width="600" height="600" fill="url(#g2)"/><rect x="140" y="140" width="320" height="320" rx="36" fill="#2dd4bf" opacity="0.3"/><text x="300" y="315" text-anchor="middle" fill="#ffffff" font-size="38" font-family="sans-serif">TRACK 2 ART</text></svg>'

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

test('creator video multi-language subtitles editor and music direct-upload lyrics editor work cleanly', async ({ page, context }, testInfo) => {
  await mockAuthenticatedBackground(context)
  const profile = { id: '42', username: 'media-creator', nickname: '字幕与音乐创作者', role: 'USER', level: 4, experience: 320 }
  const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

  const assets: MediaAssetSummary[] = [
    {
      id: '901', kind: 'VIDEO', mimeType: 'video/mp4', originalFilename: 'MLP_EP01_1080p.mp4',
      byteSize: 85 * 1024 * 1024, width: 1920, height: 1080, durationMs: 1320000, status: 'READY',
      createdAt: '2026-12-01T00:00:00Z', previewable: false
    },
    {
      id: '902', kind: 'SUBTITLE', mimeType: 'text/plain', originalFilename: 'MLP_EP01.zh-CN.ass',
      byteSize: 48 * 1024, width: null, height: null, durationMs: null, status: 'READY',
      createdAt: '2026-12-01T00:00:00Z', previewable: false
    },
    {
      id: '903', kind: 'SUBTITLE', mimeType: 'text/vtt', originalFilename: 'MLP_EP01.en.vtt',
      byteSize: 32 * 1024, width: null, height: null, durationMs: null, status: 'READY',
      createdAt: '2026-12-01T00:00:00Z', previewable: false
    },
    {
      id: '911', kind: 'AUDIO', mimeType: 'audio/flac', originalFilename: '01_Code_Phantom.flac',
      byteSize: 34 * 1024 * 1024, width: null, height: null, durationMs: 225000, status: 'READY',
      createdAt: '2026-12-01T00:00:00Z', previewable: false
    },
    {
      id: '912', kind: 'LYRICS', mimeType: 'text/plain', originalFilename: '01_Code_Phantom.lrc',
      byteSize: 4096, width: null, height: null, durationMs: null, status: 'READY',
      createdAt: '2026-12-01T00:00:00Z', previewable: false
    }
  ]

  const videoArticle = {
    id: '890', authorId: '42', type: 'VIDEO', status: 'DRAFT', visibility: 'PUBLIC',
    title: '小马宝莉同人动画剧场：双语字幕版', summary: '附简体中文特效 ASS 与纯英文 WebVTT 双轨字幕。',
    bodyHtml: '<p>支持播放器右上角齿轮切换中英字幕。</p>', rating: 'GENERAL', version: 1,
    tags: ['同人动画', '多语字幕'], taxonomy: [], cover: null,
    content: {
      kind: 'VIDEO',
      episodes: [{
        id: '11', title: '第 1 话 星夜启程', position: 0,
        source: { id: '901', mimeType: 'video/mp4' }, poster: null,
        subtitles: [
          { id: '21', languageTag: 'zh-CN', label: '简体中文（特效）', format: 'ASS', defaultSubtitle: true, position: 0, source: { id: '902', mimeType: 'text/plain' } },
          { id: '22', languageTag: 'en', label: 'English', format: 'VTT', defaultSubtitle: false, position: 1, source: { id: '903', mimeType: 'text/vtt' } }
        ]
      }]
    },
    downloads: { resources: [], ebookPolicy: 'ALLOW', ebookAllowed: true }
  }

  const musicArticle = {
    id: '891', authorId: '42', type: 'MUSIC', status: 'DRAFT', visibility: 'PUBLIC',
    title: 'Destabilize EP', summary: '同人摇滚电子迷你专辑。',
    bodyHtml: '<p>收录主打单曲及时间轴校准歌词。</p>', rating: 'TEEN', version: 1,
    tags: ['同人音乐', '摇滚'], taxonomy: [], cover: null,
    content: {
      kind: 'MUSIC', albumTitle: 'Destabilize', albumArtist: 'PrinceWhateverer', releaseDate: '2026-07-19',
      tracks: [{
        id: '31', title: 'Code Phantom (feat. Blackened Blue)', artist: 'PrinceWhateverer / Blackened Blue',
        discNumber: 1, trackNumber: 1, position: 0,
        source: { id: '911', mimeType: 'audio/flac' }, cover: null,
        lyrics: [{ id: '41', languageTag: 'en', format: 'LRC', contentText: null, source: { id: '912', mimeType: 'text/plain' }, offsetMs: 200, defaultLyrics: true }]
      }]
    },
    downloads: { resources: [], ebookPolicy: 'ALLOW', ebookAllowed: true }
  }

  let signedIn = false
  await context.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/me/profile', route => signedIn
    ? fulfill(route, profile)
    : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await page.route('**/api/v1/content/articles/890/edit', route => fulfill(route, { article: videoArticle, rejectionReason: null, revision: null }))
  await page.route('**/api/v1/content/articles/891/edit', route => fulfill(route, { article: musicArticle, rejectionReason: null, revision: null }))
  await page.route('**/api/v1/content/articles?**', route => fulfill(route, { items: [], total: 0, page: 1, size: 20 }))
  await page.route('**/api/v1/content/taxonomy?**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/media/lookup?**', (route) => {
    const ids = new URL(route.request().url()).searchParams.get('ids')!.split(',')
    return fulfill(route, assets.filter(asset => ids.includes(asset.id)))
  })

  let savedVideoPayload: ContentArticleWriteRequest | undefined
  await page.route('**/api/v1/content/articles/890', async (route) => {
    savedVideoPayload = route.request().postDataJSON()
    videoArticle.version++
    await fulfill(route, { articleId: videoArticle.id, version: videoArticle.version })
  })

  await gotoWithLoginDialog(page, '/creator/890')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('media-creator')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  const subtitlesSection = page.getByTestId('video-subtitles-section-0')
  await expect(subtitlesSection).toBeVisible()
  await expect(page.getByTestId('video-subtitle-format-0-0')).toHaveText('ASS')
  await expect(page.getByTestId('video-subtitle-format-0-1')).toHaveText('VTT')
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 8000 })

  await subtitlesSection.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await subtitlesSection.screenshot({ path: testInfo.outputPath(`creator-video-subtitles-${testInfo.project.name}.png`) })

  // 切换第 2 条英文字幕为默认开启并保存，校验后端载荷
  await page.getByTestId('video-subtitle-default-0-1').click()
  await page.getByTestId('editor-save').click()
  await expect.poll(() => savedVideoPayload?.video?.episodes[0]?.subtitles[1]?.defaultSubtitle).toBe(true)
  expect(savedVideoPayload?.video?.episodes[0]?.subtitles[0]?.defaultSubtitle).toBe(false)
  await expect(page.getByTestId('editor-save')).toBeEnabled()
  await expect(page.getByTestId('editor-dirty-state')).toHaveText(/All changes saved|所有更改已保存/)

  // 通过客户端路由进入音乐投稿编辑器，避免 SSR 越过浏览器路由拦截
  await page.evaluate(async () => {
    await (window as unknown as { useNuxtApp: () => { $router: { push: (path: string) => Promise<void> } } }).useNuxtApp().$router.push('/creator/891')
  })
  const lyricsDetails = page.getByTestId('music-lyrics-details-0')
  await expect(lyricsDetails).toBeVisible()
  await expect(page.getByTestId('music-lyrics-badge-0')).toHaveText('LRC · +200ms')
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 8000 })
  await lyricsDetails.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await lyricsDetails.screenshot({ path: testInfo.outputPath(`creator-music-lyrics-${testInfo.project.name}.png`) })
})

test('music detail player displays inline release date and switches per-track cover and artist cleanly', async ({ page }, testInfo) => {
  const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

  await page.route('**/api/v1/content/articles/950', route => fulfill(route, {
    id: '950', authorId: '7', type: 'MUSIC', status: 'PUBLISHED', visibility: 'PUBLIC',
    title: '星夜巡礼合辑', summary: '社区音乐人联合创作专辑', bodyHtml: '<p>收录多首同人单曲。</p>',
    rating: 'GENERAL', publishedAt: '2026-11-18T10:00:00Z', updatedAt: '2026-11-18T10:00:00Z', version: 1,
    tags: ['合辑', '电子'], taxonomy: [],
    cover: { id: '701', url: '/api/v1/media/701/content', mimeType: 'image/svg+xml', byteSize: 1024, width: 600, height: 600, durationMs: null },
    author: { id: '7', displayName: 'Eastquestria', avatarUrl: null },
    stats: { views: 320, likes: 28, comments: 0, favorites: 9 },
    content: {
      kind: 'MUSIC', albumTitle: 'Starlight Anthology', albumArtist: '群星', releaseDate: '2026-11-18',
      tracks: [
        {
          id: '1001', title: '序曲：晨星', artist: '', discNumber: 1, trackNumber: 1, position: 0,
          source: { id: '711', url: '/api/v1/media/711/content', mimeType: 'audio/mpeg', byteSize: 4096, width: null, height: null, durationMs: 150000 },
          cover: null, lyrics: []
        },
        {
          id: '1002', title: '极光脉冲', artist: 'LunaSynth', discNumber: 1, trackNumber: 2, position: 1,
          source: { id: '712', url: '/api/v1/media/712/content', mimeType: 'audio/mpeg', byteSize: 4096, width: null, height: null, durationMs: 205000 },
          cover: { id: '702', url: '/api/v1/media/702/content', mimeType: 'image/svg+xml', byteSize: 1024, width: 600, height: 600, durationMs: null },
          lyrics: []
        }
      ]
    },
    downloads: { resources: [], ebookPolicy: 'ALLOW', ebookAllowed: true }
  }))
  await page.route('**/api/v1/interaction/articles/950/comments?**', route => fulfill(route, { items: [], nextCursor: null, hasMore: false, size: 20 }))
  await page.route('**/api/v1/recommendations/related/950?**', route => fulfill(route, []))
  await page.route('**/api/v1/users/7', route => fulfill(route, { id: '7', nickname: 'Eastquestria', role: 'USER', level: 3 }))
  await page.route('**/api/v1/media/701/content', route => route.fulfill({ contentType: 'image/svg+xml', body: albumCoverSvg }))
  await page.route('**/api/v1/media/702/content', route => route.fulfill({ contentType: 'image/svg+xml', body: singleCoverSvg }))
  await page.route('**/api/v1/media/71*/grants', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!
    return fulfill(route, { url: `/api/v1/media/${id}/content`, expiresAt: '2099-01-01T00:00:00Z' })
  })
  await page.route('**/api/v1/media/71*/content', route => route.fulfill({ contentType: 'audio/wav', body: silentWavBuffer(3) }))

  await page.goto('/docs')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.evaluate(async () => {
    await (window as unknown as { useNuxtApp: () => { $router: { push: (path: string) => Promise<void> } } }).useNuxtApp().$router.push('/music/950')
  })

  const player = page.getByTestId('music-player')
  await expect(player).toBeVisible()
  await expect(page.getByTestId('music-track-subtitle')).toHaveText('群星 · Starlight Anthology · 2026-11-18')

  await page.getByTestId('music-queue-toggle').click()
  await page.getByTestId('music-queue-item-1').click()
  await expect(page.getByTestId('music-current-title')).toHaveText('极光脉冲')
  await expect(page.getByTestId('music-track-subtitle')).toHaveText('LunaSynth · Starlight Anthology · 2026-11-18')
  await expect(player.locator('.music-player__cover img')).toHaveAttribute('src', '/api/v1/media/702/content')

  await player.screenshot({ path: testInfo.outputPath(`music-player-track-switch-${testInfo.project.name}.png`) })
})
