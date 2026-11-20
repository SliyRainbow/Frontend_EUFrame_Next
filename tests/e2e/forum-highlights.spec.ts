import { expect, test, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'
import { swipeCarousel } from '../fixtures/carousel-controls'
import type { ForumHighlightSlot, ForumHighlightWrite } from '../../app/features/forum/model/forum-highlight'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
const highlights = [
  { topicId: '995801', title: '把这个冬天的灵感，画成一场小马的冒险', recommendation: '分享创作中的片段，与大家一起交流新的故事。', boardName: '创作交流', coverImage: '/forum-highlight-landscape.svg' },
  { topicId: '995802', title: '一起聊聊你最喜欢的剧集', recommendation: '从经典片段聊起，分享你的观察与感受。', boardName: '正剧交流', coverImage: '/forum-highlight-missing.png' },
  { topicId: '995803', title: '你的第一份同人创作，从哪里开始？', recommendation: '欢迎分享经验，也欢迎带着问题来。', boardName: '经验分享', coverImage: '' }
]
async function enter(page: Page, data = highlights) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/users/me', route => route.fulfill({ status: 401, body: '{"code":401}' }))
  await page.route('**/api/system/settings', route => fulfill(route, {}))
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/api/forum/highlights', route => fulfill(route, data))
  await page.route('**/api/forum/boards', route => fulfill(route, []))
  await page.route(/\/api\/forum\/topics(?:\?.*)?$/, route => fulfill(route, { pinned: [], items: [], hasMore: false, nextCursor: null }))
  await page.route('**/forum-highlight-missing.png', route => route.fulfill({ status: 404, body: '' }))
  await page.route('**/forum-highlight-landscape.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" fill="#6979ac"/><circle cx="900" cy="100" r="60" fill="#eecb99"/><path d="M0 400L400 60L700 400Z" fill="#3c4e7a"/><path d="M400 400L950 130L1200 400Z" fill="#53698a"/></svg>' }))
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  if (await page.getByTestId('desktop-sidebar-region').isVisible()) await page.getByTestId('desktop-sidebar-region').locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await expect(page.getByTestId('community-page')).toBeVisible()
}

test('highlights support keyboard, swipe and fallback images without moving the composer', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await enter(page)
  const carousel = page.getByTestId('forum-highlights')
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995801')
  const composerTop = (await page.getByTestId('forum-quick-post').boundingBox())!.y
  await page.getByTestId('forum-highlight-next').click()
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995802')
  await expect(carousel.locator('[data-position="active"] img')).toHaveCount(0)
  expect((await page.getByTestId('forum-quick-post').boundingBox())!.y).toBeCloseTo(composerTop, 0)
  await page.getByTestId('forum-highlight-link').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995803')
  await expect(page.getByTestId('forum-highlight-link')).toBeFocused()
  await swipeCarousel(page, carousel, 1, carousel.locator('.forum-highlights__stage'))
  await expect(page.getByTestId('forum-highlight-link')).toHaveAttribute('href', '/community/topic/995801')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
      expect(await carousel.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`forum-highlights-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
    }
  }
  expect(errors).toEqual([])
})

test('one highlight is static and an empty selection leaves no reserved area', async ({ page }) => {
  await enter(page, highlights.slice(0, 1))
  await expect(page.getByTestId('forum-highlight-link')).toBeVisible()
  await expect(page.getByTestId('forum-highlight-next')).toHaveCount(0)
  await page.route('**/api/forum/highlights', route => fulfill(route, []))
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  if (await page.getByTestId('desktop-sidebar-region').isVisible()) await page.getByTestId('desktop-sidebar-region').locator('a[href="/community"]').first().click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('a[href="/community"]').first().click()
  }
  await expect(page.getByTestId('forum-quick-post')).toBeVisible()
  await expect(page.getByTestId('forum-highlights-section')).toHaveCount(0)
})

test('editors select, reorder and schedule topics while conflicts preserve unsaved edits', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let signedIn = false
  const user = { id: '42', username: 'editor', nickname: '内容编辑', role: 'EDITOR', level: 1, experience: 0 }
  await page.route('**/api/users/me', route => signedIn ? fulfill(route, user) : route.fulfill({ status: 401, body: '{"code":401}' }))
  await page.route('**/api/auth/login', async route => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, user)
  })
  const topics = highlights.map(item => ({ ...item, id: item.topicId, authorId: '42', authorName: '编辑', type: 'DISCUSSION', status: 'PUBLISHED', pinnedScope: 'NONE', featured: false, locked: false, viewCount: 0, replyCount: 0, createdAt: '2026-11-20T00:00:00Z' }))
  await page.route('**/api/admin/forum/topics**', route => fulfill(route, { content: topics, totalElements: 3, totalPages: 1, number: 0, size: 20 }))
  let slots: ForumHighlightSlot[] = Array.from({ length: 5 }, (_, i) => ({ position: i + 1, topicId: null, title: null, coverImage: '', available: false, recommendation: '', enabled: false, startsAt: null, endsAt: null, version: 0 }))
  const writes: ForumHighlightWrite[][] = []
  let conflict = false
  await page.route('**/api/admin/forum/highlights', async route => {
    if (route.request().method() === 'PUT') {
      const next = route.request().postDataJSON().slots as ForumHighlightWrite[]
      writes.push(next)
      if (conflict) return route.fulfill({ status: 409, contentType: 'application/json', body: '{"code":409,"message":"首页精选已被更新，请重新加载后编辑"}' })
      slots = next.map(slot => ({ ...slot, version: slot.version + 1, title: topics.find(topic => topic.id === slot.topicId)?.title ?? null, coverImage: '', available: Boolean(slot.topicId) }))
    }
    return fulfill(route, slots)
  })
  await page.goto('/auth/login?redirect=/admin/forum')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('editor')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await page.getByTestId('admin-forum-tab-highlights').click()
  const first = page.getByTestId('highlight-slot-1')
  await first.getByTestId('highlight-choose').click()
  await page.getByTestId('highlight-candidate-995801').click()
  await first.getByTestId('highlight-recommendation').locator('input').fill('本周精选创作')
  await first.getByTestId('highlight-starts').locator('input').fill('2026-12-01T12:00')
  await page.getByTestId('admin-forum-tab-topics').click()
  await page.getByTestId('admin-forum-tab-highlights').click()
  await expect(first.getByTestId('highlight-recommendation').locator('input')).toHaveValue('本周精选创作')
  await first.getByTestId('highlight-move-down').click()
  await expect(page.getByTestId('highlight-slot-2').getByTestId('highlight-recommendation').locator('input')).toHaveValue('本周精选创作')
  await page.getByTestId('highlights-save').click()
  await expect(page.getByRole('status').filter({ hasText: '首页精选已保存' })).toBeVisible()
  expect(writes[0]![1]).toMatchObject({ topicId: '995801', position: 2, version: 0, enabled: true })
  expect(writes[0]![1]!.startsAt).toBeTruthy()
  await page.getByTestId('highlight-slot-2').getByTestId('highlight-recommendation').locator('input').fill('未保存的新文案')
  conflict = true
  await page.getByTestId('highlights-save').click()
  await expect(page.getByRole('alert').filter({ hasText: '已被更新' })).toBeVisible()
  await expect(page.getByTestId('highlight-slot-2').getByTestId('highlight-recommendation').locator('input')).toHaveValue('未保存的新文案')
  await expect(page.getByTestId('highlights-save').getByRole('button')).toBeDisabled()
  await page.screenshot({ path: info.outputPath('forum-highlights-admin.png'), animations: 'disabled', scale: 'css' })
})
