import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
const profile = { id: '42', username: 'novel-reader', nickname: '阅读测试用户', role: 'USER', level: 1, experience: 0 }
const date = '2026-11-17T00:00:00Z'
const title = (id: number) => `第 ${id} 章：长夜尽头的来信，与远方的朋友重逢`

async function openReader(page: Page, context: BrowserContext, count: number, current: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(context)
  const chapters = Array.from({ length: count }, (_, index) => ({ id: String(index + 1), position: index, title: title(index + 1), wordCount: 1800, publishedAt: date }))
  let workRequests = 0
  await page.route('**/api/content/articles/1678', route => {
    workRequests++
    return fulfill(route, {
      id: '1678', authorId: '42', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL',
      slug: 'reader-example', title: '【小说】星光与长夜：一段关于友谊与归途的故事', summary: '', bodyHtml: '', version: 1,
      tags: [], taxonomy: [], cover: null, author: { id: '42', displayName: profile.nickname, avatarUrl: null },
      stats: { views: 10, likes: 3, comments: 0, favorites: 0 }, publishedAt: date, updatedAt: date,
      content: { kind: 'LITERATURE', wordCount: count * 1800, readingMinutes: count * 4, chapters }
    })
  })
  await page.route('**/api/content/articles/1678/chapters/*', route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-1))
    return fulfill(route, {
      ...chapters[id - 1], articleId: '1678', updatedAt: date,
      bodyHtml: '<p>星光将信纸放在桌边。窗外的长夜依旧安静，她却已经听见远方朋友归来的脚步声。她展开信纸，读到那些关于友谊、选择与归途的文字。</p>'.repeat(18),
      previousChapterId: id > 1 ? String(id - 1) : null, nextChapterId: id < count ? String(id + 1) : null
    })
  })
  await context.route('**/api/content/documents/resolve?**', route => fulfill(route, null))
  await context.route('**/api/view-history/**', route => fulfill(route, { recorded: true }))
  await context.route('**/api/messages/unread-total', route => fulfill(route, { total: 0 }))
  await context.route('**/api/messages/notifications/unread-count', route => fulfill(route, { total: 0 }))
  let signedIn = false
  await context.route('**/api/users/me', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, body: '{"code":401}' }))
  await context.route('**/api/auth/login', async route => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await page.goto(`/auth/login?redirect=${encodeURIComponent(`/literature/1678/chapters/${current}`)}`)
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill(profile.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('literature-chapter-title')).toHaveText(title(current))
  return { workRequests: () => workRequests }
}

test('reader centers its full width when closed, gives way to the desktop directory and overlays it on mobile', async ({ page, context }, info) => {
  test.setTimeout(60000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1920, height: 1000 })
  const state = await openReader(page, context, 60, 48)
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 10000 })
  const reader = page.getByTestId('literature-chapter-page')
  const surface = page.getByTestId('literature-chapter-surface')
  const toc = page.getByTestId('literature-chapter-toc')
  const list = page.getByTestId('literature-chapter-toc-list')
  const toggle = page.getByTestId('literature-chapter-toc-open')
  const toolbar = page.getByTestId('literature-chapter-toolbar')
  const back = page.getByTestId('literature-chapter-work-link')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 })
      await reader.evaluate(element => { element.closest('[data-testid="app-content"]')!.scrollTop = 400 })
      const wide = await reader.evaluate(element => element.clientWidth >= 1152)
      await expect(toggle).toBeInViewport()
      await expect(back).toBeInViewport()
      const returnBounds = (await back.boundingBox())!
      const toggleBounds = (await toggle.boundingBox())!
      expect(Math.abs(returnBounds.y + returnBounds.height / 2 - toggleBounds.y - toggleBounds.height / 2)).toBeLessThan(1)
      expect(toggleBounds.x).toBeGreaterThanOrEqual(returnBounds.x + returnBounds.width)
      await expect(toc).toBeHidden()
      const readingPosition = () => surface.evaluate(element => {
        const bounds = element.getBoundingClientRect()
        const scroller = element.closest('[data-testid="app-content"]')!
        return { top: bounds.top, left: bounds.left, width: bounds.width, height: bounds.height, scrollTop: scroller.scrollTop }
      })
      const before = await readingPosition()
      const readerBounds = (await reader.boundingBox())!
      expect(Math.abs(before.left + before.width / 2 - readerBounds.x - readerBounds.width / 2)).toBeLessThan(1)
      expect(before.width).toBeCloseTo(Math.min(readerBounds.width, 1024), 0)
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await expect(toc).toBeVisible()
      await expect(toc.locator('..')).toHaveCSS('opacity', '1')
      if (wide) {
        const opened = await readingPosition()
        expect(opened.width).toBeLessThan(before.width)
        expect(opened.left).toBeLessThan(before.left)
        expect(opened.left).toBeCloseTo(readerBounds.x, 0)
        expect(opened.scrollTop).toBeGreaterThan(0)
        expect((await toc.boundingBox())!.x).toBeGreaterThanOrEqual((await surface.boundingBox())!.x + (await surface.boundingBox())!.width)
        expect(await surface.getByTestId('article-rich-text').evaluate(element => element.clientWidth)).toBeGreaterThan(688)
      } else {
        expect(await readingPosition()).toEqual(before)
        const panelBounds = (await toc.boundingBox())!
        const contentBounds = (await surface.boundingBox())!
        expect(panelBounds.x).toBeLessThan(contentBounds.x + contentBounds.width)
        expect(panelBounds.x + panelBounds.width).toBeGreaterThan(contentBounds.x)
        expect(panelBounds.y).toBeLessThan(contentBounds.y + contentBounds.height)
        expect(panelBounds.y + panelBounds.height).toBeGreaterThan(contentBounds.y)
      }
      await expect(page.getByTestId('literature-toc-48')).toHaveAttribute('aria-current', 'page')
      await expect.poll(() => list.evaluate(element => {
        const current = element.querySelector('[aria-current="page"]')!.getBoundingClientRect()
        const frame = element.getBoundingClientRect()
        return current.top >= frame.top && current.bottom <= frame.bottom + 1 && element.scrollHeight > element.clientHeight
      })).toBe(true)
      await expect(reader.locator('[role="dialog"]')).toHaveCount(0)
      await expect(reader.locator('a[href$="#comments"]')).toHaveCount(0)
      expect(await reader.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      expect(await toc.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await page.screenshot({ path: info.outputPath(`reader-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
      await page.getByTestId('literature-toc-48').focus()
      await page.keyboard.press('Escape')
      await expect(toc).toBeHidden()
      await expect(toggle).toBeFocused()
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      const restored = await readingPosition()
      if (wide) {
        expect(restored.left).toBeCloseTo(before.left, 0)
        expect(restored.width).toBeCloseTo(before.width, 0)
        expect(restored.scrollTop).toBeGreaterThan(0)
      } else expect(restored).toEqual(before)
      await page.screenshot({ path: info.outputPath(`reader-${width}-${theme}-closed.png`), scale: 'css', animations: 'disabled' })
    }
  }
  await reader.evaluate(element => {
    const scroller = element.closest('[data-testid="app-content"]')!
    scroller.scrollTop = scroller.scrollHeight
  })
  await expect(toggle).toBeInViewport()
  const endPosition = () => reader.evaluate(element => {
    const scroller = element.closest('[data-testid="app-content"]')!
    return { scrollTop: scroller.scrollTop, scrollHeight: scroller.scrollHeight }
  })
  const atEnd = await endPosition()
  await toggle.click()
  await expect(toc).toBeVisible()
  expect(await endPosition()).toEqual(atEnd)
  await page.getByTestId('literature-chapter-toc-close').click()
  await expect(toc).toBeHidden()
  expect(await endPosition()).toEqual(atEnd)
  await toggle.click()
  await toolbar.click({ position: { x: 1, y: 1 } })
  await expect(toc).toBeHidden()
  await toggle.click()
  await page.getByTestId('literature-toc-49').click()
  await expect(page).toHaveURL(/\/literature\/1678\/chapters\/49$/)
  await expect(page.getByTestId('literature-chapter-title')).toHaveText(title(49))
  await expect(page.getByTestId('literature-toc-49')).toHaveAttribute('aria-current', 'page')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('literature-chapter-next')).toHaveAttribute('href', '/literature/1678/chapters/50')
  await expect(page.getByTestId('literature-chapter-previous')).toHaveAttribute('href', '/literature/1678/chapters/48')
  expect(state.workRequests()).toBe(1)
  expect(errors).toEqual([])
})

test('a single chapter still opens its directory and closes it when the current chapter is selected', async ({ page, context }, info) => {
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 320 : 1024, height: 900 })
  await openReader(page, context, 1, 1)
  const toggle = page.getByTestId('literature-chapter-toc-open')
  const toc = page.getByTestId('literature-chapter-toc')
  await toggle.click()
  await expect(toc).toBeVisible()
  await expect(toc).toContainText('共 1 章')
  await expect(page.getByTestId('literature-toc-1')).toHaveAttribute('aria-current', 'page')
  await page.getByTestId('literature-toc-1').click()
  await expect(toc).toBeHidden()
  await expect(toggle).toBeFocused()
  await toggle.click()
  await page.getByTestId('literature-chapter-toc-close').click()
  await expect(toggle).toBeFocused()
  await expect(toc).toBeHidden()
  await expect(page.getByTestId('literature-chapter-previous')).toHaveCount(0)
  await expect(page.getByTestId('literature-chapter-next')).toHaveCount(0)
  await expect(page.getByTestId('literature-chapter-end')).toBeVisible()
})

test('the directory slides in from the right and respects reduced motion', async ({ page, context }, info) => {
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1920, height: 1000 })
  await openReader(page, context, 60, 48)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const toggle = page.getByTestId('literature-chapter-toc-open')
  const toc = page.getByTestId('literature-chapter-toc')
  await toggle.click()
  await expect.poll(() => toc.evaluate(element => element.getAnimations().some(animation => (
    animation instanceof CSSTransition && animation.transitionProperty === 'transform' && animation.playState === 'running'
  )))).toBe(true)
  const movement = await toc.evaluate(element => {
    const animation = element.getAnimations().find(animation => animation instanceof CSSTransition && animation.transitionProperty === 'transform')
    const effect = animation?.effect
    return effect instanceof KeyframeEffect ? effect.getKeyframes().map(frame => frame.transform) : []
  })
  expect(movement[0]).not.toBe('none')
  expect(movement.at(-1)).toBe('none')
  await expect(toc).toHaveCSS('transform', 'none')
  await page.getByTestId('literature-chapter-toc-close').click()
  await expect(toc).toBeHidden()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await toggle.click()
  await expect(toc).toBeVisible()
  await expect(toc).toHaveCSS('transform', 'none')
  expect(await toc.evaluate(element => element.getAnimations().some(animation => animation instanceof CSSTransition && animation.transitionProperty === 'transform'))).toBe(false)
})
