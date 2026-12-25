import { expect, type Page } from '@playwright/test'
import { apiProblem } from './api-problem'
import { mockAuthenticatedBackground } from './authenticated-background'
import { gotoWithLoginDialog } from './auth-dialog'

/** Establish a browser-only viewer without creating accounts or writing to the live backend. */
export async function signInRecommendationViewer(page: Page, redirect: string) {
  const user = { id: '43', username: 'discovery-viewer', nickname: '推荐测试用户', role: 'USER', level: 2,
    experience: 100, followerCount: 0, followingCount: 0, contentCount: 0, avatarUrl: null }
  let signedIn = false
  // The calling test owns recommendation responses and may have registered them already.
  await mockAuthenticatedBackground(page, () => {}, { homeRecommendations: false })
  await page.route('**/api/v1/me/profile', route => signedIn
    ? route.fulfill({ json: { data: user } })
    : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/auth/login', route => {
    signedIn = true
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: user }) })
  })
  await page.route('**/api/v1/messages/**', route => route.fulfill({ contentType: 'application/json', body: "{\"data\":{\"total\":0,\"content\":[]}}" }))
  await page.route('**/api/v1/recommendations/interests', route => route.fulfill({ contentType: 'application/json',
    body: "{\"data\":{\"options\":[],\"declared\":[],\"onboardingPending\":false}}" }))
  await gotoWithLoginDialog(page, redirect)
  await page.getByTestId('auth-login-account').fill(user.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(url => url.pathname === new URL(redirect, 'http://example.test').pathname)
}
