import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { readResponseText } from '../fixtures/live-action'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(!process.env.EUFRAME_E2E_MAILBOX_URL, 'Requires the loopback SMTP inbox and isolated identity database')

async function emailCode(request: APIRequestContext, email: string, subject: string): Promise<string> {
  let text = ''
  await expect.poll(async () => {
    const response = await request.get(`${process.env.EUFRAME_E2E_MAILBOX_URL}/messages`, {
      headers: { 'X-Test-Inbox': process.env.EUFRAME_E2E_MAILBOX_TOKEN! }
    })
    expect(response.ok()).toBe(true)
    const messages = await response.json() as { recipients: string[]; subject: string; body: string }[]
    text = messages.find(message => message.recipients.includes(email) && message.subject.includes(subject))?.body ?? ''
    return /验证码：(\d{6})/.test(text)
  }).toBe(true)
  return /验证码：(\d{6})/.exec(text)![1]!
}

async function submit(page: Page, path: string, click: () => Promise<void>, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === path, { timeout: 15_000 }),
    click()
  ])
  expect(response.status(), await readResponseText(response)).toBe(status)
  return response
}

test('email registration, protected email change and password recovery revoke old sessions', async ({ page, browser, request, baseURL }, info) => {
  test.setTimeout(120_000)
  page.setDefaultTimeout(15_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const email = `acceptance-identity-${device}@example.test`
  const changedEmail = `acceptance-changed-${device}@example.test`
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  await gotoWithLoginDialog(page)
  await page.getByTestId('auth-dialog').getByTestId('auth-link-register').click()
  await page.getByTestId('auth-register-username').fill(`identity-${device}`)
  await page.getByTestId('auth-register-nickname').fill(`邮箱验收 ${device}`)
  await page.getByTestId('auth-register-email').fill(email)
  await page.getByTestId('auth-register-password').fill('FixturePassword1234')
  await page.getByTestId('auth-register-confirm').fill('FixturePassword1234')
  await submit(page, '/api/v1/auth/register/code', () => page.getByTestId('auth-register-code-send').click(), 204)
  const registerCode = await emailCode(request, email, '注册验证码')
  await page.getByTestId('auth-register-code-input').fill(String((Number(registerCode) + 1) % 1_000_000).padStart(6, '0'))
  await submit(page, '/api/v1/auth/register', () => page.getByTestId('auth-register-form').locator('button[type=submit]').click(), 400)
  await page.getByTestId('auth-register-code-input').fill(registerCode)
  await submit(page, '/api/v1/auth/register', () => page.getByTestId('auth-register-form').locator('button[type=submit]').click(), 201)
  await expect(page).toHaveURL(/\/$/)
  const registered = (await (await page.request.get('/api/v1/me/profile')).json()).data
  expect(registered.email).toBe(email)
  expect(registered.nickname).toBe(`邮箱验收 ${device}`)
  expect(registered.username).toBe(`identity-${device}`)

  await page.goto('/account/security')
  await page.getByTestId('account-security-email-action').click()
  await page.getByTestId('account-email-new').fill(changedEmail)
  await submit(page, '/api/v1/me/email/code', () => page.getByTestId('account-email-code-send').click(), 204)
  await page.getByTestId('account-email-code-input').fill(await emailCode(request, changedEmail, '更换邮箱验证码'))
  await page.getByTestId('account-email-password').fill('IncorrectPassword1234')
  await submit(page, '/api/v1/me/email', () => page.getByTestId('account-email-confirm').click(), 400)
  expect((await (await page.request.get('/api/v1/me/profile')).json()).data.email).toBe(email)
  await page.getByTestId('account-email-password').fill('FixturePassword1234')
  await submit(page, '/api/v1/me/email', () => page.getByTestId('account-email-confirm').click())
  await expect(page.getByTestId('account-email-dialog')).toHaveCount(0)
  expect((await (await page.request.get('/api/v1/me/profile')).json()).data.email).toBe(changedEmail)

  const recoveryContext = await browser.newContext({ baseURL, locale: 'zh-CN', viewport: page.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) })
  try {
    const recovery = await recoveryContext.newPage()
    recovery.setDefaultTimeout(15_000)
    recovery.on('pageerror', error => errors.push(error.message))
    await gotoWithLoginDialog(recovery)
    await recovery.getByTestId('auth-dialog').getByTestId('auth-link-forgot-password').click()
    await recovery.getByTestId('auth-reset-email').fill(changedEmail)
    await submit(recovery, '/api/v1/auth/password/reset/code', () => recovery.getByTestId('auth-reset-send').click(), 204)
    const resetCode = await emailCode(request, changedEmail, '找回密码验证码')
    await recovery.getByTestId('auth-reset-code-input').fill(resetCode)
    await recovery.getByTestId('auth-reset-password').fill('RecoveredPassword5678')
    await recovery.getByTestId('auth-reset-confirm').fill('RecoveredPassword5678')
    await submit(recovery, '/api/v1/auth/password/reset', () => recovery.getByTestId('auth-reset-submit').click(), 204)
    await expect(recovery.getByTestId('auth-reset-done')).toBeVisible()
    expect((await page.request.get('/api/v1/me/profile')).status()).toBe(401)
    const replay = await recovery.request.post('/api/v1/auth/password/reset', {
      headers: { 'X-EUFrame-CSRF': '1' }, data: { email: changedEmail, code: resetCode, password: 'ReplayedPassword5678' }
    })
    expect(replay.status()).toBe(400)
    await loginLiveFixture(recovery, changedEmail, 'RecoveredPassword5678')
    expect((await (await recovery.request.get('/api/v1/me/profile')).json()).data.email).toBe(changedEmail)
    expect(errors).toEqual([])
  } finally { await recoveryContext.close() }
})
