import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({
  contentType: 'application/json', body: JSON.stringify({ data })
})

test('shared confirmation keeps its theme, focus and pending action at all viewport widths', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await mockAuthenticatedBackground(page)
  let signedIn = false
  const user = { id: '43', username: 'ui-viewer', nickname: '组件测试用户', role: 'USER', level: 2, experience: 100 }
  await page.route('**/api/v1/me/profile', route => signedIn
    ? fulfill(route, user)
    : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, user)
  })
  await page.route('**/api/v1/messages/**', route => fulfill(route, { total: 0, content: [] }))
  await page.route('**/api/v1/recommendations/interests', route => fulfill(route, { options: [], declared: [], onboardingPending: false }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  const topic = { id: '998801', title: '一条用于检查公共确认弹窗的草稿', status: 'DRAFT', boardSlug: 'general', boardName: '讨论区',
    type: 'DISCUSSION', solved: false, excerpt: '', coverImage: '', author: { id: '43', displayName: '作者', avatarUrl: '' },
    labels: [], pinnedScope: 'NONE', featured: false, locked: false, viewCount: 0, replyCount: 0,
    favoriteCount: 0, scoreTotal: 0, lastReplyAt: '', createdAt: '2026-11-10T00:00:00Z' }
  await page.route(/\/api\/v1\/forum\/topics\/mine(?:\?.*)?$/, route => fulfill(route, { items: [topic], pinned: [], nextCursor: null, hasMore: false }))
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  let deletions = 0
  await page.route('**/api/v1/forum/topics/998801', async (route) => {
    deletions++
    await pending
    await fulfill(route, null)
  })
  await gotoWithLoginDialog(page, '/creator/topics')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(user.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(url => url.pathname === '/creator/topics')
  const opener = page.getByTestId('creator-topic-delete')
  const dialog = page.getByTestId('forum-confirm-dialog')
  const confirm = page.getByTestId('forum-confirm-submit')
  const cancel = dialog.locator('md-text-button')
  const widths = info.project.name.includes('mobile') ? [390, 320] : [1440, 1024]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 960 })
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme)
      await opener.click()
      await expect(dialog).toBeVisible()
      await expect(dialog).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(cancel.locator('button')).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(confirm.locator('button')).toBeFocused()
      expect(await dialog.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight
          && element.scrollWidth <= element.clientWidth + 1
      })).toBe(true)
      expect(await confirm.evaluate((element) => {
        const style = getComputedStyle(element)
        return style.getPropertyValue('--md-filled-button-container-color').trim() === style.getPropertyValue('--md-sys-color-error').trim()
      })).toBe(true)
      await expect(dialog).toHaveCSS('opacity', '1')
      await expect(dialog.locator('..')).toHaveCSS('opacity', '1')
      await dialog.screenshot({ path: info.outputPath(`confirm-${width}-${theme}.png`), scale: 'css' })
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(opener).toBeFocused()
    }
  }
  await opener.click()
  await confirm.click()
  await expect(confirm.locator('button')).toBeDisabled()
  await confirm.evaluate(element => (element as HTMLElement).click())
  await expect.poll(() => deletions).toBe(1)
  release()
  await expect(dialog).toHaveCount(0)
  expect(errors).toEqual([])
})
