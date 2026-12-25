import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

test('editors curate channel Hero picks, write recommendations, resolve conflicts, and preserve author summaries', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  await mockAuthenticatedBackground(page)

  const id = '9007199254740993'
  let signedIn = false
  let version = 4
  let conflict = false
  let curatedItems: Array<{
    position: number
    articleId: string
    title: string
    summary: string
    coverUrl: string | null
    authorId: string
    authorUsername: string
    authorNickname: string
    status: string
    visibility: string
    rating: string
    available: boolean
    recommendation: string
  }> = []
  const writes: Array<{ version: number; items: Array<{ articleId: string; recommendation: string }> }> = []

  const profile = {
    id: '42',
    username: 'editor',
    nickname: '内容编辑',
    email: 'editor@example.test',
    role: 'EDITOR',
    createdAt: '2026-11-01T00:00:00Z',
    level: 1,
    experience: 0,
    avatar: null,
    bio: null
  }
  await page.route('**/api/v1/me/profile', route => route.fulfill({ status: signedIn ? 200 : 401,
    contentType: 'application/json',
    body: JSON.stringify(signedIn ? { data: profile } : apiProblem(401, "api.authentication_required", '请先登录'))
  }))
  await page.route('**/api/v1/auth/login', async route => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: { id: '42', username: 'editor', nickname: '内容编辑', avatar: null } })
    })
  })

  const work = {
    id,
    type: 'GAME',
    status: 'PUBLISHED',
    title: '推荐语编辑测试作品',
    summary: '作者的原始作品简介',
    coverUrl: null,
    authorId: '7',
    authorUsername: 'author',
    authorNickname: '作者',
    viewCount: 10,
    likeCount: 2,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-17T00:00:00Z',
    rejectionReason: null,
    revisionStatus: null
  }
  const paged = (content: unknown[]) => ({
    content,
    totalElements: content.length,
    totalPages: 1,
    size: 20,
    number: 0,
    first: true,
    last: true
  })

  await page.route('**/api/v1/admin/content/reviews**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ data: paged([]) })
  }))
  await page.route('**/api/v1/admin/content**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ data: paged([work]) })
  }))
  await page.route('**/api/v1/admin/content/highlights**', async route => {
    const type = new URL(route.request().url()).searchParams.get('type') ?? 'VIDEO'
    if (route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON() as { version: number; items: Array<{ articleId: string; recommendation: string }> }
      writes.push(payload)
      if (conflict) {
        conflict = false
        version++
        curatedItems = [{
          position: 1,
          articleId: id,
          title: work.title,
          summary: work.summary,
          coverUrl: null,
          authorId: work.authorId,
          authorUsername: work.authorUsername,
          authorNickname: work.authorNickname,
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          rating: 'GENERAL',
          available: true,
          recommendation: '另一位编辑已经更新的推荐语'
        }]
        await route.fulfill({ status: 409,
          contentType: 'application/problem+json',
          json: apiProblem(409, "api.conflict", "当前分区的精选配置已被其他编辑更新，请重新加载后再保存")
        })
        return
      }
      expect(payload.version).toBe(version)
      version++
      curatedItems = payload.items.map((entry, idx) => ({
        position: idx + 1,
        articleId: entry.articleId,
        title: work.title,
        summary: work.summary,
        coverUrl: null,
        authorId: work.authorId,
        authorUsername: work.authorUsername,
        authorNickname: work.authorNickname,
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        rating: 'GENERAL',
        available: true,
        recommendation: entry.recommendation.trim()
      }))
    }
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: {
          type,
          heroSlotCount: type === 'VIDEO' || type === 'MUSIC' ? 5 : 6,
          version,
          items: type === 'GAME' ? curatedItems : []
        } })
    })
  })

  await gotoWithLoginDialog(page, '/admin/operations/curation?type=game')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('editor')
  await page.getByTestId('auth-login-password').fill('correct-password')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/admin\/operations\/curation\?type=game$/)

  await page.getByTestId('hero-picks-open-picker').click()
  const dialog = page.getByTestId('hero-picks-candidate-dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByTestId(`hero-picks-select-${id}`).click()
  await expect(dialog.getByTestId('hero-picks-candidate-list')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  const input = page.getByTestId(`hero-pick-recommendation-${id}`).locator('textarea')
  await expect(input).toHaveValue('')
  await input.fill('编辑推荐：值得细细体验的友情冒险。')
  await page.getByTestId('hero-picks-save').click()
  await expect.poll(() => writes.length).toBe(1)
  expect(curatedItems[0]?.recommendation).toBe('编辑推荐：值得细细体验的友情冒险。')

  await input.fill('尚未保存的推荐语')
  conflict = true
  await page.getByTestId('hero-picks-save').click()
  await expect(page.getByTestId('hero-picks-conflict-banner')).toBeVisible()
  await expect(input).toHaveValue('尚未保存的推荐语')
  await page.getByTestId('hero-picks-conflict-reload').click()
  await expect(input).toHaveValue('另一位编辑已经更新的推荐语')

  await input.fill('重新确认后的编辑推荐语')
  await page.screenshot({ path: info.outputPath('channel-hero-picks.png'), animations: 'disabled', scale: 'css' })
  await page.getByTestId('hero-picks-save').click()
  await expect.poll(() => writes.length).toBe(3)
  await expect(page.getByTestId(`hero-pick-author-summary-${id}`)).toContainText('作者的原始作品简介')

  await page.getByTestId(`hero-pick-remove-${id}`).click()
  await page.getByTestId('hero-picks-save').click()
  await expect.poll(() => writes.length).toBe(4)
  expect(curatedItems).toHaveLength(0)
})
