import { readFileSync } from 'node:fs'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Route } from '@playwright/test'
import { apiProblem } from '../fixtures/api-problem'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import type { ContentArticleWriteRequest } from '../../app/features/content/model/draft'
import type { MediaAssetSummary } from '../../app/features/media/model/asset'

test.use({ locale: 'zh-CN' })

const trailerMp4 = readFileSync(new URL('../fixtures/media/playback-fixture.mp4', import.meta.url))
const shotOneSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#1e293b"/><circle cx="380" cy="360" r="140" fill="#38bdf8"/><text x="640" y="380" fill="#f8fafc" font-size="52" font-family="sans-serif">实机画面 A</text></svg>'
const shotTwoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#312e81"/><rect x="200" y="180" width="880" height="360" rx="28" fill="#818cf8"/><text x="640" y="380" text-anchor="middle" fill="#ffffff" font-size="52" font-family="sans-serif">探索关卡 B</text></svg>'

test('creator game showcase editor manages trailers, screenshots, captions and cover promotion cleanly', async ({ page, context }, testInfo) => {
  await mockAuthenticatedBackground(context)
  const profile = { id: '42', username: 'game-creator', nickname: '星光制作人', role: 'USER', level: 3, experience: 180 }
  const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

  const assets: MediaAssetSummary[] = [
    {
      id: '801', kind: 'ARCHIVE', mimeType: 'application/zip', originalFilename: 'Starlight_Win64_v1.0.zip',
      byteSize: 52 * 1024 * 1024, width: null, height: null, durationMs: null, status: 'READY',
      createdAt: '2026-11-20T00:00:00Z', previewable: false
    },
    {
      id: '811', kind: 'VIDEO', mimeType: 'video/mp4', originalFilename: 'Gameplay_Trailer_1080p.mp4',
      byteSize: 12 * 1024 * 1024, width: 1920, height: 1080, durationMs: 18000, status: 'READY',
      createdAt: '2026-11-20T00:00:00Z', previewable: true
    },
    {
      id: '812', kind: 'IMAGE', mimeType: 'image/svg+xml', originalFilename: 'Screenshot_Battle.svg',
      byteSize: 204800, width: 1280, height: 720, durationMs: null, status: 'READY',
      createdAt: '2026-11-20T00:00:00Z', previewable: true
    },
    {
      id: '813', kind: 'IMAGE', mimeType: 'image/svg+xml', originalFilename: 'Screenshot_World.svg',
      byteSize: 204800, width: 1280, height: 720, durationMs: null, status: 'READY',
      createdAt: '2026-11-20T00:00:00Z', previewable: true
    }
  ]

  const article = {
    id: '880', authorId: '42', type: 'GAME', status: 'DRAFT', visibility: 'PUBLIC',
    title: '星光旅行：黎明序章', summary: '横版剧情冒险游戏试玩版。',
    bodyHtml: '<p>包含第一章完整流程与手柄支持。</p>', rating: 'GENERAL', version: 1,
    tags: ['独立游戏', '剧情'], taxonomy: [], cover: { id: '812' },
    content: {
      kind: 'GAME', developer: '星光工作室', engine: 'Godot 4', releaseDate: '2026-12-01',
      media: [
        { position: 0, label: '实机宣传片', source: { id: '811', mimeType: 'video/mp4' } },
        { position: 1, label: '战斗界面', source: { id: '812', mimeType: 'image/svg+xml' } },
        { position: 2, label: '', source: { id: '813', mimeType: 'image/svg+xml' } }
      ],
      releases: [{
        id: '10', versionName: '1.0.0', releaseDate: '2026-12-01', notes: '首发试玩构建', position: 0, links: [],
        packages: [{ id: '20', label: 'Windows 64位客户端', platform: 'WINDOWS', architecture: 'X64', position: 0, source: { id: '801', mimeType: 'application/zip' } }]
      }]
    },
    downloads: {
      resources: [{ assetId: '801', filename: 'Starlight_Win64_v1.0.zip', kind: 'ARCHIVE', byteSize: 52 * 1024 * 1024, policy: 'ALLOW', allowed: true }],
      ebookPolicy: 'ALLOW', ebookAllowed: true
    }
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
  await page.route('**/api/v1/content/articles/880/edit', route => fulfill(route, { article, rejectionReason: null, revision: null }))
  await page.route('**/api/v1/content/taxonomy?**', route => fulfill(route, { terms: [] }))
  await page.route('**/api/v1/media/lookup?**', (route) => {
    const ids = new URL(route.request().url()).searchParams.get('ids')!.split(',')
    return fulfill(route, assets.filter(asset => ids.includes(asset.id)))
  })
  await page.route('**/api/v1/media/*/grants', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!
    return fulfill(route, { url: `/api/v1/media/${id}/content`, expiresAt: '2099-01-01T00:00:00Z' })
  })
  await page.route('**/api/v1/media/*/content', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)
    if (id === '811') return route.fulfill({ contentType: 'video/mp4', body: trailerMp4 })
    if (id === '812') return route.fulfill({ contentType: 'image/svg+xml', body: shotOneSvg })
    return route.fulfill({ contentType: 'image/svg+xml', body: shotTwoSvg })
  })

  let savedPayload: ContentArticleWriteRequest | undefined
  await page.route('**/api/v1/content/articles/880', async (route) => {
    savedPayload = route.request().postDataJSON()
    article.version++
    await fulfill(route, { articleId: article.id, version: article.version })
  })

  await gotoWithLoginDialog(page, '/creator/880')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('game-creator')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  const showcase = page.getByTestId('game-showcase-editor')
  await expect(showcase).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
  await showcase.scrollIntoViewIfNeeded()

  await expect(page.getByTestId('game-showcase-count')).toContainText('3 / 20')
  await expect(page.getByTestId('game-showcase-item-0').getByTestId('game-showcase-video-badge')).toBeVisible()
  await expect(page.getByTestId('game-showcase-item-1').getByTestId('game-showcase-cover-badge')).toBeVisible()

  await showcase.screenshot({ path: testInfo.outputPath(`creator-game-showcase-${testInfo.project.name}.png`) })

  // 点击实机截图唤起全站统一灯箱，可直接在两张截图间翻页并按 Esc 关闭；点击宣传片仍以视频弹窗播放
  await page.getByTestId('game-showcase-open-preview-1').click()
  const lightbox = page.getByTestId('game-showcase-image-preview')
  await expect(lightbox).toBeVisible()
  await expect(lightbox.locator('.image-lightbox__image')).toHaveAttribute('src', '/api/v1/media/812/content')
  await expect(lightbox.getByTestId('image-lightbox-toggle')).toContainText('1 / 2')
  await lightbox.locator('button.image-lightbox__step.next').click()
  await expect(lightbox.locator('.image-lightbox__image')).toHaveAttribute('src', '/api/v1/media/813/content')
  await expect(lightbox.getByTestId('image-lightbox-toggle')).toContainText('2 / 2')
  await page.keyboard.press('Escape')
  await expect(lightbox).toBeHidden()

  await page.getByTestId('game-showcase-open-preview-0').click()
  const videoPreview = page.getByTestId('game-showcase-video-preview')
  await expect(videoPreview).toBeVisible()
  await expect(videoPreview.locator('video')).toHaveAttribute('src', '/api/v1/media/811/content')
  await page.keyboard.press('Escape')
  await expect(videoPreview).toBeHidden()

  // 将第 3 项截图设为新作品封面并补充说明，保存后核对提交给后端的载荷
  await page.getByTestId('game-showcase-label-2').fill('大地图探索画面')
  await page.getByTestId('game-showcase-item-2').hover()
  await page.getByTestId('game-showcase-set-cover-2').click()
  await expect(page.getByTestId('game-showcase-item-2').getByTestId('game-showcase-cover-badge')).toBeVisible()

  await page.getByTestId('editor-save').click()
  await expect.poll(() => savedPayload?.coverAssetId).toBe('813')
  expect(savedPayload?.game?.media).toEqual([
    { assetId: '811', position: 0, label: '实机宣传片' },
    { assetId: '812', position: 1, label: '战斗界面' },
    { assetId: '813', position: 2, label: '大地图探索画面' }
  ])
})
