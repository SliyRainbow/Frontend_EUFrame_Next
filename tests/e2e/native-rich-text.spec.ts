import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const body = '<h2>Reading notes</h2><p>Introduction.</p><details><summary>Permission details</summary><div data-details-body=""><p>Full permission text.</p></div></details><p>Ending: <span data-spoiler="">Hidden ending</span>.</p>'
const response = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

async function signIn(page: Page, context: BrowserContext, target: string) {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  const profile = { id: '42', username: 'native-author', nickname: 'Native author', role: 'USER', level: 1, experience: 0 }
  await context.route('**/api/v1/me/profile', route => signedIn ? response(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await context.route('**/api/v1/messages/unread', route => response(route, { total: 0 }))
  await context.route('**/api/v1/messages/notifications/unread', route => response(route, { total: 0 }))
  await context.route('**/api/v1/me/history/**', route => response(route, { recorded: true }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await response(route, profile)
  })
  await gotoWithLoginDialog(page, target)
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('native-author')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

function article(bodyHtml: string) {
  return { id: '678', authorId: '42', type: 'GAME', status: 'DRAFT', visibility: 'PUBLIC',
    title: 'Native formatting', summary: '', bodyHtml, rating: 'GENERAL', version: 0, tags: [], taxonomy: [], cover: null,
    publishedAt: '2026-11-08T00:00:00Z', updatedAt: '2026-11-08T00:00:00Z',
    author: { id: '42', displayName: 'Native author', avatarUrl: null }, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    content: { kind: 'GAME', developer: 'Studio', engine: '', releaseDate: null, releases: [] },
    downloads: { resources: [], ebookPolicy: 'ALLOW', ebookAllowed: true } }
}

test('authors create, rename and save native disclosures and spoilers', async ({ page, context }, info) => {
  const current = article('<p>Hidden ending</p>')
  await page.route('**/api/v1/content/articles/678/edit', route => response(route, { article: current, revision: null, rejectionReason: null }))
  await page.route('**/api/v1/content/taxonomy?**', route => response(route, { terms: [] }))
  let saved = ''
  await page.route('**/api/v1/content/articles/678', (route) => {
    saved = route.request().postDataJSON().bodyHtml
    current.bodyHtml = saved
    current.version++
    return response(route, { articleId: '678', version: current.version })
  })
  await signIn(page, context, '/creator/678')
  const editor = page.getByTestId('content-body-input').locator('[contenteditable="true"]').first()
  await expect(editor).toBeVisible()
  await editor.click()
  await editor.press('ControlOrMeta+A')
  await page.getByTestId('content-body-input-spoiler').click()
  await page.getByTestId('content-body-input-collapse').click()
  await page.getByTestId('content-body-input-collapse-title').fill('Permission details')
  await page.getByTestId('editor-save').click()
  await expect.poll(() => saved).toContain('<details>')
  expect(saved).toContain('<summary>Permission details</summary>')
  expect(saved).toContain('data-spoiler=""')
  expect(saved).not.toContain('[collapse')
  await expect(editor.locator('summary input')).toHaveValue('Permission details')
  await expect(editor.locator('[data-spoiler]')).toHaveText('Hidden ending')
  await page.getByTestId('content-body-input-field').screenshot({ path: info.outputPath('native-editor.png') })
})

test('readers expand native details and reveal spoiler text with pointer and keyboard', async ({ page, context }, info) => {
  await page.route('**/api/v1/content/articles/678', route => response(route, { ...article(body), status: 'PUBLISHED' }))
  await page.route('**/api/v1/interaction/articles/678/status', route => response(route, { liked: false }))
  await page.route('**/api/v1/collections/articles/678/status', route => response(route, { collected: false }))
  await page.route('**/api/v1/interaction/articles/678/comments?**', route => response(route, { items: [], nextCursor: null, hasMore: false }))
  await page.route('**/api/v1/recommendations/related/678?**', route => response(route, []))
  await signIn(page, context, '/games/678')
  const reader = page.getByTestId('article-rich-text').first()
  await expect(reader.locator('summary')).toHaveText('Permission details')
  await expect(reader.getByText('Full permission text.')).toBeHidden()
  const spoiler = reader.locator('[data-spoiler]')
  await expect(spoiler).toHaveAttribute('aria-expanded', 'false')
  await expect(spoiler).toHaveCSS('color', 'rgba(0, 0, 0, 0)')
  await reader.screenshot({ path: info.outputPath('native-reader-closed.png') })
  await reader.locator('summary').click()
  await expect(reader.getByText('Full permission text.')).toBeVisible()
  await spoiler.click()
  await expect(spoiler).toHaveAttribute('aria-expanded', 'true')
  await spoiler.focus()
  await spoiler.press('Enter')
  await expect(spoiler).toHaveAttribute('aria-expanded', 'false')
  await spoiler.press('Space')
  await expect(spoiler).toHaveAttribute('aria-expanded', 'true')
  await reader.screenshot({ path: info.outputPath('native-reader-open.png') })
  expect(await reader.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
})
