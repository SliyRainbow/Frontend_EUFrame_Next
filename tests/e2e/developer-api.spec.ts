import { expect, test } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable Spring integration stack')
test.use({ locale: 'zh-CN' })

test('an owner manages an application and signs into the official client with first-party credentials', async ({ page, request }, info) => {
  const username = `developer_${info.project.name.includes('mobile') ? 'mobile' : 'desktop'}`
  const password = 'FixturePassword1234'
  await gotoWithLoginDialog(page, '/account/applications')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(username)
  await page.getByTestId('auth-login-password').fill(password)
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/account\/applications$/)
  await expect(page.getByText('还没有注册应用')).toBeVisible()
  const name = page.getByLabel('应用名称')
  await name.click()
  await name.fill('目录客户端')
  await expect(name).toHaveValue('目录客户端')
  await page.getByRole('button', { name: '注册应用' }).click()
  const panel = page.getByTestId('application-credential')
  await expect(panel).toBeVisible()
  const [id, secret] = await panel.locator('code').allTextContents()
  const issued = await request.post('/api/oauth/token', {
    headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64') },
    form: { grant_type: 'client_credentials', scope: 'catalog:read' }
  })
  expect(issued.status()).toBe(200)
  const appAuth = { Authorization: 'Bearer ' + (await issued.json()).access_token }
  expect((await request.get('/api/v1/articles', { headers: appAuth })).status()).toBe(200)
  await page.getByRole('button', { name: '已保存' }).click()
  await expect(panel).toHaveCount(0)
  await info.attach('developer-applications', { body: await page.screenshot(), contentType: 'image/png' })
  await page.getByRole('button', { name: '轮换密钥' }).click()
  await page.getByTestId('confirm-submit').click()
  await expect(panel).toBeVisible()
  expect((await request.get('/api/v1/articles', { headers: appAuth })).status()).toBe(401)
  await page.getByRole('button', { name: '已保存' }).click()
  await page.getByRole('button', { name: '删除应用' }).click()
  await page.getByTestId('confirm-submit').click()
  await expect(page.getByText('还没有注册应用')).toBeVisible()

  const native = await request.post('/api/v1/auth/native/sessions', { data: { account: username, password } })
  expect(native.status()).toBe(200)
  expect(native.headers()['set-cookie']).toBeUndefined()
  expect(native.headers()['location']).toBeUndefined()
  const session = (await native.json()).data
  const profile = await request.get('/api/v1/me/profile', { headers: { Authorization: 'Bearer ' + session.accessToken } })
  expect((await profile.json()).data.username).toBe(username)
  const rotation = await request.post('/api/v1/auth/native/sessions/refresh', { data: { refreshToken: session.refreshToken } })
  expect(rotation.status()).toBe(200)
  const next = (await rotation.json()).data
  expect(next.refreshToken).not.toBe(session.refreshToken)
  expect((await request.post('/api/v1/auth/native/sessions/revoke', { data: { refreshToken: next.refreshToken } })).status()).toBe(204)
  expect((await request.get('/api/v1/me/profile', { headers: { Authorization: 'Bearer ' + next.accessToken } })).status()).toBe(401)
})
