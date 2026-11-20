import { expect, test } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

test('editors save, reload, clear and resolve a stale recommendation without changing the author summary', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  await mockAuthenticatedBackground(page)
  const id = '9007199254740993'
  let signedIn = false
  let text = ''
  let version = 4
  let conflict = false
  const writes: Array<{ text: string; version: number }> = []
  const profile = { id: '42', username: 'editor', nickname: '内容编辑', email: 'editor@example.test', role: 'EDITOR', createdAt: '2026-11-01T00:00:00Z', level: 1, experience: 0, avatar: null, bio: null }
  await page.route('**/api/users/me', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(signedIn ? { code: 200, data: profile } : { code: 401, message: '请先登录', data: null }) }))
  await page.route('**/api/auth/login', async route => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { id: '42', username: 'editor', nickname: '内容编辑', avatar: null } }) })
  })
  const work = { id, type: 'GAME', status: 'PUBLISHED', title: '推荐语编辑测试作品', summary: '作者的原始作品简介', coverUrl: null, authorId: '7', authorUsername: 'author', authorNickname: '作者', viewCount: 10, likeCount: 2, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-17T00:00:00Z', rejectionReason: null, revisionStatus: null }
  const list = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: 1, size: 20, number: 0, first: true, last: true })
  await page.route('**/api/admin/content/pending**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: list([]) }) }))
  await page.route('**/api/admin/content/list**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: list([work]) }) }))
  await page.route(`**/api/admin/content/${id}/editor-recommendation`, async route => {
    if (route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON()
      expect(Object.keys(payload).sort()).toEqual(['text', 'version'])
      writes.push(payload)
      if (conflict) {
        conflict = false
        text = '另一位编辑已经更新的推荐语'
        version++
        await route.fulfill({ contentType: 'application/json', body: '{"code":409,"message":"作品已更新，请刷新后重新编辑推荐语","data":null}' })
        return
      }
      expect(payload.version).toBe(version)
      text = payload.text.trim()
      version++
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { articleId: id, text, version } }) })
  })
  await page.goto('/auth/login?redirect=/admin/content')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('editor')
  await page.getByTestId('auth-login-password').fill('correct-password')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/admin\/content$/)
  await page.getByText('全部作品', { exact: true }).click()
  const open = page.getByTestId(`work-recommendation-${id}`)
  await open.click()
  const dialog = page.getByTestId('editor-recommendation-dialog')
  const input = dialog.getByTestId('editor-recommendation-text').locator('textarea')
  await expect(input).toHaveValue('')
  await input.fill('编辑推荐：值得细细体验的友情冒险。')
  await dialog.getByTestId('editor-recommendation-save').click()
  await expect(dialog).toBeHidden()
  expect(text).toBe('编辑推荐：值得细细体验的友情冒险。')
  await open.click()
  await expect(input).toHaveValue(text)
  await input.fill('')
  await dialog.getByTestId('editor-recommendation-save').click()
  await expect(dialog).toBeHidden()
  expect(text).toBe('')
  await open.click()
  await input.fill('尚未保存的推荐语')
  conflict = true
  await dialog.getByTestId('editor-recommendation-save').click()
  await expect(dialog).toBeVisible()
  await expect(input).toHaveValue('尚未保存的推荐语')
  await expect(dialog.getByTestId('editor-recommendation-save').locator('button')).toBeDisabled()
  await dialog.getByTestId('editor-recommendation-reload').click()
  await expect(input).toHaveValue('另一位编辑已经更新的推荐语')
  await input.fill('重新确认后的编辑推荐语')
  await page.screenshot({ path: info.outputPath('editor-recommendation-dialog.png'), animations: 'disabled', scale: 'css' })
  await dialog.getByTestId('editor-recommendation-save').click()
  await expect(dialog).toBeHidden()
  expect(writes).toHaveLength(4)
  await expect(page.getByTestId('admin-content-works')).toContainText('作者的原始作品简介')
})
