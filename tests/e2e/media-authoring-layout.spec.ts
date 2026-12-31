import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Route, type TestInfo } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import type { ContentArticleWriteRequest, ContentDraftType } from '../../app/features/content/model/draft'
import type { MediaAssetSummary } from '../../app/features/media/model/asset'

test.use({ locale: 'zh-CN' })
const playback = readFileSync(new URL('../fixtures/media/playback-fixture.mp4', import.meta.url))
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#b8a2e0"/><circle cx="320" cy="180" r="90" fill="#eee7fa"/></svg>'
const portrait = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="800"><rect x="4" y="4" width="392" height="792" fill="#b8a2e0" stroke="#543a80" stroke-width="8"/><circle cx="200" cy="400" r="90" fill="#eee7fa"/><text x="200" y="50" text-anchor="middle" font-size="28">TOP</text><text x="200" y="770" text-anchor="middle" font-size="28">BOTTOM</text></svg>'
const audio = Buffer.alloc(44 + 1600)
audio.write('RIFF'); audio.writeUInt32LE(audio.length - 8, 4); audio.write('WAVEfmt ', 8)
audio.writeUInt32LE(16, 16); audio.writeUInt16LE(1, 20); audio.writeUInt16LE(1, 22)
audio.writeUInt32LE(8000, 24); audio.writeUInt32LE(16000, 28); audio.writeUInt16LE(2, 32); audio.writeUInt16LE(16, 34)
audio.write('data', 36); audio.writeUInt32LE(1600, 40)

async function checkPreviewBounds(player: Locator, dialog: Locator, info: TestInfo, name: string) {
  await expect.poll(() => dialog.evaluate(element => element.getAnimations().length)).toBe(0)
  await player.hover()
  const geometry = await player.evaluate((element) => {
    const media = element as HTMLElement
    const frame = media.parentElement!
    const dialog = media.closest('[role="dialog"]')!
    const box = (node: Element) => {
      const rect = node.getBoundingClientRect()
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height }
    }
    return { media: box(media), frame: box(frame), dialog: box(dialog), body: box(dialog.querySelector('.modal-dialog__body')!),
      viewport: { width: innerWidth, height: innerHeight }, objectFit: getComputedStyle(media).objectFit, audio: media.tagName === 'AUDIO' }
  })
  await info.attach(`${name}-geometry`, { body: JSON.stringify(geometry), contentType: 'application/json' })
  await dialog.screenshot({ path: info.outputPath(`${name}-preview.png`) })
  expect(geometry.media.top).toBeGreaterThanOrEqual(geometry.frame.top - 1)
  expect(geometry.media.bottom).toBeLessThanOrEqual(geometry.frame.bottom + 1)
  expect(geometry.media.left).toBeGreaterThanOrEqual(geometry.frame.left - 1)
  expect(geometry.media.right).toBeLessThanOrEqual(geometry.frame.right + 1)
  expect(geometry.media.height).toBeGreaterThan(40)
  expect(geometry.media.top).toBeGreaterThanOrEqual(geometry.body.top - 1)
  expect(geometry.media.bottom).toBeLessThanOrEqual(geometry.body.bottom + 1)
  if (!geometry.audio) expect(geometry.objectFit).toBe('contain')
  expect(geometry.dialog.top).toBeGreaterThanOrEqual(0)
  expect(geometry.dialog.bottom).toBeLessThanOrEqual(geometry.viewport.height)
  expect(geometry.dialog.right).toBeLessThanOrEqual(geometry.viewport.width)
  await expect(dialog.getByRole('button', { name: '关闭', exact: true })).toBeInViewport()
  const closeBounds = (await dialog.getByRole('button', { name: '关闭', exact: true }).boundingBox())!
  const fileBounds = (await dialog.locator('p[title]').boundingBox())!
  expect(Math.abs(closeBounds.y - fileBounds.y)).toBeLessThanOrEqual(2)
  await expect(dialog.locator('.modal-dialog__actions')).toHaveCount(0)
}

async function checkFieldAlignment(first: Locator, second: Locator, sameRow: boolean) {
  const boxes = await Promise.all([first, second].map(field => field.locator('.media-asset-field__selection, .media-asset-field__empty, [data-testid="media-asset-restoring"]').boundingBox()))
  expect(boxes[0]).not.toBeNull()
  expect(boxes[1]).not.toBeNull()
  const [a, b] = boxes as [NonNullable<typeof boxes[0]>, NonNullable<typeof boxes[1]>]
  await test.info().attach(`alignment-${await first.getAttribute('data-testid')}`, {
    body: JSON.stringify({ first: a, second: b, sameRow }), contentType: 'application/json'
  })
  expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1)
  expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1)
  if (sameRow) expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1)
}

function fixture(type: ContentDraftType) {
  const assets: MediaAssetSummary[] = []
  const media = (id: number, kind: MediaAssetSummary['kind']) => {
    const mimeType = { IMAGE: 'image/svg+xml', VIDEO: 'video/mp4', AUDIO: 'audio/wav', ARCHIVE: 'application/zip' }[kind as 'IMAGE' | 'VIDEO' | 'AUDIO' | 'ARCHIVE']
    assets.push({ id: String(id), kind, mimeType, originalFilename: `${id}-a-long-file-name-for-a-multi-part-work.${mimeType.split('/')[1]}`,
      byteSize: 1024 * 1024, width: kind === 'IMAGE' ? 400 : null, height: kind === 'IMAGE' ? 800 : null,
      durationMs: kind === 'VIDEO' || kind === 'AUDIO' ? 1000 : null, status: 'READY', createdAt: '2026-11-08T00:00:00Z', previewable: kind !== 'ARCHIVE' })
    return { id: String(id), url: `/api/v1/media/${id}/content`, mimeType, byteSize: 1024 * 1024 }
  }
  const content = (() => {
    switch (type) {
      case 'VIDEO': return { kind: type, episodes: Array.from({ length: 6 }, (_, index) => ({
        id: String(index + 1), title: `Episode ${index + 1} — Home Alone`, position: index,
        source: media(501 + index, 'VIDEO'), poster: index === 1 ? media(901, 'IMAGE') : null, subtitles: []
      })) }
      case 'MUSIC': return { kind: type, albumTitle: 'Album', albumArtist: 'Artist', releaseDate: '2026-11-08',
        tracks: Array.from({ length: 3 }, (_, index) => ({ id: String(index + 1), title: `Track ${index + 1}`, artist: 'Artist',
          discNumber: 1, trackNumber: index + 1, position: index, source: media(601 + index, 'AUDIO'),
          cover: index === 1 ? media(902, 'IMAGE') : null, lyrics: [] })) }
      case 'GALLERY': return { kind: type, layoutStyle: 'GRID', images: Array.from({ length: 6 }, (_, index) => ({
        id: String(index + 1), title: `Image ${index + 1}`, caption: '', altText: '', position: index, source: media(701 + index, 'IMAGE')
      })) }
      case 'GAME': return { kind: type, developer: 'Studio', engine: 'Godot', releaseDate: '2026-11-08', releases: [{
        id: '1', versionName: '1.0', releaseDate: '2026-11-08', notes: '', position: 0, links: [],
        packages: [{ id: '1', label: 'Game for Windows', platform: 'WINDOWS', architecture: 'X64', position: 0, source: media(801, 'ARCHIVE') }]
      }] }
      case 'LITERATURE': return { kind: type, chapters: Array.from({ length: 12 }, (_, index) => ({
        id: String(index + 1), title: `Chapter ${index + 1}`, position: index, wordCount: 12,
        publishedAt: null, bodyHtml: `<p>Content of chapter ${index + 1}</p>`
      })) }
    }
  })()
  return { assets, article: {
    id: '678', authorId: '42', type, status: 'DRAFT', visibility: 'PUBLIC', title: 'Media authoring example', summary: '',
    bodyHtml: '<p>Introduction</p>', rating: 'GENERAL', version: 0, tags: [], taxonomy: [], cover: type === 'GALLERY' ? { id: assets[0]!.id } : null, content,
    downloads: { resources: assets.map(asset => ({ assetId: asset.id, filename: asset.originalFilename, kind: asset.kind,
      byteSize: asset.byteSize, policy: 'ALLOW', allowed: true })), ebookPolicy: 'ALLOW', ebookAllowed: true }
  } }
}

for (const type of ['VIDEO', 'MUSIC', 'GALLERY', 'GAME', 'LITERATURE'] as const) {
  test(`${type} authoring stays compact and usable`, async ({ page, context, baseURL }, testInfo) => {
    await mockAuthenticatedBackground(context)
    if (type === 'VIDEO') await context.addCookies([{ name: 'euframe_color_mode_v2', value: 'dark', url: baseURL! }])
    const { article, assets } = fixture(type)
    const profile = { id: '42', username: 'layout-author', nickname: 'Layout author', role: 'USER', level: 1, experience: 0 }
    const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
    const pageErrors: string[] = []
    const unexpectedAuthFailures: string[] = []
    page.on('pageerror', error => pageErrors.push(error.message))
    let signedIn = false
    page.on('response', (response) => {
      if (signedIn && response.status() === 401) unexpectedAuthFailures.push(new URL(response.url()).pathname)
    })
    await context.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
    await context.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
    await context.route('**/api/v1/recommendations/interests', route => route.request().method() === 'GET'
      ? fulfill(route, { options: [], declared: [], onboardingPending: false })
      : route.fallback())
    await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
    await context.route('**/api/v1/auth/login', async (route) => {
      signedIn = true
      await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
      await fulfill(route, profile)
    })
    await page.route('**/api/v1/content/articles/678/edit', route => fulfill(route, { article, rejectionReason: null, revision: null }))
    await page.route('**/api/v1/content/taxonomy?**', route => fulfill(route, { terms: [] }))
    await page.route('**/api/v1/media/lookup?**', (route) => {
      const ids = new URL(route.request().url()).searchParams.get('ids')!.split(',')
      return fulfill(route, assets.filter(asset => ids.includes(asset.id)))
    })
    const mediaAccesses: string[] = []
    await page.route('**/api/v1/media/*/grants', (route) => {
      expect(route.request().method()).toBe('POST')
      expect(route.request().postDataJSON()).toEqual({ purpose: 'PREVIEW' })
      const id = new URL(route.request().url()).pathname.split('/').at(-2)!
      mediaAccesses.push(id)
      return fulfill(route, { url: `/api/v1/media/${id}/content`, expiresAt: '2099-01-01T00:00:00Z' })
    })
    await page.route('**/api/v1/media/*/content', (route) => {
      const id = new URL(route.request().url()).pathname.split('/').at(-2)
      const asset = assets.find(asset => asset.id === id)
      if (!asset) return route.fallback()
      return route.fulfill({ contentType: asset.mimeType, body: asset.kind === 'VIDEO' ? playback : asset.kind === 'AUDIO' ? audio : Number(id) >= 900 ? portrait : image })
    })
    let saved: ContentArticleWriteRequest | undefined
    await page.route('**/api/v1/content/articles/678', async (route) => {
      expect(route.request().method()).toBe('PUT')
      saved = route.request().postDataJSON()
      article.title = saved!.title
      article.version++
      await fulfill(route, { articleId: article.id, version: article.version })
    })
    await gotoWithLoginDialog(page, '/creator/678')
    await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
    await page.getByTestId('auth-login-account').fill('layout-author')
    await page.getByTestId('auth-login-password').fill('Password1234')
    await page.getByTestId('auth-login-submit').click()
    const editorId = { VIDEO: 'video-episode-editor', MUSIC: 'music-track-editor', GALLERY: 'gallery-image-editor', GAME: 'game-content-editor', LITERATURE: 'literature-chapters-editor' }[type]
    const editor = page.getByTestId(editorId)
    await expect(editor).toBeVisible()
    // Let the normal login toast finish so it cannot cover the preview's close action in screenshots.
    await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
    await editor.scrollIntoViewIfNeeded()
    const mobile = testInfo.project.name === 'chromium-mobile'

    if (type === 'VIDEO' || type === 'MUSIC') {
      const id = type === 'VIDEO' ? '501' : '601'
      const field = page.getByTestId(type === 'VIDEO' ? 'video-asset-0' : 'music-audio-0')
      await expect(field.getByText(assets[0]!.originalFilename, { exact: true })).toBeVisible()
      expect(mediaAccesses).not.toContain(id)
      await expect(editor.locator('video, audio')).toHaveCount(0)
      if (type === 'VIDEO') expect((await page.getByTestId('video-episode-0').boundingBox())!.height).toBeLessThan(mobile ? 480 : 280)
      await field.getByTestId('media-asset-open-preview').click()
      const dialog = page.getByTestId('media-asset-preview-dialog')
      await expect(dialog).toBeVisible()
      const player = dialog.locator(type === 'VIDEO' ? 'video' : 'audio')
      await expect(player).toHaveAttribute('controls', '')
      await expect.poll(() => player.evaluate(element => (element as HTMLMediaElement).readyState)).toBeGreaterThanOrEqual(1)
      await player.evaluate(async (element) => {
        const media = element as HTMLMediaElement
        media.muted = true
        await media.play()
        media.pause()
      })
      expect(mediaAccesses.filter(value => value === id)).toHaveLength(1)
      await checkPreviewBounds(player, dialog, testInfo, type === 'VIDEO' ? 'video' : 'audio')
      if (type === 'VIDEO') {
        const originalViewport = page.viewportSize()!
        await page.setViewportSize({ width: 1024, height: 480 })
        await checkPreviewBounds(player, dialog, testInfo, 'video-landscape')
        await page.setViewportSize(originalViewport)
      }
      await dialog.getByRole('button', { name: '关闭', exact: true }).click()
      await expect(page.locator('video, audio')).toHaveCount(0)
      await expect(field.getByTestId('media-asset-open-preview')).toBeFocused()
      await checkFieldAlignment(field, page.getByTestId(type === 'VIDEO' ? 'video-poster-0' : 'music-cover-0'), !mobile)
      const secondFile = page.getByTestId(type === 'VIDEO' ? 'video-asset-1' : 'music-audio-1')
      const secondCover = page.getByTestId(type === 'VIDEO' ? 'video-poster-1' : 'music-cover-1')
      await checkFieldAlignment(secondFile, secondCover, !mobile)
      await secondCover.getByTestId('media-asset-open-preview').click()
      const photo = dialog.locator('img')
      await expect.poll(() => photo.evaluate(element => (element as HTMLImageElement).naturalHeight)).toBe(800)
      await checkPreviewBounds(photo, dialog, testInfo, 'portrait')
      await dialog.getByRole('button', { name: '关闭', exact: true }).click()
      await expect(dialog).toBeHidden()
      const blankIndex = type === 'VIDEO' ? 6 : 3
      await page.getByTestId(type === 'VIDEO' ? 'add-video-episode' : 'add-music-track').click()
      await checkFieldAlignment(page.getByTestId(type === 'VIDEO' ? `video-asset-${blankIndex}` : `music-audio-${blankIndex}`),
        page.getByTestId(type === 'VIDEO' ? `video-poster-${blankIndex}` : `music-cover-${blankIndex}`), !mobile)
      await page.getByTestId(type === 'VIDEO' ? `video-episode-${blankIndex}` : `music-track-${blankIndex}`)
        .getByRole('button', { name: type === 'VIDEO' ? '删除分集' : '删除曲目', exact: true }).click()
    }
    if (type === 'GALLERY') {
      const cover = page.getByTestId('content-cover-asset').locator('img')
      await cover.scrollIntoViewIfNeeded()
      await expect.poll(() => cover.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(640)
      const coverBounds = (await cover.boundingBox())!
      const frameBounds = (await cover.locator('..').boundingBox())!
      expect(coverBounds.y).toBeGreaterThanOrEqual(frameBounds.y - 1)
      expect(coverBounds.y + coverBounds.height).toBeLessThanOrEqual(frameBounds.y + frameBounds.height + 1)
      await page.getByTestId('gallery-image-0').getByRole('button').first().click()
      await expect(page.getByTestId('gallery-image-title')).toBeVisible()
    }
    if (type === 'GAME' && !mobile) {
      const platform = (await page.getByTestId('game-package-platform-0-0').getByRole('combobox').boundingBox())!
      const architecture = (await page.getByTestId('game-package-architecture-0-0').getByRole('combobox').boundingBox())!
      expect(Math.abs(platform.y - architecture.y)).toBeLessThanOrEqual(1)
      expect(Math.abs(platform.height - architecture.height)).toBeLessThanOrEqual(1)
      expect(Math.abs(platform.width - architecture.width)).toBeLessThanOrEqual(1)
    }
    if (type === 'LITERATURE') {
      if (mobile) expect((await page.getByTestId('literature-chapter-list').boundingBox())!.height).toBeLessThanOrEqual(193)
      await page.getByTestId('literature-chapter-open-9').click()
      await expect(page.getByTestId('literature-chapter-title-input')).toHaveValue('Chapter 10')
    }
    await page.getByTestId('content-title-input').fill(`Updated ${type} work`)
    await page.getByTestId('editor-save').click()
    await expect.poll(() => saved?.title).toBe(`Updated ${type} work`)
    expect(saved?.bodyHtml).toBe('<p>Introduction</p>')
    expect(saved?.downloads?.resources).toHaveLength(assets.length)
    await expect(page.getByTestId('editor-save')).toBeEnabled()
    await editor.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(await editor.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    const bounds = (await editor.boundingBox())!
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    expect(pageErrors).toEqual([])
    expect(unexpectedAuthFailures).toEqual([])
    const screenshot = type === 'VIDEO'
      ? page.getByTestId('video-episode-0')
      : type === 'MUSIC'
        ? page.getByTestId('music-track-0')
        : type === 'GAME'
          ? page.getByTestId('game-package-0-0')
          : type === 'GALLERY' ? editor.locator('ul').first() : page.getByTestId('literature-chapter-panel')
    await screenshot.scrollIntoViewIfNeeded()
    const contentBounds = (await screenshot.boundingBox())!
    expect(contentBounds.x + contentBounds.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await screenshot.screenshot({ path: testInfo.outputPath(`${type.toLowerCase()}-editor.png`) })
  })
}
