import { createHash, randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires the disposable Spring integration stack')
test.use({ locale: 'zh-CN' })

test('an owner registers an OAuth PKCE application, authorizes a client via /oauth/authorize, and manages a personal access token', async ({ page, request }, info) => {
  const username = `developer_${info.project.name.includes('mobile') ? 'mobile' : 'desktop'}`
  const password = 'FixturePassword1234'
  const callbackUri = 'https://third-party-reader.example.test/oauth/callback'

  await gotoWithLoginDialog(page, '/account/applications')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(username)
  await page.getByTestId('auth-login-password').fill(password)
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/account\/applications$/)
  await expect(page.getByText('还没有注册应用')).toBeVisible()

  const appNameInput = page.getByLabel('应用名称')
  await appNameInput.click()
  await appNameInput.fill('第三方阅读客户端')
  await expect(appNameInput).toHaveValue('第三方阅读客户端')

  const redirectInput = page.getByLabel(/回调地址白名单/)
  await redirectInput.click()
  await redirectInput.fill(callbackUri)
  await expect(redirectInput).toHaveValue(callbackUri)

  await page.getByRole('button', { name: '注册应用' }).click()

  const panel = page.getByTestId('application-credential')
  await expect(panel).toBeVisible()
  const [clientId, clientSecret] = await panel.locator('code').allTextContents()
  expect(clientId).toBeTruthy()
  expect(clientSecret).toMatch(/^efs_/)
  await page.getByRole('button', { name: '已保存' }).click()
  await expect(panel).toHaveCount(0)

  // Personal Access Token lifecycle
  await page.getByTestId('developer-tab-tokens').click()
  const tokenNameInput = page.getByLabel('令牌名称')
  await tokenNameInput.click()
  await tokenNameInput.fill('自动化测试脚本')
  await expect(tokenNameInput).toHaveValue('自动化测试脚本')
  await page.getByRole('button', { name: '生成令牌' }).click()
  const patPanel = page.getByTestId('personal-token-secret')
  await expect(patPanel).toBeVisible()
  const pat = (await patPanel.locator('code').textContent())?.trim() ?? ''
  expect(pat).toMatch(/^efp_/)
  const patProfile = await request.get('/api/v1/me/profile', { headers: { Authorization: `Bearer ${pat}` } })
  expect(patProfile.status()).toBe(200)
  expect((await patProfile.json()).data.username).toBe(username)
  await page.getByRole('button', { name: '已保存' }).click()
  await page.getByRole('button', { name: '吊销令牌' }).click()
  await page.getByTestId('confirm-submit').click()
  await expect(page.getByText('还没有生成个人访问令牌')).toBeVisible()
  expect((await request.get('/api/v1/me/profile', { headers: { Authorization: `Bearer ${pat}` } })).status()).toBe(401)

  // OAuth 2.0 Authorization Code + PKCE (S256) flow through /oauth/authorize
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  let interceptedRedirect = ''
  await page.route(`${callbackUri}**`, async (route) => {
    interceptedRedirect = route.request().url()
    await route.fulfill({ status: 200, contentType: 'text/plain', body: 'oauth-callback-captured' })
  })

  const authorizeQuery = new URLSearchParams({
    response_type: 'code',
    client_id: clientId!,
    redirect_uri: callbackUri,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state: 'e2e-state-1'
  })
  await page.goto(`/oauth/authorize?${authorizeQuery.toString()}`)
  await expect(page.getByTestId('oauth-authorize-consent')).toBeVisible()
  await info.attach('oauth-consent', { body: await page.screenshot(), contentType: 'image/png' })
  await page.getByTestId('oauth-approve-btn').click()
  await expect.poll(() => interceptedRedirect).toContain('code=efc_')

  const callbackUrl = new URL(interceptedRedirect)
  expect(callbackUrl.searchParams.get('state')).toBe('e2e-state-1')
  const authCode = callbackUrl.searchParams.get('code')!

  const basicHeader = 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const tokenRes = await request.post('/api/oauth/token', {
    headers: { Authorization: basicHeader },
    form: {
      grant_type: 'authorization_code',
      code: authCode,
      redirect_uri: callbackUri,
      code_verifier: codeVerifier
    }
  })
  expect(tokenRes.status()).toBe(200)
  const tokens = await tokenRes.json()
  const oauthAuth = { Authorization: `Bearer ${tokens.access_token}` }
  expect((await request.get('/api/v1/me/profile', { headers: oauthAuth })).status()).toBe(200)
  expect((await request.get('/api/v1/me/applications', { headers: oauthAuth })).status()).toBe(403)

  const rotatedRes = await request.post('/api/oauth/token', {
    headers: { Authorization: basicHeader },
    form: { grant_type: 'refresh_token', refresh_token: tokens.refresh_token }
  })
  expect(rotatedRes.status()).toBe(200)
  const rotated = await rotatedRes.json()
  expect(rotated.refresh_token).not.toBe(tokens.refresh_token)

  expect((await request.post('/api/oauth/revoke', {
    headers: { Authorization: basicHeader },
    form: { token: rotated.refresh_token }
  })).status()).toBe(200)
  expect((await request.get('/api/v1/me/profile', {
    headers: { Authorization: `Bearer ${rotated.access_token}` }
  })).status()).toBe(401)
})
