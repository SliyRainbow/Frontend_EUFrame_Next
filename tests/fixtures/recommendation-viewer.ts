import { expect, type Page } from '@playwright/test'
import { mockAuthenticatedBackground } from './authenticated-background'

/** Establish a browser-only viewer without creating accounts or writing to the live backend. */
export async function signInRecommendationViewer(page: Page, redirect: string) {
  const user = { id: '43', username: 'discovery-viewer', nickname: '推荐测试用户', role: 'USER', level: 2,
    experience: 100, followerCount: 0, followingCount: 0, contentCount: 0, avatarUrl: null }
  let signedIn = false
  await mockAuthenticatedBackground(page)
  await page.route('**/api/users/me', route => route.fulfill({ status: signedIn ? 200 : 401,
    contentType: 'application/json', body: JSON.stringify({ code: signedIn ? 200 : 401, data: signedIn ? user : null }) }))
  await page.route('**/api/auth/login', route => {
    signedIn = true
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: user }) })
  })
  await page.route('**/api/messages/**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"total":0,"content":[]}}' }))
  await page.route('**/api/recommendations/interests', route => route.fulfill({ contentType: 'application/json',
    body: '{"code":200,"data":{"options":[],"declared":[],"onboardingPending":false}}' }))
  await page.goto('/auth/login?redirect=' + encodeURIComponent(redirect))
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill(user.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(url => url.pathname === new URL(redirect, 'http://example.test').pathname)
}
