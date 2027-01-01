import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const resultPage = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20, first: true, last: true })
const profile = { id: '42', nickname: '收藏设置作者', username: 'collection-owner', role: 'USER', level: 2, experience: 100,
  followerCount: 8, followingCount: 12, contentCount: 5, favoriteCount: 5, favoriteTopicCount: 0, favoriteProductCount: 0 }
const types = ['VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME'] as const
const works = types.map((type, index) => ({ id: String(982600 + index), authorId: '42', type, title: `${type} 个人主页作品`,
  summary: '复用分区卡片', rating: 'GENERAL', authorNickname: profile.nickname, authorAvatar: null,
  tags: ['冒险', '同人'], viewCount: 128, likeCount: 16, createdAt: '2026-11-10T00:00:00Z', updatedAt: '2026-11-10T00:00:00Z',
  coverUrl: null, preview: type === 'VIDEO'
    ? { kind: type, durationMs: 60_000 }
    : type === 'MUSIC'
      ? { kind: type, artist: '音乐人', album: '专辑', durationMs: 60_000 }
      : type === 'LITERATURE'
        ? { kind: type, wordCount: 4200, readingMinutes: 14 }
        : type === 'GALLERY'
          ? { kind: type, layoutStyle: 'GRID', aspectRatio: '4:5' }
          : { kind: type, engine: 'Godot' }
}))

async function mockProfile(page: Page, context: BrowserContext) {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  let visibility = 'PRIVATE'
  let failSave = false
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await page.route('**/api/v1/users/42', route => fulfill(route, { ...profile, ...(signedIn ? {} : { favoriteCount: 0 }) }))
  await page.route('**/api/v1/content/authors/42/articles?**', route => fulfill(route, resultPage(works)))
  await page.route('**/api/v1/collections/users/42/articles?**', route => fulfill(route, resultPage(signedIn || visibility === 'PUBLIC' ? works : [])))
  await page.route('**/api/v1/collections/default/settings', (route) => {
    if (route.request().method() === 'PUT') {
      if (failSave) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable') })
      visibility = route.request().postDataJSON().visibility
    }
    return fulfill(route, { visibility })
  })
  await page.route('**/api/v1/me/privacy', route => fulfill(route, {
    followingListPublic: true, followerListPublic: true, birthdayPublic: false, profileVisibility: 'PUBLIC'
  }))
  await page.route('**/api/v1/me/blocks', route => fulfill(route, []))
  await page.route('**/api/v1/messages/notifications/preferences', route => fulfill(route, {
    muteAll: false, muteReplies: false, muteLikes: false, muteFollows: false, muteMentions: false, muteSystem: false
  }))
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return fulfill(route, profile)
  })
  await page.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
  return { get visibility() { return visibility }, failNextSave: () => { failSave = true } }
}

/** Browser route mocks cover client navigation; SSR requests are verified with a separate HTTP fixture. */
async function openProfile(page: Page, path: string) {
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.evaluate((destination) => {
    history.pushState({}, '', destination)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

test('owner controls favorite visibility while visitors get an honest empty state', async ({ page, context }, info) => {
  const state = await mockProfile(page, context)
  await openProfile(page, '/user/42?tab=favorites')
  await expect(page.getByTestId('empty-state')).toHaveText(/这位用户还没有公开的作品收藏/)
  await expect(page.getByTestId('user-home-tab-favorites')).toHaveText('收藏')
  await expect(page.getByTestId('collection-visibility')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('visitor-private-favorites.png') })
  await gotoWithLoginDialog(page, '/account/privacy')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('collection-owner')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  const toggle = page.getByTestId('privacy-collectionPublic')
  await expect(toggle).toHaveJSProperty('selected', false)
  await toggle.click()
  await expect.poll(() => state.visibility).toBe('PUBLIC')
  await expect(toggle).toHaveJSProperty('selected', true)
  state.failNextSave()
  await toggle.click()
  await expect(page.getByTestId('account-privacy').getByRole('alert')).toContainText('已恢复原设置')
  await expect(toggle).toHaveJSProperty('selected', true)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.getByTestId('account-privacy').screenshot({ path: info.outputPath('owner-privacy-settings.png') })
})

test('public profiles use the same five content cards as mixed home and search feeds', async ({ page, context }, info) => {
  await mockProfile(page, context)
  await openProfile(page, '/user/42')
  const feed = page.getByTestId('user-home-content-masonry')
  await expect(feed).toHaveAttribute('data-layout-ready', 'true')
  for (const card of ['video-card', 'music-mini-card', 'gallery-card', 'literature-book-card', 'game-card']) {
    await expect(feed.getByTestId(card)).toHaveCount(1)
  }
  await expect(feed.getByTestId('literature-book-card')).toContainText('4200字')
  await expect(feed.getByTestId('music-mini-card')).toContainText(profile.nickname)
  const widths = info.project.name.includes('mobile') ? [320, 412] : [1024, 1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await feed.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    if (width < 576) {
      await expect.poll(() => feed.locator('[data-masonry-cell]').evaluateAll(nodes =>
        new Set(nodes.map(node => Math.round(node.getBoundingClientRect().left))).size)).toBe(width === 320 ? 1 : 2)
    }
    for (const cardId of ['video-card', 'music-mini-card', 'gallery-card', 'literature-book-card', 'game-card']) {
      const card = feed.getByTestId(cardId)
      await card.scrollIntoViewIfNeeded()
      expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await card.screenshot({ path: info.outputPath(`profile-${cardId}-${width}.png`), scale: 'css' })
    }
  }
})

test('product favorites reuse the storefront cards without overflowing the profile panel', async ({ page, context }, info) => {
  await mockProfile(page, context)
  const favorite = { id: '995300', categoryId: null, title: 'FoE系列角色吧唧', subtitle: '系列纪念品', description: null,
    coverUrl: null, imageUrls: [], attributes: [], listedAt: '2026-11-20T00:00:00Z', merchantId: '995301',
    merchantName: '周边小铺', merchantAvatarUrl: null, minPriceAmount: null, minPricePoints: 2500,
    originalAmount: null, originalPoints: 5000, skuCount: 7, soldOut: false, skus: [],
    productDiscount: { name: '消费立减', rate: '0.50', endsAt: null } }
  await page.route('**/api/v1/commerce/favorites?**', route => fulfill(route, resultPage([favorite, { ...favorite, id: '995302' }])))
  await gotoWithLoginDialog(page, '/user/42?tab=favorites&kind=products')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('collection-owner')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page.getByTestId('product-card')).toHaveCount(2)
  await expect(page.getByTestId('product-card').first().getByTestId('product-card-original-price').locator('[data-price-amount="points"]')).toHaveText('5000')
  for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    const card = page.getByTestId('product-card').first()
    await card.scrollIntoViewIfNeeded()
    expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`favorite-products-${width}.png`), scale: 'css' })
  }
})
