import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

test('authors save per-file conditions separately from the body', async ({ page, context }) => {
  await mockAuthenticatedBackground(context)
  const profile = { id: '42', username: 'download-author', nickname: 'Download author', role: 'USER', avatar: null, banner: null, level: 1, experience: 0 }
  const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
  let signedIn = false
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, "api.authentication_required") }))
  await context.route('**/api/v1/auth/login', async route => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  const article = {
    id: '678', authorId: '42', type: 'VIDEO', status: 'DRAFT', visibility: 'PUBLIC', title: 'Resource permission example', summary: '',
    bodyHtml: '<p>Public introduction</p>', rating: 'GENERAL', version: 0, tags: [], taxonomy: [], cover: null,
    content: { kind: 'VIDEO', episodes: [{ id: '1', title: 'Episode', position: 0,
      source: { id: '4154', url: '/api/v1/media/4154/content', mimeType: 'video/mp4', byteSize: 100 }, poster: null, subtitles: [] }] },
    downloads: { resources: [
      { assetId: '4154', filename: 'episode.mp4', kind: 'VIDEO', byteSize: 100, policy: 'PASS', allowed: true },
      { assetId: '4409', filename: 'subtitles.ass', kind: 'SUBTITLE', byteSize: 80, policy: 'SIGNIN', allowed: true }
    ], ebookPolicy: 'ALLOW', ebookAllowed: true }
  }
  await page.route('**/api/v1/content/articles/678/edit', route => fulfill(route, { article, rejectionReason: null, revision: null }))
  await page.route('**/api/v1/content/taxonomy?**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/api/v1/media/lookup?**', route => fulfill(route, [{
    id: '4154', originalFilename: 'episode.mp4', kind: 'VIDEO', status: 'READY', mimeType: 'video/mp4', byteSize: 100, previewable: false
  }]))
  let saved: { bodyHtml: string, downloads: { resources: Array<{ assetId: string, policy: string }> } } | undefined
  await page.route('**/api/v1/content/articles/678', async route => {
    expect(route.request().method()).toBe('PUT')
    saved = route.request().postDataJSON()
    article.version++
    article.downloads.resources[0]!.policy = saved!.downloads.resources.find(resource => resource.assetId === '4154')!.policy
    await fulfill(route, { articleId: '678', version: article.version })
  })
  await page.goto('/auth/login?redirect=%2Fcreator%2F678')
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('download-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('article-download-settings')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: '允许作为免费预览' })).toHaveCount(0)
  const panel = page.getByTestId('article-download-settings')
  const videoEditor = page.getByTestId('video-episode-editor')
  expect((await panel.boundingBox())!.y).toBeLessThan((await videoEditor.boundingBox())!.y)
  await expect(page.getByTestId('download-setting-4154')).toBeHidden()
  await page.getByTestId('download-settings-toggle').click()
  const file = page.getByTestId('download-setting-4154')
  const subtitle = page.getByTestId('download-setting-4409')
  const fileBox = (await file.boundingBox())!
  const subtitleBox = (await subtitle.boundingBox())!
  if (test.info().project.name === 'chromium-desktop') {
    expect(Math.abs(fileBox.y - subtitleBox.y)).toBeLessThan(2)
    expect(subtitleBox.x).toBeGreaterThan(fileBox.x)
  } else {
    expect(subtitleBox.y).toBeGreaterThan(fileBox.y)
  }
  await expect(file.getByRole('combobox')).toContainText('有效通行证可下载')
  await file.getByRole('combobox').click()
  await page.getByRole('option', { name: '禁止下载', exact: true }).click()
  await expect(file.getByRole('combobox')).toContainText('禁止下载')
  await page.getByTestId('editor-save').click()
  await expect.poll(() => saved?.downloads.resources.find(resource => resource.assetId === '4154')?.policy).toBe('DISABLED')
  expect(saved?.downloads.resources.find(resource => resource.assetId === '4409')?.policy).toBe('SIGNIN')
  expect(saved?.bodyHtml).toBe('<p>Public introduction</p>')
  await expect(file.getByRole('combobox')).toContainText('禁止下载')
  await page.getByTestId('article-download-settings').screenshot({ path: test.info().outputPath('resource-download-settings.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByTestId('download-settings-toggle').click()
  await expect(file).toBeHidden()
})
