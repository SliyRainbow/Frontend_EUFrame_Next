import { readActionData, readResponseText } from '../fixtures/live-action'
import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_FORUM_REVIEW !== '1', 'Requires the isolated forum review policy and role accounts')

async function action(page: Page, path: string, click: () => Promise<void>, method = 'POST') {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === method
      && new URL(response.url()).pathname === path, { timeout: 15_000 }), click()
  ])
  expect(response.ok(), `${path}: ${await readResponseText(response)}`).toBe(true)
  return readActionData(response)
}

test('board appointment, review, voting, moderation and revocation respect role boundaries', async ({ page: author, browser, baseURL, request }, info) => {
  test.setTimeout(210_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const options = { baseURL, locale: 'zh-CN', viewport: author.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) }
  const adminContext = await browser.newContext(options)
  const moderatorContext = await browser.newContext(options)
  const errors: string[] = []
  try {
    const admin = await adminContext.newPage()
    const moderator = await moderatorContext.newPage()
    for (const page of [author, admin, moderator]) {
      page.setDefaultTimeout(15_000)
      page.on('pageerror', error => errors.push(error.message))
    }
    await loginLiveFixture(admin, `forum_admin_${device}`)
    await loginLiveFixture(moderator, `forum_moderator_${device}`)
    await loginLiveFixture(author, `forum_author_${device}`)
    const moderatorId = (await (await moderator.request.get('/api/v1/me/profile')).json()).data.id
    const authorId = (await (await author.request.get('/api/v1/me/profile')).json()).data.id
    const boardName = `治理验收 ${device}`
    const boardSlug = `governance-${device}`

    await admin.goto('/admin/forum/boards')
    await admin.getByTestId('admin-forum-board-create').click()
    await admin.getByTestId('admin-forum-board-slug').fill(boardSlug)
    await admin.getByTestId('admin-forum-board-name').fill(boardName)
    const boardId = await action(admin, '/api/v1/admin/forum/boards', () => admin.getByTestId('admin-forum-board-save').click())
    await expect(admin.getByTestId('admin-forum-board-dialog')).toHaveCount(0)
    const boardRow = admin.getByTestId('admin-forum-boards-table').getByRole('row').filter({ hasText: boardName })
    await boardRow.getByTestId('admin-forum-board-moderators').click()
    await admin.getByTestId('admin-forum-moderator-search').fill(`forum_moderator_${device}`)
    const candidate = admin.getByTestId('admin-forum-moderator-candidates').locator('li').filter({ hasText: `forum_moderator_${device}` })
    await action(admin, `/api/v1/admin/forum/boards/${boardId}/moderators`, () => candidate.getByRole('button', { name: '任命', exact: true }).click())
    await expect(admin.getByTestId('admin-forum-moderator-list')).toContainText(`forum_moderator_${device}`)
    expect((await moderator.request.get('/api/v1/admin/forum/boards')).status()).toBe(403)

    await author.goto('/creator/new?type=FORUM')
    await expect(author.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
    await author.getByTestId('editor-board').getByRole('combobox').click()
    await author.getByRole('option', { name: boardName, exact: true }).click()
    const title = `投票审核验收 ${device}`
    await author.getByTestId('editor-title').fill(title)
    await author.getByTestId('editor-content').locator('[contenteditable=true]').fill('待审核的投票帖子。')
    await author.getByTestId('editor-poll-toggle').check()
    await author.getByPlaceholder('选项 1', { exact: true }).fill('晨光')
    await author.getByPlaceholder('选项 2', { exact: true }).fill('星空')
    const topic = await action(author, '/api/v1/forum/topics', () => author.getByTestId('editor-submit').click())
    expect(topic.status).toBe('PENDING')
    const topicId = String(topic.id)
    expect((await request.get(`${baseURL}/api/v1/forum/topics/${topicId}`)).status()).toBe(404)
    const unauthorized = await author.request.post(`/api/v1/forum/moderation/topics/${topicId}/review`, {
      headers: { 'X-EUFrame-CSRF': '1' }, data: { approve: true }
    })
    expect(unauthorized.status()).toBe(403)
    await moderator.goto('/community/moderation')
    await moderator.getByTestId('forum-moderation-queue').getByTestId('forum-topic-item').filter({ hasText: title }).click()
    await moderator.getByTestId('moderator-reject').click()
    await moderator.getByTestId('moderator-reason-input').fill('请补充投票说明。')
    await action(moderator, `/api/v1/forum/moderation/topics/${topicId}/review`, () => moderator.getByTestId('forum-confirm-submit').click())
    expect((await (await author.request.get(`/api/v1/forum/topics/${topicId}`)).json()).data.status).toBe('REJECTED')
    await author.goto('/creator/topics')
    await author.getByTestId('creator-topics-tab-REJECTED').click()
    await author.getByTestId('creator-topic-row').filter({ hasText: title }).getByTestId('creator-topic-edit').click()
    await author.getByTestId('editor-content').locator('[contenteditable=true]').fill('已补充说明：请选择喜欢的时间。')
    const resubmitted = await action(author, `/api/v1/forum/topics/${topicId}`, () => author.getByTestId('editor-submit').click(), 'PUT')
    expect(resubmitted.status).toBe('PENDING')
    await moderator.goto('/community/moderation')
    await moderator.getByTestId('forum-moderation-queue').getByTestId('forum-topic-item').filter({ hasText: title }).click()
    await action(moderator, `/api/v1/forum/moderation/topics/${topicId}/review`, () => moderator.getByTestId('moderator-approve').click())
    await expect(moderator.getByTestId('moderator-approve')).toHaveCount(0)
    const outsideBoard = await moderator.request.post('/api/v1/forum/moderation/topics/977501/lock', {
      headers: { 'X-EUFrame-CSRF': '1' }, data: { value: true }
    })
    expect(outsideBoard.status()).toBe(403)

    await author.goto(`/community/topic/${topicId}`)
    await author.getByTestId('poll-option').filter({ hasText: '晨光' }).click()
    const poll = await action(author, `/api/v1/forum/topics/${topicId}/poll/votes`, () => author.getByTestId('poll-submit').click())
    await expect(author.getByTestId('poll-result-row').filter({ hasText: '晨光' })).toContainText('100%')
    const repeat = await author.request.post(`/api/v1/forum/topics/${topicId}/poll/votes`, {
      headers: { 'X-EUFrame-CSRF': '1' }, data: { optionIds: poll.votedOptionIds }
    })
    expect(repeat.status()).toBe(400)
    await author.reload()
    await expect(author.getByTestId('poll-result-row').filter({ hasText: '晨光' })).toContainText('1 · 100%')

    async function menuAction(key: string) {
      await moderator.getByTestId('moderator-menu').click()
      await action(moderator, `/api/v1/forum/moderation/topics/${topicId}/${key}`,
        () => moderator.getByTestId(`moderator-menu-item-${key}`).click())
    }
    await menuAction('pin')
    await menuAction('feature')
    await menuAction('lock')
    const state = (await (await moderator.request.get(`/api/v1/forum/topics/${topicId}`)).json()).data
    expect(state.pinnedScope).toBe('BOARD')
    expect(state.featured).toBe(true)
    expect(state.locked).toBe(true)
    await author.reload()
    await expect(author.getByTestId('comment-submit')).toHaveJSProperty('disabled', true)
    await menuAction('lock')
    await moderator.getByTestId('moderator-menu').click()
    await moderator.getByTestId('moderator-menu-item-takeDown').click()
    await moderator.getByTestId('moderator-reason-input').fill('验收下架退回及恢复。')
    await action(moderator, `/api/v1/forum/moderation/topics/${topicId}/withdraw`, () => moderator.getByTestId('forum-confirm-submit').click())
    await expect(moderator.getByTestId('moderator-restore')).toBeVisible()
    expect((await request.get(`${baseURL}/api/v1/forum/topics/${topicId}`)).status()).toBe(404)
    expect((await (await author.request.get(`/api/v1/forum/topics/${topicId}`)).json()).data.status).toBe('REJECTED')
    await action(moderator, `/api/v1/forum/moderation/topics/${topicId}/restore`, () => moderator.getByTestId('moderator-restore').click())
    expect((await request.get(`${baseURL}/api/v1/forum/topics/${topicId}`)).status()).toBe(200)

    await test.step('report handling, author mute and unmute apply to the actual posting permission', async () => {
      await expect(moderator.getByTestId('forum-topic-heading')).toContainText(title)
      if (device === 'mobile') {
        // 返回帖子顶部，使随滚动隐藏的底部操作栏重新可用。
        await moderator.getByTestId('app-content').evaluate((content) => { content.scrollTop = 0 })
        await expect(moderator.getByTestId('app-footer-dock')).toHaveAttribute('data-hidden', 'false')
      }
      await moderator.getByTestId('article-action-rail').getByRole('button', { name: '举报', exact: true }).click()
      await moderator.getByTestId('report-detail').fill('隔离举报流程验收。')
      expect(await action(moderator, '/api/v1/moderation/reports', () => moderator.getByTestId('report-submit').click())).toBe(true)
      const duplicate = await moderator.request.post('/api/v1/moderation/reports', {
        headers: { 'X-EUFrame-CSRF': '1' }, data: { targetType: 'TOPIC', targetId: topicId, reason: 'SPAM' }
      })
      expect(duplicate.status()).toBe(200)
      expect((await duplicate.json()).data).toBe(true)
      expect((await moderator.request.get('/api/v1/admin/reports')).status()).toBe(403)
      await admin.goto('/admin/reports')
      const reportRow = admin.getByTestId('admin-reports-table').getByRole('row').filter({ hasText: title })
      await expect(reportRow).toHaveCount(1)
      await reportRow.getByTestId('admin-report-resolve').click()
      await admin.getByTestId('admin-report-target-toggle').click()
      await admin.getByTestId('admin-report-mute-toggle').click()
      await admin.getByTestId('admin-report-note').fill('合成举报处置，验证隐藏及禁言。')
      const handled = admin.waitForResponse(response => response.request().method() === 'POST'
        && /\/api\/v1\/admin\/reports\/\d+\/handle$/.test(new URL(response.url()).pathname))
      const muted = admin.waitForResponse(response => response.request().method() === 'POST'
        && new URL(response.url()).pathname === `/api/v1/admin/users/${authorId}/mute`)
      await admin.getByTestId('admin-report-confirm').click()
      expect((await handled).status()).toBe(200)
      expect((await muted).status()).toBe(200)
      await expect(admin.getByTestId('admin-report-dialog')).toHaveCount(0)
      await expect(reportRow).toHaveCount(0)
      expect((await request.get(`${baseURL}/api/v1/forum/topics/${topicId}`)).status()).toBe(404)

      await moderator.reload()
      await action(moderator, `/api/v1/forum/moderation/topics/${topicId}/restore`, () => moderator.getByTestId('moderator-restore').click())
      await author.reload()
      await author.getByTestId('comment-input').fill('禁言期间不应成功的回复。')
      const blockedReply = author.waitForResponse(response => response.request().method() === 'POST'
        && new URL(response.url()).pathname === `/api/v1/forum/topics/${topicId}/replies`)
      await author.getByTestId('comment-submit').click()
      expect((await blockedReply).status()).toBe(403)
      await expect(author.getByTestId('comment-item').filter({ hasText: '禁言期间不应成功的回复。' })).toHaveCount(0)
      const refused = await author.request.post(`/api/v1/forum/topics/${topicId}/replies`, {
        headers: { 'X-EUFrame-CSRF': '1' }, data: { content: '<p>禁言期间的直接请求。</p>' }
      })
      expect(refused.status()).toBe(403)
      await admin.goto(`/admin/users/${authorId}`)
      await expect(admin.getByTestId('admin-user-mute-state')).toContainText('合成举报处置')
      await action(admin, `/api/v1/admin/users/${authorId}/unmute`, () => admin.getByTestId('admin-user-unmute').click())
      await expect(admin.getByTestId('admin-user-mute-state')).toHaveText('当前未禁言')
      await author.reload()
      await author.getByTestId('comment-input').fill('解除禁言后恢复发言。')
      await action(author, `/api/v1/forum/topics/${topicId}/replies`, () => author.getByTestId('comment-submit').click())
      await expect(author.getByTestId('comment-item').filter({ hasText: '解除禁言后恢复发言。' })).toBeVisible()
    })

    await admin.goto('/admin/forum/boards')
    await admin.getByTestId('admin-forum-boards-table').getByRole('row').filter({ hasText: boardName })
      .getByTestId('admin-forum-board-moderators').click()

    await admin.getByTestId('admin-forum-moderator-list').locator('li').filter({ hasText: `forum_moderator_${device}` })
      .getByRole('button', { name: '移除', exact: true }).click()
    await expect(admin.getByTestId('admin-forum-moderator-revoke-dialog')).toBeVisible()
    await action(admin, `/api/v1/admin/forum/boards/${boardId}/moderators/remove`, () =>
      admin.getByTestId('admin-forum-moderator-revoke-confirm').click())
    const revoked = await moderator.request.post(`/api/v1/forum/moderation/topics/${topicId}/feature`, {
      headers: { 'X-EUFrame-CSRF': '1' }, data: { value: false }
    })
    expect(revoked.status()).toBe(403)
    await moderator.reload()
    await expect(moderator.getByTestId('forum-moderator-menu')).toHaveCount(0)
    expect((await (await admin.request.get(`/api/v1/admin/forum/boards/${boardId}/moderators`)).json()).data
      .some((entry: { userId: string }) => String(entry.userId) === String(moderatorId))).toBe(false)
    expect(errors).toEqual([])
  } finally { await adminContext.close(); await moderatorContext.close() }
})
