import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { openLoginDialog } from '../fixtures/auth-dialog'

test.skip(!process.env.EUFRAME_E2E_R2_PUBLICATION, 'Requires the disposable LiveBrowserSmokeIT R2 fixture')
test.use({ trace: 'off', screenshot: 'off', video: 'off' })

test('real R2 multipart upload survives a retry and becomes a published gallery', async ({ page, baseURL }) => {
  test.setTimeout(180_000)
  page.setDefaultTimeout(15_000)
  expect(baseURL).toBe('http://127.0.0.1:3000')
  const payload = await readFile(process.env.EUFRAME_E2E_R2_MEDIA_FILE!)
  const expectedHash = createHash('sha256').update(payload).digest('hex')
  const title = `R2 browser smoke ${test.info().project.name}`
  let interrupted = false
  let putAttempts = 0
  const completedParts = new Set<string>()
  await page.route(/\.r2\.cloudflarestorage\.com\//, async (route) => {
    if (route.request().method() === 'PUT') {
      putAttempts++
      const part = new URL(route.request().url()).searchParams.get('partNumber')
      if (part === '2' && !interrupted) {
        interrupted = true
        await route.abort('connectionreset')
        return
      }
    }
    await route.continue()
  })
  page.on('response', (response) => {
    const address = new URL(response.url())
    if (address.hostname.endsWith('.r2.cloudflarestorage.com')
      && response.request().method() === 'PUT' && response.status() === 200) {
      completedParts.add(address.searchParams.get('partNumber') || '')
    }
  })
  const document = await page.goto('/')
  const originsResponse = await page.request.get('/api/system/storage/browser-origins')
  const origins = (await originsResponse.json()).data.origins as string[]
  expect(origins.some(origin => origin.endsWith('.r2.cloudflarestorage.com'))).toBe(true)
  for (const origin of origins) expect(document?.headers()['content-security-policy']).toContain(origin)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await openLoginDialog(page)
  await page.getByTestId('auth-login-account').fill('browser-fixture')
  await page.getByTestId('auth-login-password').fill('FixturePassword1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/$/)
  test.info().annotations.push({ type: 'R2 smoke', description: 'authenticated against the disposable backend' })
  await page.goto('/creator/new?type=GALLERY')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('content-title-input').fill(title)
  await page.getByTestId('content-summary-input').fill('Disposable local database; real R2 multipart validation.')
  await page.getByTestId('content-body-input').locator('[contenteditable="true"]')
    .fill('Synthetic test image. This article is never published to the real website.')
  const initiated = page.waitForResponse(response => response.request().method() === 'POST'
    && new URL(response.url()).pathname === '/api/content/media-upload-sessions')
  await page.getByTestId('gallery-image-editor').locator('input[type="file"]').setInputFiles({
    name: 'r2-browser-smoke.png', mimeType: 'image/png', buffer: payload
  })
  const upload = (await (await initiated).json()).data
  test.info().annotations.push({ type: 'R2 smoke', description: 'multipart session created' })
  expect(upload.strategy).toBe('DIRECT_MULTIPART')
  expect(upload.totalParts).toBeGreaterThan(1)
  await expect(page.getByTestId('gallery-image-0')).toBeVisible({ timeout: 90_000 })
  expect(interrupted).toBe(true)
  expect(putAttempts).toBeGreaterThan(upload.totalParts)
  expect(completedParts.size).toBe(upload.totalParts)
  test.info().annotations.push({ type: 'R2 smoke', description: 'multipart transfer and retry completed' })
  await page.getByTestId('gallery-image-set-cover-0').click()
  const completed = await page.request.get(`/api/content/media-upload-sessions/${upload.sessionId}`)
  const session = (await completed.json()).data
  expect(session.status).toBe('COMPLETED')
  expect(session.assetId).toBeTruthy()
  await expect(page.getByTestId('content-title-input')).toHaveValue(title)
  const created = page.waitForResponse(response => response.request().method() === 'POST'
    && new URL(response.url()).pathname === '/api/content/articles')
  await page.getByTestId('editor-save').click()
  const createResponse = await created
  expect(createResponse.status()).toBe(201)
  const articleId = (await createResponse.json()).data.articleId as string
  test.info().annotations.push({ type: 'R2 smoke', description: 'draft persisted' })
  try {
    await expect(page).toHaveURL(new RegExp(`/creator/${articleId}$`))
    await expect(page.getByTestId('editor-submit')).toBeEnabled()
    const submitted = page.waitForResponse(response => response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/content/articles/${articleId}`)
    await page.getByTestId('editor-submit').click()
    const submission = await submitted
    expect(submission.status()).toBe(200)
    const submittedVersion = (await submission.json()).data.version
    const submittedEdit = await page.request.get(`/api/content/articles/${articleId}/edit`)
    const submittedArticle = (await submittedEdit.json()).data.article
    if (submittedArticle.status === 'IN_REVIEW') {
      const approval = await page.request.post(`/api/admin/content/${articleId}/review`, {
        headers: { 'X-EUFrame-CSRF': '1', Origin: baseURL! },
        data: { action: 'approve', version: submittedVersion, note: 'Isolated R2 browser validation' }
      })
      expect(approval.status()).toBe(200)
    }
    const detail = await page.request.get(`/api/content/articles/${articleId}`)
    expect(detail.status()).toBe(200)
    expect((await detail.json()).data.status).toBe('PUBLISHED')
    test.info().annotations.push({ type: 'R2 smoke', description: 'article published in the disposable database' })
    const readback = await test.step('read the complete R2 object through the authorized browser route', () => page.evaluate(async (assetId) => {
      const response = await fetch(`/api/content/media-assets/${assetId}/content`, { signal: AbortSignal.timeout(60_000) })
      const content = await response.arrayBuffer()
      const digest = await crypto.subtle.digest('SHA-256', content)
      return { status: response.status, bytes: content.byteLength,
        sha256: Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('') }
    }, session.assetId))
    expect(readback).toEqual({ status: 200, bytes: payload.length, sha256: expectedHash })
    test.info().annotations.push({ type: 'R2 smoke', description: 'complete object readback hash verified' })
    await page.goto(`/gallery/${articleId}`)
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
    const image = page.getByRole('img', { name: title, exact: true }).first()
    await expect(image).toBeVisible()
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth), { timeout: 30_000 }).toBe(2048)
    await test.info().attach('r2-publication-verification', {
      contentType: 'application/json',
      body: JSON.stringify({ isolatedDatabase: true, publicWebsiteModified: false, articleId,
        bytes: payload.length, sha256: expectedHash, totalParts: upload.totalParts,
        putAttempts, interrupted, published: true, rendered: true, readback })
    })
  } finally {
    const edit = await page.request.get(`/api/content/articles/${articleId}/edit`)
    if (edit.ok()) {
      const version = (await edit.json()).data.article.version
      const deleted = await page.request.delete(`/api/content/articles/${articleId}?expectedVersion=${version}`, {
        headers: { 'X-EUFrame-CSRF': '1', Origin: baseURL!, Referer: `${baseURL}/` }
      })
      expect(deleted.status()).toBe(200)
      expect((await page.request.get(`/api/content/articles/${articleId}`)).status()).toBe(404)
    }
  }
})
