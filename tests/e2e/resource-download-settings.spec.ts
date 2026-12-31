import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

async function setupAuthorSession(page: Page) {
  const context = page.context()
  await mockAuthenticatedBackground(context)
  const profile = { id: '42', username: 'download-author', nickname: 'Download author', role: 'USER', avatar: null, banner: null, level: 1, experience: 0 }
  const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  let signedIn = false
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await page.route('**/api/v1/content/taxonomy?**', route => fulfill(route, { terms: [] }))
  return fulfill
}

test('authors configure media download conditions inline and standalone attachments at the bottom', async ({ page }, info) => {
  const isMobile = info.project.name.includes('mobile')
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 960 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const fulfill = await setupAuthorSession(page)

  const article = {
    id: '678',
    authorId: '42',
    type: 'VIDEO',
    status: 'DRAFT',
    visibility: 'PUBLIC',
    title: 'Resource permission example',
    summary: '',
    bodyHtml: '<p>Public introduction</p>',
    rating: 'GENERAL',
    version: 0,
    tags: [],
    taxonomy: [],
    cover: null,
    content: {
      kind: 'VIDEO',
      episodes: [{
        id: '1',
        title: 'Episode 1',
        position: 0,
        source: { id: '4154', url: '/api/v1/media/4154/content', mimeType: 'video/mp4', byteSize: 1024 * 1024 },
        poster: null,
        subtitles: [{
          id: '11',
          languageTag: 'en',
          label: 'English',
          format: 'VTT',
          defaultSubtitle: true,
          position: 0,
          source: { id: '4410', url: '/api/v1/media/4410/content', mimeType: 'text/vtt', byteSize: 4096 }
        }]
      }]
    },
    downloads: {
      resources: [
        { assetId: '4154', filename: 'episode-01.mp4', kind: 'VIDEO', byteSize: 1024 * 1024, policy: 'PASS', allowed: true },
        { assetId: '4410', filename: '20250824-MLP-Animation-English.vtt', kind: 'SUBTITLE', byteSize: 4096, policy: 'REPLY', allowed: true },
        { assetId: '4409', filename: 'project-assets-pack.zip', kind: 'ARCHIVE', byteSize: 204800, policy: 'SIGNIN', allowed: true }
      ],
      ebookPolicy: 'ALLOW',
      ebookAllowed: true
    }
  }

  await page.route('**/api/v1/content/articles/678/edit', route => fulfill(route, { article, rejectionReason: null, revision: null }))
  await page.route('**/api/v1/media/lookup?**', (route) => {
    const ids = new URL(route.request().url()).searchParams.get('ids')!.split(',')
    const catalog = [
      { id: '4154', originalFilename: 'episode-01.mp4', kind: 'VIDEO', status: 'READY', mimeType: 'video/mp4', byteSize: 1024 * 1024, previewable: false },
      { id: '4410', originalFilename: '20250824-MLP-Animation-English.vtt', kind: 'SUBTITLE', status: 'READY', mimeType: 'text/vtt', byteSize: 4096, previewable: false }
    ]
    return fulfill(route, catalog.filter(item => ids.includes(item.id)))
  })

  let saved: { bodyHtml: string, downloads: { resources: Array<{ assetId: string, policy: string }> } } | undefined
  await page.route('**/api/v1/content/articles/678', async (route) => {
    expect(route.request().method()).toBe('PUT')
    saved = route.request().postDataJSON()
    article.version++
    for (const target of article.downloads.resources) {
      const updated = saved!.downloads.resources.find(resource => resource.assetId === target.assetId)
      if (updated) target.policy = updated.policy
    }
    await fulfill(route, { articleId: '678', version: article.version })
  })

  await gotoWithLoginDialog(page, '/creator/678')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('download-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  const videoEditor = page.getByTestId('video-episode-editor')
  const extraPanel = page.getByTestId('article-download-settings')
  await expect(videoEditor).toBeVisible()
  await expect(extraPanel).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })

  // 附加下载文件面板位于主内容区下方，且只列独立附件（不重复列主视频与字幕）
  expect((await extraPanel.boundingBox())!.y).toBeGreaterThan((await videoEditor.boundingBox())!.y)
  await expect(page.getByTestId('download-setting-4154')).toHaveCount(0)
  await expect(page.getByTestId('download-setting-4410')).toHaveCount(0)
  await expect(page.getByTestId('download-setting-4409')).toBeVisible()

  // 桌面端字幕卡片右侧「语种 / 显示名称 / 下载条件」三列等高同行对齐
  if (!isMobile) {
    const langBox = (await page.getByTestId('video-subtitle-lang-0-0').getByRole('combobox').boundingBox())!
    const labelBox = (await page.getByTestId('video-subtitle-label-0-0').boundingBox())!
    const policyBox = (await page.getByTestId('video-subtitle-policy-0-0').getByRole('combobox').boundingBox())!
    expect(Math.abs(langBox.y - labelBox.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(labelBox.y - policyBox.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(langBox.height - labelBox.height)).toBeLessThanOrEqual(1)
    expect(Math.abs(labelBox.height - policyBox.height)).toBeLessThanOrEqual(1)
  }

  await page.getByTestId('video-subtitles-section-0').screenshot({
    path: info.outputPath('creator-video-subtitle-card-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })

  // 就地修改分集视频下载条件，并验证与字幕条件及底部独立附件一并持久化
  const episodePolicy = page.getByTestId('video-asset-0-policy').getByRole('combobox')
  await expect(episodePolicy).toContainText('有效通行证可下载')
  await episodePolicy.click()
  await page.getByRole('option', { name: '禁止下载', exact: true }).click()
  await expect(episodePolicy).toContainText('禁止下载')

  await page.getByTestId('editor-save').click()
  await expect.poll(() => saved?.downloads.resources.find(resource => resource.assetId === '4154')?.policy).toBe('DISABLED')
  expect(saved?.downloads.resources.find(resource => resource.assetId === '4410')?.policy).toBe('REPLY')
  expect(saved?.downloads.resources.find(resource => resource.assetId === '4409')?.policy).toBe('SIGNIN')
  expect(saved?.bodyHtml).toBe('<p>Public introduction</p>')

  await extraPanel.screenshot({
    path: info.outputPath('creator-extra-attachments-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('game release packages and cloud links align symmetrically with inline download conditions', async ({ page }, info) => {
  const isMobile = info.project.name.includes('mobile')
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 1020 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const fulfill = await setupAuthorSession(page)

  const gameArticle = {
    id: '679',
    authorId: '42',
    type: 'GAME',
    status: 'DRAFT',
    visibility: 'PUBLIC',
    title: 'Luna Quest',
    summary: '',
    bodyHtml: '<p>Game intro</p>',
    rating: 'GENERAL',
    version: 0,
    tags: [],
    taxonomy: [],
    cover: null,
    content: {
      kind: 'GAME',
      developer: 'Moon Studio',
      engine: 'Godot',
      releaseDate: '2026-11-20',
      media: [],
      releases: [{
        id: '1',
        versionName: '1.0.2',
        releaseDate: '2026-11-20',
        notes: '首发正式版与官方汉化补丁',
        position: 0,
        packages: [{
          id: '1',
          label: 'Windows 64位本体',
          platform: 'WINDOWS',
          architecture: 'X64',
          position: 0,
          source: { id: '8801', url: '/api/v1/media/8801/content', mimeType: 'application/zip', byteSize: 52_428_800 }
        }],
        links: [{
          id: '2',
          label: '百度网盘',
          platform: 'WINDOWS',
          position: 0,
          url: 'https://pan.baidu.com/s/1lunaQuestRelease',
          extractionCode: 'eq26',
          downloadPolicy: 'REPLY'
        }]
      }]
    },
    downloads: {
      resources: [
        { assetId: '8801', filename: 'LunaQuest-Win64.zip', kind: 'ARCHIVE', byteSize: 52_428_800, policy: 'PASS', allowed: true },
        { assetId: '8899', filename: '官方通关图文攻略.pdf', kind: 'DOCUMENT', byteSize: 2_097_152, policy: 'ALLOW', allowed: true }
      ],
      ebookPolicy: 'ALLOW',
      ebookAllowed: true
    }
  }

  await page.route('**/api/v1/content/articles/679/edit', route => fulfill(route, { article: gameArticle, rejectionReason: null, revision: null }))
  await page.route('**/api/v1/media/lookup?**', route => fulfill(route, [{
    id: '8801',
    originalFilename: 'LunaQuest-Win64.zip',
    kind: 'ARCHIVE',
    status: 'READY',
    mimeType: 'application/zip',
    byteSize: 52_428_800,
    previewable: false
  }]))

  await gotoWithLoginDialog(page, '/creator/679')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('download-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()

  const releaseCard = page.getByTestId('game-release-0')
  await expect(releaseCard).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })

  if (!isMobile) {
    // 验证「资源文件」左列文件框与右侧 2x2 网格顶边齐平，且「名称」与「下载条件」等高同行
    const pkgFileControl = (await page.getByTestId('game-package-file-0-0').locator('.media-asset-field__control').boundingBox())!
    const pkgName = (await page.getByTestId('game-package-0-0').locator('input[type="text"], input:not([type])').first().boundingBox())!
    const pkgPolicy = (await page.getByTestId('game-package-policy-0-0').getByRole('combobox').boundingBox())!
    expect(Math.abs(pkgFileControl.y - pkgName.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(pkgName.y - pkgPolicy.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(pkgName.height - pkgPolicy.height)).toBeLessThanOrEqual(1)

    // 验证「网盘链接」两行共享同一 3 列网格轴线：「链接地址 *」与「提取码」左边缘零偏移对齐，右边缘与「下载条件」齐平
    const linkLabel = (await page.getByTestId('game-link-label-0-0').boundingBox())!
    const linkUrl = (await page.getByTestId('game-link-url-0-0').boundingBox())!
    const linkPlatform = (await page.getByTestId('game-link-platform-0-0').getByRole('combobox').boundingBox())!
    const linkCode = (await page.getByTestId('game-link-code-0-0').boundingBox())!
    const linkPolicy = (await page.getByTestId('game-link-policy-0-0').getByRole('combobox').boundingBox())!
    expect(Math.abs(linkLabel.x - linkPlatform.x)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(linkUrl.x - linkCode.x)).toBeLessThanOrEqual(0.5)
    expect(Math.abs((linkUrl.x + linkUrl.width) - (linkPolicy.x + linkPolicy.width))).toBeLessThanOrEqual(0.5)
    expect(Math.abs(linkPlatform.y - linkCode.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(linkCode.y - linkPolicy.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(linkPlatform.height - linkCode.height)).toBeLessThanOrEqual(1)
    expect(Math.abs(linkCode.height - linkPolicy.height)).toBeLessThanOrEqual(1)
  }

  // 游戏分区底部同样保留独立附加文件（如 PDF 攻略手册）
  await expect(page.getByTestId('download-setting-8899')).toContainText('官方通关图文攻略.pdf')

  await releaseCard.scrollIntoViewIfNeeded()
  await releaseCard.screenshot({
    path: info.outputPath('creator-game-release-dark.png'),
    scale: 'css',
    animations: 'disabled'
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
