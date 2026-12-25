import { gotoHydrated, readActionData, readResponseText, reloadHydrated } from '../fixtures/live-action'
import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the isolated content owner, media and reviewer')

async function action(page: Page, method: string, path: string, click: () => Promise<void>) {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === method && new URL(response.url()).pathname === path,
      { timeout: 15_000 }), click()
  ])
  expect(response.ok(), `${path}: ${await readResponseText(response)}`).toBe(true)
  return readActionData(response)
}

async function pickMedia(page: Page, field: string, id: string) {
  await page.getByTestId(field).getByTestId('media-asset-library').click()
  await page.getByTestId(`media-library-item-${id}`).click()
  await page.getByTestId('media-library-confirm').click()
  await expect(page.getByTestId(field).getByTestId('media-asset-remove')).toBeVisible()
}

const types = ['VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME'] as const
type ArticleType = typeof types[number]

async function fillContent(page: Page, type: ArticleType) {
  if (type === 'VIDEO') {
    if (await page.getByTestId('video-episode-0').count() === 0) await page.getByTestId('add-video-episode').click()
    await page.getByTestId('video-episode-0').locator('input:not([type])').fill('第一集')
    await pickMedia(page, 'video-asset-0', '975102')
  } else if (type === 'MUSIC') {
    if (await page.getByTestId('music-track-0').count() === 0) await page.getByTestId('add-music-track').click()
    await page.getByTestId('music-album-title').fill('验收专辑')
    await page.getByTestId('music-track-0').locator('input:not([type])').first().fill('晨光之歌')
    await pickMedia(page, 'music-audio-0', '975103')
  } else if (type === 'GALLERY') {
    const image = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 64
      const draw = canvas.getContext('2d')!
      draw.fillStyle = '#3578b9'
      draw.fillRect(0, 0, 64, 64)
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    await page.getByTestId('gallery-file-input').setInputFiles({ name: 'publication.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
    await expect(page.getByTestId('gallery-image-0')).toBeVisible()
    await page.getByTestId('gallery-image-set-cover-0').click()
  } else if (type === 'LITERATURE') {
    await expect(page.getByTestId('literature-chapter-0')).toBeVisible()
    await page.getByTestId('literature-chapter-title-input').fill('第一章 晨光')
    await page.getByTestId('literature-chapter-body-input').locator('[contenteditable=true]').fill('小马在晨光中踏上旅程。')
    await page.getByTestId('literature-chapter-add').click()
    await page.getByTestId('literature-chapter-title-input').fill('第二章 星空')
    await page.getByTestId('literature-chapter-body-input').locator('[contenteditable=true]').fill('星空指引归途。')
  } else {
    await page.getByTestId('game-developer').fill('验收开发团队')
    await page.getByTestId('game-release-version-0').fill('1.0')
    await page.getByTestId('game-add-link-0').click()
    await page.getByTestId('game-link-url-0-0').fill('https://pan.baidu.com/s/acceptance-fixture')
    await page.getByTestId('game-link-code-0-0').fill('a1b2')
  }
}

test('five content types preserve publication, review and revision boundaries through the UI', async ({ page: author, browser, baseURL, request }, info) => {
  test.setTimeout(240_000)
  const reviewerContext = await browser.newContext({ baseURL, locale: 'zh-CN', viewport: author.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) })
  const reviewer = await reviewerContext.newPage()
  const errors: string[] = []
  for (const page of [author, reviewer]) {
    page.setDefaultTimeout(15_000)
    page.on('pageerror', error => errors.push(error.message))
  }
  try {
    await loginLiveFixture(author)
    await loginLiveFixture(reviewer, 'content-reviewer')
    for (const type of types) {
      await test.step(type, async () => {
        const title = `发布审核 ${type} ${info.project.name}`
        await gotoHydrated(author, `/creator/new?type=${type}`)
        await author.getByTestId('content-title-input').fill(title)
        await author.getByTestId('content-summary-input').fill('真实浏览器投稿和修订验收。')
        await author.getByTestId('content-body-input').locator('[contenteditable=true]').fill('正文说明。')
        await pickMedia(author, 'content-cover-asset', '975101')
        await fillContent(author, type)
        const created = await action(author, 'POST', '/api/v1/content/articles', () => author.getByTestId('editor-save').click())
        const id = String(created.articleId)
        await expect(author).toHaveURL(new RegExp(`/creator/${id}$`))
        expect((await request.get(`${baseURL}/api/v1/content/articles/${id}`)).status()).toBe(404)
        await expect(author.getByTestId('editor-submit')).toBeEnabled()
        await action(author, 'PUT', `/api/v1/content/articles/${id}`, () => author.getByTestId('editor-submit').click())
        const edit = (await (await author.request.get(`/api/v1/content/articles/${id}/edit`)).json()).data.article
        expect(edit.status).toBe('IN_REVIEW')
        expect((await request.get(`${baseURL}/api/v1/content/articles/${id}`)).status()).toBe(404)
        await gotoHydrated(reviewer, `/admin/content?review=${id}`)
        await expect(reviewer.getByTestId('review-workbench')).toContainText(title)
        await action(reviewer, 'POST', `/api/v1/admin/content/${id}/review`, () => reviewer.getByTestId('review-approve').click())
        const published = (await (await request.get(`${baseURL}/api/v1/content/articles/${id}`)).json()).data
        expect(published.status).toBe('PUBLISHED')
        expect(published.title).toBe(title)
        await gotoHydrated(author, `/${type === 'GAME' ? 'games' : type.toLowerCase()}/${id}`)
        await expect(author.getByRole('heading', { level: 1 })).toContainText(title)

        await gotoHydrated(author, `/creator/${id}`)
        await expect(author.getByTestId('content-title-input')).toHaveValue(title)
        const revisedTitle = `${title} 修订`
        await author.getByTestId('content-title-input').fill(revisedTitle)
        await expect(author.getByTestId('content-title-input')).toHaveValue(revisedTitle)
        await action(author, 'PUT', `/api/v1/content/articles/${id}`, () => author.getByTestId('editor-submit').click())
        expect((await (await request.get(`${baseURL}/api/v1/content/articles/${id}`)).json()).data.title).toBe(title)
        await gotoHydrated(reviewer, `/admin/content?review=${id}`)
        await expect(reviewer.getByTestId('review-version-proposed')).toBeVisible()
        await reviewer.getByTestId('review-reject').click()
        await reviewer.getByTestId('review-reason-text').fill('请核对新标题。')
        await action(reviewer, 'POST', `/api/v1/admin/content/${id}/review`, () => reviewer.getByTestId('review-reason-confirm').click())
        expect((await (await request.get(`${baseURL}/api/v1/content/articles/${id}`)).json()).data.title).toBe(title)
        await reloadHydrated(author)
        await expect(author.getByTestId('editor-review-notice')).toContainText('请核对新标题。')
        await action(author, 'PUT', `/api/v1/content/articles/${id}`, () => author.getByTestId('editor-submit').click())
        await gotoHydrated(reviewer, `/admin/content?review=${id}`)
        await action(reviewer, 'POST', `/api/v1/admin/content/${id}/review`, () => reviewer.getByTestId('review-approve').click())
        const revised = (await (await request.get(`${baseURL}/api/v1/content/articles/${id}`)).json()).data
        expect(revised.title).toBe(revisedTitle)
        expect(revised.content).toEqual(published.content)
        const history = (await (await reviewer.request.get(`/api/v1/admin/content/${id}/review`)).json()).data.history
        expect(history).toHaveLength(3)
        const replay = await reviewer.request.post(`/api/v1/admin/content/${id}/review`, {
          headers: { 'X-EUFrame-CSRF': '1' }, data: { action: 'approve', version: edit.version }
        })
        expect(replay.status()).toBe(409)
        const unauthorized = await author.request.post(`/api/v1/admin/content/${id}/review`, {
          headers: { 'X-EUFrame-CSRF': '1' }, data: { action: 'approve', version: revised.version }
        })
        expect(unauthorized.status()).toBe(403)
      })
    }
    expect(errors).toEqual([])
  } finally { await reviewerContext.close() }
})
