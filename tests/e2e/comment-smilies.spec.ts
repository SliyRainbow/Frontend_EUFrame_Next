import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const profile = { id: '42', username: 'smiley-reader', nickname: '表情测试用户', role: 'USER', level: 1, points: 0, balance: '0.00' }
const author = { id: '42', displayName: profile.nickname, avatarUrl: '' }
const html = '<p>富文本表情[g=经典/qiang.gif][g=小马/colgate.png] [Ba2+]</p><pre><code>[g=经典/qiang.gif]</code></pre>'

async function login(page: Page, target: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(page)
  let signedIn = false
  await page.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, "api.authentication_required") }))
  await page.route('**/api/v1/users/42', route => fulfill(route, profile))
  await page.route('**/api/v1/system/settings', route => fulfill(route, { content: { allowComments: true } }))
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/api/v1/decorations/appearances**', route => fulfill(route, {}))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/me/history/**', route => fulfill(route, { recorded: true }))
  await page.route('**/api/v1/auth/login', async route => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, profile)
  })
  await gotoWithLoginDialog(page, target)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(profile.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

for (const area of ['article', 'forum'] as const) {
  test(`${area} renders native smilies in rich replies and preserves code`, async ({ page, isMobile }, info) => {
    if (isMobile) await page.setViewportSize({ width: 320, height: 900 })
    if (area === 'article') {
      const row = { id: '11', userId: '42', author: profile.nickname, avatarUrl: '', content: '表情', createdAt: '2026-11-09T00:00:00Z',
        likes: 0, liked: false, replyToUserId: null, replyToUser: null, mentions: [], children: [] }
      await page.route('**/api/v1/content/articles/678', route => fulfill(route, {
        id: '678', authorId: '42', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL', title: '评论表情验收',
        summary: '', bodyHtml: '', version: 1, tags: [], taxonomy: [], cover: null, publishedAt: '2026-11-09T00:00:00Z', updatedAt: '2026-11-09T00:00:00Z',
        author, stats: { views: 0, likes: 0, comments: 3, favorites: 0 }, content: { kind: 'VIDEO', episodes: [] }
      }))
      await page.route('**/api/v1/interaction/articles/678/status', route => fulfill(route, { liked: false }))
      await page.route('**/api/v1/collections/articles/678/status', route => fulfill(route, { collected: false }))
      await page.route('**/api/v1/recommendations/related/678?**', route => fulfill(route, []))
      await page.route('**/api/v1/interaction/articles/678/comments?**', route => fulfill(route, {
        items: [{ ...row, content: '纯文本[g=经典/qiang.gif]' }, { ...row, id: '12', contentHtml: html,
          children: [{ ...row, id: '13', contentHtml: '<p>楼中楼[g=小马/colgate.png]</p>' }] }], nextCursor: null, hasMore: false
      }))
      await login(page, '/video/678')
    } else {
      const reply = { id: '11', floorNo: 1, author, contentHtml: html, replyToUserId: null, replyToUserName: null, accepted: false,
        likeCount: 0, liked: false, highlighted: false, childCount: 1, createdAt: '2026-11-09T00:00:00Z', authorBanned: false, contentMasked: false,
        children: [{ id: '12', floorNo: null, author, contentHtml: '<p>楼中楼[g=小马/colgate.png]</p>', replyToUserId: '42', replyToUserName: profile.nickname,
          accepted: false, likeCount: 0, liked: false, highlighted: false, childCount: 0, children: [], createdAt: '2026-11-09T00:00:00Z' }] }
      await page.route('**/api/v1/forum/boards', route => fulfill(route, []))
      await page.route('**/api/v1/forum/topics/42', route => fulfill(route, {
        id: '42', boardSlug: 'general', boardName: '综合讨论', type: 'DISCUSSION', solved: false, acceptedReplyId: null, status: 'PUBLISHED',
        title: '回复表情验收', contentHtml: '<p>正文</p>', coverImage: '', viewAccess: 'PUBLIC', accessible: true, author,
        labels: [], poll: null, pinnedScope: 'NONE', featured: false, locked: false, viewCount: 0, replyCount: 2, favoriteCount: 0,
        scoreTotal: 0, myScore: 0, favorited: false, createdAt: '2026-11-09T00:00:00Z', authorBanned: false, contentMasked: false
      }))
      await page.route('**/api/v1/forum/topics/42/replies?**', route => fulfill(route, { items: [reply], highlighted: [], nextCursor: null, hasMore: false }))
      await page.route('**/api/v1/forum/topics/42/related**', route => fulfill(route, []))
      await login(page, '/community/topic/42')
    }
    const panel = page.getByTestId('comment-panel')
    await expect(panel).toBeVisible()
    const images = panel.locator('.comment-rich img[data-smiley]')
    await expect(images).toHaveCount(3)
    for (const img of await images.all()) {
      await img.scrollIntoViewIfNeeded()
      await expect.poll(() => img.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
      expect((await img.boundingBox())!.height).toBeLessThanOrEqual(28)
    }
    await expect(panel.locator('pre code')).toHaveText('[g=经典/qiang.gif]')
    await expect(panel).toContainText('[Ba2+]')
    expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await panel.screenshot({ path: info.outputPath(`${area}-smilies.png`), scale: 'css' })
  })
}
