import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import { sampleTransition } from '../fixtures/css-transition'

test.use({ locale: 'zh-CN' })

const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const profile = { id: '42', username: 'novel-reader', nickname: '阅读测试用户', role: 'USER', level: 1, experience: 0 }
const date = '2026-11-17T00:00:00Z'
const title = (id: number) => `第 ${id} 章：长夜尽头的来信，与远方的朋友重逢`

async function openReader(page: Page, context: BrowserContext, count: number, current: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockAuthenticatedBackground(context)
  const chapters = Array.from({ length: count }, (_, index) => ({ id: String(index + 1), position: index, title: title(index + 1), wordCount: 1800, publishedAt: date }))
  let workRequests = 0
  await page.route('**/api/v1/content/articles/1678', (route) => {
    workRequests++
    return fulfill(route, {
      id: '1678', authorId: '42', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL',
      title: '【小说】星光与长夜：一段关于友谊与归途的故事', summary: '', bodyHtml: '', version: 1,
      tags: [], taxonomy: [], cover: null, author: { id: '42', displayName: profile.nickname, avatarUrl: null },
      stats: { views: 10, likes: 3, comments: 0, favorites: 0 }, publishedAt: date, updatedAt: date,
      content: { kind: 'LITERATURE', wordCount: count * 1800, readingMinutes: count * 4, chapters }
    })
  })
  await page.route('**/api/v1/content/articles/1678/chapters/*', (route) => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-1))
    return fulfill(route, {
      ...chapters[id - 1], articleId: '1678', updatedAt: date,
      bodyHtml: '<p>星光将信纸放在桌边。窗外的长夜依旧安静，她却已经听见远方朋友归来的脚步声。她展开信纸，读到那些关于友谊、选择与归途的文字。</p>'.repeat(18),
      previousChapterId: id > 1 ? String(id - 1) : null, nextChapterId: id < count ? String(id + 1) : null
    })
  })
  await context.route('**/api/v1/content/documents/resolve?**', route => fulfill(route, null))
  await context.route('**/api/v1/me/history/**', route => fulfill(route, { recorded: true }))
  await context.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  let signedIn = false
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await gotoWithLoginDialog(page, `/literature/1678/chapters/${current}`)
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill(profile.username)
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('literature-chapter-title')).toHaveText(title(current))
  return { workRequests: () => workRequests }
}

test('reader uses a generous PC measure and opens an anchored content-layer popover on desktop or bottom sheet on mobile', async ({ page, context }, info) => {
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
  const topbar = page.getByTestId('app-topbar')

  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 1000 })
      await reader.evaluate((element) => { element.closest('[data-testid="app-content"]')!.scrollTop = 400 })
      await expect(toggle).toBeInViewport()
      await expect(back).toBeInViewport()
      const returnBounds = (await back.boundingBox())!
      const toggleBounds = (await toggle.boundingBox())!
      expect(Math.abs(returnBounds.y + returnBounds.height / 2 - toggleBounds.y - toggleBounds.height / 2)).toBeLessThan(1)
      expect(toggleBounds.x).toBeGreaterThanOrEqual(returnBounds.x + returnBounds.width)
      await expect(toc).toBeHidden()

      const readingPosition = () => surface.evaluate((element) => {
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

      expect(await readingPosition()).toEqual(before)
      const panelBounds = (await toc.boundingBox())!
      const topbarBounds = (await topbar.boundingBox())!
      expect(panelBounds.y).toBeGreaterThanOrEqual(topbarBounds.y + topbarBounds.height)

      if (width >= 640) {
        expect(Math.abs((panelBounds.x + panelBounds.width) - (toggleBounds.x + toggleBounds.width))).toBeLessThanOrEqual(4)
        expect(panelBounds.y).toBeGreaterThan(toggleBounds.y + toggleBounds.height)
      } else {
        expect(Math.abs(panelBounds.x)).toBeLessThanOrEqual(2)
        expect(Math.abs(panelBounds.width - width)).toBeLessThanOrEqual(2)
        expect(Math.abs(panelBounds.y + panelBounds.height - 1000)).toBeLessThanOrEqual(2)
      }

      await expect(page.getByTestId('literature-toc-48')).toHaveAttribute('aria-current', 'page')
      await expect.poll(() => list.evaluate((element) => {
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
      expect(await readingPosition()).toEqual(before)
      await page.screenshot({ path: info.outputPath(`reader-${width}-${theme}-closed.png`), scale: 'css', animations: 'disabled' })
    }
  }

  await reader.evaluate((element) => {
    const scroller = element.closest('[data-testid="app-content"]')!
    scroller.scrollTop = scroller.scrollHeight
  })
  await expect(toggle).toBeInViewport()
  const endPosition = () => reader.evaluate((element) => {
    const scroller = element.closest('[data-testid="app-content"]')!
    return { scrollTop: scroller.scrollTop, scrollHeight: scroller.scrollHeight }
  })
  const atEnd = await endPosition()
  await toggle.click()
  await expect(toc).toBeVisible()
  expect(await endPosition()).toEqual(atEnd)
  await page.keyboard.press('Escape')
  await expect(toc).toBeHidden()
  await expect(toggle).toBeFocused()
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
  const isMobile = info.project.name.includes('mobile')
  await page.setViewportSize({ width: isMobile ? 320 : 1024, height: 900 })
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
  if (isMobile) {
    await page.getByTestId('literature-chapter-toc-close').click()
  } else {
    await page.keyboard.press('Escape')
  }
  await expect(toggle).toBeFocused()
  await expect(toc).toBeHidden()
  await expect(page.getByTestId('literature-chapter-previous')).toHaveCount(0)
  await expect(page.getByTestId('literature-chapter-next')).toHaveCount(0)
  await expect(page.getByTestId('literature-chapter-end')).toBeVisible()
})

test('the directory drops down on desktop, slides up from the bottom on mobile and respects reduced motion', async ({ page, context }, info) => {
  const isMobile = info.project.name.includes('mobile')
  await page.setViewportSize({ width: isMobile ? 412 : 1920, height: 1000 })
  await openReader(page, context, 60, 48)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const toggle = page.getByTestId('literature-chapter-toc-open')
  const toc = page.getByTestId('literature-chapter-toc')
  const readTransform = await sampleTransition(page.getByTestId('literature-chapter-page'), '.literature-chapter-reader__toc', 'transform', [0, 110, 260])
  await toggle.click()
  const movement = await readTransform()
  const offsets = await page.evaluate(frames => frames.map(frame => frame === 'none' ? 0 : new DOMMatrix(frame).m42), movement)
  if (isMobile) {
    expect(offsets[0]).toBeGreaterThan(0)
    expect(offsets[1]).toBeLessThan(offsets[0]!)
  } else {
    expect(offsets[0]).toBeLessThan(0)
    expect(offsets[1]).toBeGreaterThan(offsets[0]!)
  }
  expect(offsets[2]).toBeCloseTo(0, 1)
  await expect(toc).toHaveCSS('transform', 'none')
  await toggle.click()
  await expect(toc).toBeHidden()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await toggle.click()
  await expect(toc).toBeVisible()
  await expect(toc).toHaveCSS('transform', 'none')
  expect(await toc.evaluate(element => element.getAnimations().some(animation => animation instanceof CSSTransition && animation.transitionProperty === 'transform'))).toBe(false)
})

test('reader settings customize typeface, size, line spacing and column width', async ({ page, context }, info) => {
  const isMobile = info.project.name.includes('mobile')
  await page.setViewportSize({ width: isMobile ? 412 : 1920, height: 960 })
  await openReader(page, context, 12, 3)
  const settingsBtn = page.getByTestId('literature-chapter-settings-open')
  const settingsPanel = page.getByTestId('literature-chapter-settings')
  const surface = page.getByTestId('literature-chapter-surface')

  await page.screenshot({ path: info.outputPath('reader-default-top.png'), scale: 'css', animations: 'disabled' })
  await settingsBtn.click()
  await expect(settingsPanel).toBeVisible()
  await page.getByTestId('literature-reader-font-serif').click()
  await page.getByTestId('literature-reader-size-lg').click()
  await page.getByTestId('literature-reader-spacing-relaxed').click()
  if (!isMobile) {
    await page.getByTestId('literature-reader-width-wide').click()
    expect((await surface.boundingBox())!.width).toBeCloseTo(1216, 0)
  }
  await page.screenshot({ path: info.outputPath('reader-serif-settings.png'), scale: 'css', animations: 'disabled' })

  await page.keyboard.press('Escape')
  await expect(settingsPanel).toBeHidden()
  await surface.evaluate((element) => {
    const scroller = element.closest('[data-testid="app-content"]')!
    scroller.scrollTop = scroller.scrollHeight
  })
  await expect(page.getByTestId('literature-chapter-next')).toContainText(title(4))
  await expect(page.getByTestId('literature-chapter-previous')).toContainText(title(2))
  await page.screenshot({ path: info.outputPath('reader-pager-cards.png'), scale: 'css', animations: 'disabled' })
})
