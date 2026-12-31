import { expect, test } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable backend')

test('author saves, edits and publishes a draft, manages replies, then deletes the topic', async ({ page, context }, info) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await loginLiveFixture(page)
  const response = await context.request.get('/api/v1/forum/boards')
  expect(response.status()).toBe(200)
  const boards = (await response.json()).data as Array<{ slug: string, name: string, postAccess: string }>
  const board = boards.find(item => ['ALL', 'SIGNIN'].includes(item.postAccess))!
  expect(board).toBeDefined()

  await page.goto('/creator/new?type=FORUM')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('editor-board').getByRole('combobox').click()
  await page.getByRole('option', { name: board.name, exact: true }).click()
  const title = `论坛创作验收 ${info.project.name}`
  await page.getByTestId('editor-title').fill(title)
  const editor = page.getByTestId('editor-content').locator('[contenteditable="true"]')
  await editor.fill('初始草稿正文。')
  await editor.press('End')
  await editor.press('Enter')
  await editor.evaluate((element) => {
    const clipboard = new DataTransfer()
    clipboard.setData('text/html', '<div data-hide="reply"><p>回复后阅读。</p></div>')
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: clipboard }))
  })
  await expect(editor.locator('[data-hide="reply"]')).toHaveText('回复后阅读。')
  await page.getByTestId('editor-poll-toggle').check()
  await page.getByPlaceholder('选项 1').fill('第一项')
  await page.getByPlaceholder('选项 2').fill('第二项')
  await page.getByTestId('editor-poll-duration').getByRole('combobox').click()
  await page.getByRole('option', { name: '7 天', exact: true }).click()
  const cover = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const draw = canvas.getContext('2d')!
    draw.fillStyle = '#4568ab'
    draw.fillRect(0, 0, 64, 64)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  const choosing = page.waitForEvent('filechooser')
  await page.getByTestId('editor-cover-upload').click()
  await (await choosing).setFiles({ name: 'forum-cover.png', mimeType: 'image/png', buffer: Buffer.from(cover, 'base64') })
  const coverImage = page.locator('.forum-field-cover img')
  await expect(coverImage).toHaveAttribute('src', /\/api\/v1\/media\/\d+\/content$/)
  const coverUrl = await coverImage.getAttribute('src')
  const creating = page.waitForResponse(reply => reply.url().endsWith('/api/v1/forum/topics') && reply.request().method() === 'POST')
  await page.getByTestId('editor-save-draft').click()
  const created = await creating
  expect(created.status(), await created.text()).toBe(201)
  const createdTopic = (await created.json()).data
  const topicId = String(createdTopic.id)
  expect(createdTopic.poll.endAt).toBeTruthy()
  await expect(page).toHaveURL(/\/creator\/topics$/)
  await page.getByTestId('creator-topics-tab-DRAFT').click()
  const draft = page.getByTestId('creator-topic-row').filter({ hasText: title })
  await expect(draft).toHaveCount(1)
  await draft.getByTestId('creator-topic-edit').click()
  await expect(page.getByTestId('editor-title')).toHaveValue(title)
  await expect(page.getByTestId('editor-content')).toContainText('初始草稿正文。')
  await expect(page.getByTestId('editor-poll-duration').getByRole('combobox')).toContainText('保留原截止时间')
  await expect(coverImage).toHaveAttribute('src', coverUrl!)
  const publishedTitle = `${title} 已修改`
  await page.getByTestId('editor-title').fill(publishedTitle)
  await editor.getByText('初始草稿正文。', { exact: true }).click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await page.keyboard.insertText('编辑后发布的正文。')
  await page.getByTestId('editor-submit').click()
  await expect(page).toHaveURL(new RegExp(`/community/topic/${topicId}$`))
  await expect(page.getByTestId('forum-topic-heading').getByRole('heading', { level: 1 })).toHaveText(publishedTitle)
  await expect(page.getByTestId('forum-topic-cover').getByRole('img')).toHaveAttribute('src', coverUrl!)
  await expect(page.getByTestId('forum-rich-text')).toContainText('编辑后发布的正文。')
  const published = await context.request.get(`/api/v1/forum/topics/${topicId}`)
  const persisted = (await published.json()).data
  expect(persisted.poll.endAt).toBe(createdTopic.poll.endAt)
  expect(persisted.contentHtml).toContain('<div data-hide="reply"><p>回复后阅读。</p></div>')

  const follow = page.getByTestId('forum-board-card').getByTestId('board-follow-button')
  await expect(follow).toHaveText('关注版块')
  await follow.click()
  await expect(follow).toHaveText('已关注')
  await page.reload()
  await expect(follow).toHaveText('已关注')
  await follow.click()
  await expect(follow).toHaveText('关注版块')

  const comments = page.getByTestId('forum-comment-panel')
  await comments.getByTestId('comment-input').fill('论坛完整流程验收回复。')
  await comments.getByTestId('comment-submit').click()
  const reply = comments.getByTestId('comment-item').filter({ hasText: '论坛完整流程验收回复。' })
  await expect(reply).toHaveCount(1)
  const liking = page.waitForResponse(result => result.request().method() === 'PUT' && /\/replies\/\d+\/reactions\/like$/.test(result.url()))
  await reply.getByTestId('comment-like-button').click()
  expect((await liking).status()).toBe(200)
  await page.reload()
  await expect(reply).toHaveCount(1)
  await reply.getByTestId('comment-delete-button').click()
  await page.getByTestId('forum-confirm-submit').click()
  await expect(reply).toHaveCount(0)

  await page.getByTestId('forum-topic-delete').click()
  await page.getByTestId('forum-confirm-submit').click()
  await expect(page).toHaveURL(/\/community$/)
  expect((await context.request.get(`/api/v1/forum/topics/${topicId}`)).status()).toBe(404)
  await page.goto('/creator/topics')
  await expect(page.getByTestId('creator-topics-loading')).toHaveCount(0)
  await expect(page.getByTestId('creator-topic-row').filter({ hasText: publishedTitle })).toHaveCount(0)
  expect(errors).toEqual([])
})
