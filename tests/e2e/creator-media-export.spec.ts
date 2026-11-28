import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Uses isolated media files and a disposable backend')

test('creator manages owned uploads and downloads published novels in reader formats', async ({ page, context }, info) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect((await context.request.get('/api/v1/media')).status()).toBe(401)
  await loginLiveFixture(page)

  await page.goto('/community/topic/977501')
  const heading = page.getByTestId('forum-topic-heading')
  await expect(heading.getByRole('heading', { level: 1 })).toContainText('创作中心媒体管理')
  const badges = heading.getByTestId('forum-topic-badges')
  await expect(badges).toContainText('精华')
  const titleBounds = await heading.getByRole('heading', { level: 1 }).boundingBox()
  const badgeBounds = await badges.boundingBox()
  // A long title may wrap the badges onto the next flex row.
  const sameRow = Math.abs(badgeBounds!.y - titleBounds!.y) < 12
  if (sameRow) expect(badgeBounds!.x).toBeGreaterThanOrEqual(titleBounds!.x + titleBounds!.width - 1)
  else expect(badgeBounds!.y).toBeGreaterThanOrEqual(titleBounds!.y + titleBounds!.height - 1)
  expect(await heading.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('forum-title-badges.png'), fullPage: true })

  await page.goto('/creator/media')
  await expect(page.getByTestId('creator-media-page')).toBeVisible()
  const id = info.project.name.includes('mobile') ? '975112' : '975111'
  const item = page.locator(`[data-testid="media-library-item"][data-asset-id="${id}"]`)
  await expect(item).toBeVisible()
  await item.getByTestId('media-rename').click()
  const dialog = page.getByTestId('media-manage-dialog')
  const filename = `媒体库重命名-${id}.png`
  await page.getByTestId('media-filename').locator('input').fill(filename)
  await page.getByTestId('media-manage-confirm').click()
  await expect(dialog).toHaveCount(0)
  await expect(item).toContainText(filename)
  await page.reload()
  await expect(item).toContainText(filename)
  expect(await page.getByTestId('creator-media-page').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('creator-media-library.png'), fullPage: true })

  const referenced = page.locator('[data-testid="media-library-item"][data-asset-id="975101"]')
  await expect(referenced.getByTestId('media-delete').getByRole('button')).toBeDisabled()
  const blocked = await context.request.delete('/api/v1/media/975101', { headers: { 'X-EUFrame-CSRF': '1' } })
  expect(blocked.status()).toBe(409)
  await expect(referenced).toBeVisible()
  await item.getByTestId('media-delete').click()
  await page.getByTestId('media-manage-confirm').click()
  await expect(dialog).toHaveCount(0)
  await expect(item).toHaveCount(0)
  expect((await context.request.post(`/api/v1/media/${id}/grants`, { data: { purpose: 'PREVIEW' }, headers: { 'X-EUFrame-CSRF': '1' } })).status()).toBe(404)
  expect((await context.request.patch('/api/v1/media/975101', { data: { filename: 'unsafe.png' } })).status()).toBe(403)

  await page.goto('/literature/977003')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('搜索回归文学')
  for (const format of ['EPUB', 'TXT', 'MOBI']) {
    await page.getByTestId('article-action-rail').getByRole('button', { name: /下载/ }).click()
    const downloadDialog = page.getByTestId('content-download-dialog')
    await expect(downloadDialog).toBeVisible()
    const rows = downloadDialog.getByTestId('download-group-ebook').getByTestId('download-resource-row')
    await expect(rows).toHaveCount(3)
    if (format !== 'EPUB') {
      await rows.filter({ hasText: 'EPUB' }).click()
      await rows.filter({ hasText: format }).click()
    }
    const pending = page.waitForEvent('download')
    await page.getByTestId('download-confirm').click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(`搜索回归文学.${format.toLowerCase()}`)
    const output = info.outputPath(download.suggestedFilename())
    await download.saveAs(output)
    const bytes = await readFile(output)
    if (format === 'TXT') {
      const text = bytes.toString('utf8')
      expect(text).toContain('小马在晨光里醒来。')
      expect(text.indexOf('第一章')).toBeLessThan(text.indexOf('第二章'))
    } else if (format === 'EPUB') expect(bytes.subarray(0, 2).toString()).toBe('PK')
    else expect(bytes.subarray(60, 68).toString()).toBe('BOOKMOBI')
    await expect(downloadDialog).toHaveCount(0)
  }
  expect(errors).toEqual([])
})
