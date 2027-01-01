import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const account = { id: '42', username: 'privacy-owner', nickname: '隐私设置作者', role: 'USER', level: 2,
  birthday: '2000-03-31', privacy: 'FRIENDS', gender: 'UNKNOWN', contentCount: 0, followingCount: 12, followerCount: 8 }

test('privacy tab contains persistent switches, preserves mutual-only scope and restores failed saves', async ({ page, context }, info) => {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  let failed = false
  let delayRead = false
  let releaseRead = () => {}
  const settings = { followingListPublic: true, followerListPublic: true, birthdayPublic: false, profileVisibility: 'FRIENDS' }
  let collection = 'PRIVATE'
  const changes: unknown[] = []
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, account) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/me/privacy', async (route) => {
    if (route.request().method() === 'PATCH') {
      changes.push(route.request().postDataJSON())
      if (failed) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable') })
      Object.assign(settings, route.request().postDataJSON())
    } else if (delayRead) await new Promise<void>((resolve) => { releaseRead = resolve })
    return fulfill(route, settings)
  })
  await page.route('**/api/v1/collections/default/settings', (route) => {
    if (route.request().method() === 'PUT') collection = route.request().postDataJSON().visibility
    return fulfill(route, { visibility: collection })
  })
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  await page.route('**/api/v1/me/blocks', route => fulfill(route, []))
  await page.route('**/api/v1/messages/notifications/preferences', route => fulfill(route, {}))
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, account)
  })
  await gotoWithLoginDialog(page, '/account/profile')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('privacy-owner')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('account-profile')).toBeVisible()
  await expect(page.getByTestId('collection-visibility')).toHaveCount(0)
  await expect(page.locator('#acc-privacy')).toHaveCount(0)
  const tabs = page.getByTestId('account-section-tabs')
  await expect(tabs.locator('a')).toHaveText(['个人资料', '隐私设置', '账号安全', '开发者应用', '举报与处罚', '收货地址'])
  delayRead = true
  await tabs.getByRole('link', { name: '隐私设置', exact: true }).click()
  const section = page.getByTestId('account-privacy')
  await expect(section.getByTestId('privacy-skeleton')).toBeVisible()
  releaseRead()
  await expect(section.getByTestId('privacy-skeleton')).toHaveCount(0)
  delayRead = false
  const following = page.getByTestId('privacy-followingListPublic')
  await expect(following).toHaveJSProperty('selected', true)
  await expect(page.getByTestId('privacy-profile-visibility')).toContainText('互关')
  await following.click()
  await expect.poll(() => settings.followingListPublic).toBe(false)
  await expect(section.getByRole('status')).toHaveText('隐私设置已保存')
  const birthday = page.getByTestId('privacy-birthdayPublic')
  await birthday.focus()
  await page.keyboard.press('Space')
  await expect.poll(() => settings.birthdayPublic).toBe(true)
  await page.getByTestId('privacy-collectionPublic').click()
  await expect.poll(() => collection).toBe('PUBLIC')
  failed = true
  await page.getByTestId('privacy-followerListPublic').click()
  await expect(section.getByRole('alert')).toContainText('已恢复原设置')
  await expect(page.getByTestId('privacy-followerListPublic')).toHaveJSProperty('selected', true)
  expect(changes).toEqual([{ followingListPublic: false }, { birthdayPublic: true }, { followerListPublic: false }])
  failed = false
  await section.getByRole('alert').getByText('重试', { exact: true }).click()
  await expect(section.getByRole('alert')).toHaveCount(0)

  for (const width of info.project.name.includes('mobile') ? [320, 412] : [1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 })
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /light/)
      expect(await section.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      for (const control of await section.locator('md-switch').all()) {
        await expect(control).toBeVisible()
        expect(await control.evaluate((element) => {
          const label = element.closest('label')!.getBoundingClientRect()
          const rect = element.getBoundingClientRect()
          return rect.right <= label.right + 1 && rect.left >= label.left
        })).toBe(true)
      }
      await section.screenshot({ path: info.outputPath(`privacy-${width}-${theme}.png`), scale: 'css' })
    }
  }
  await tabs.getByRole('link', { name: '个人资料', exact: true }).click()
  await tabs.getByRole('link', { name: '隐私设置', exact: true }).click()
  await expect(following).toHaveJSProperty('selected', false)
  await expect(birthday).toHaveJSProperty('selected', true)
})

test('private social lists are explained without requesting their members', async ({ page, context }) => {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  const visitor = { id: '43', username: 'privacy-visitor', nickname: '访客', role: 'USER' }
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, visitor) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, visitor)
  })
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  let listRequests = 0
  await page.route('**/api/v1/users/42', route => fulfill(route, { ...account, followingListVisible: false, followerListVisible: false, birthday: null, birthdayMonthDay: null }))
  await page.route(/\/api\/v1\/users\/42\/(following|followers)(?:\?.*)?$/, (route) => {
    listRequests++
    return route.fulfill({ status: 403, contentType: 'application/problem+json', json: apiProblem(403, 'api.forbidden') })
  })
  await gotoWithLoginDialog(page, '/user/42?tab=following')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('privacy-visitor')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  for (const list of ['following', 'followers']) {
    await page.getByTestId(`user-home-tab-${list}`).click()
    await expect(page.getByTestId('empty-state')).toContainText(list === 'following' ? '未公开关注列表' : '未公开粉丝列表')
    await expect(page.getByTestId('profile-birthday')).toHaveCount(0)
  }
  expect(listRequests).toBe(0)
})
