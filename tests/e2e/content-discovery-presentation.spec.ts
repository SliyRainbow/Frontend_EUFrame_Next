import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import { expectCarouselControls, selectCarouselItem } from '../fixtures/carousel-controls'
import { signInRecommendationViewer } from '../fixtures/recommendation-viewer'

test.use({ locale: 'zh-CN' })
const types = [
  { type: 'VIDEO', category: 'animations', path: 'video', heading: '探索视频', card: 'video-card' },
  { type: 'MUSIC', category: 'electronic', path: 'music', heading: '探索音乐', card: 'music-mini-card' },
  { type: 'GAME', category: 'rpg-adventure', path: 'games', heading: '探索游戏', card: 'game-card' },
  { type: 'LITERATURE', category: 'short-stories', path: 'literature', heading: '探索文学', card: 'literature-book-card' },
  { type: 'GALLERY', category: 'comics', path: 'gallery', heading: '探索图集', card: 'gallery-card' }
] as const
const catalog = { dimensions: types.map((kind, index) => ({
  id: String(index + 1), articleType: kind.type, key: 'genre', nameZh: '分类', nameEn: 'Category',
  active: true, selectionMode: 'MULTI', position: 0, description: null,
  terms: [kind.category, 'second'].map((key, position) => ({ id: String(index * 10 + position + 1), dimensionId: String(index + 1), key,
    nameZh: position ? '第二分类' : '第一分类', nameEn: key, active: true, position, description: null, parentId: null }))
})) }
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

async function mockFeeds(page: Page, personalized = false, tags = ['冒险', '友情', '同人']) {
  const requests: Array<{ type: string | null; category: string | null; sort: string | null }> = []
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, catalog))
  await page.route('**/discovery-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#6c597e"/><circle cx="270" cy="190" r="145" fill="#d6b1d8"/><path d="M470 450V130L790 450" fill="#a6cbbe"/></svg>' }))
  await page.route('**/discovery-avatar.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#e4d6f5"/><circle cx="24" cy="18" r="8" fill="#65577d"/><path d="M8 48V40a16 16 0 0 1 32 0V48" fill="#65577d"/></svg>' }))
  const respond = (route: Route) => {
    const url = new URL(route.request().url())
    const query = url.searchParams
    const rawType = query.get('type')
    if (!rawType) {
      return fulfill(route, {
        items: [],
        hasMore: false,
        nextCursor: null,
        size: Number(query.get('size') ?? 20),
        personalized: false,
        seed: 1,
        reasons: []
      })
    }
    const type = rawType.toUpperCase()
    const category = query.get('category')
    const sort = url.pathname === '/api/v1/recommendations' ? 'recommended' : query.get('sort')
    requests.push({ type, category, sort })
    const offset = category === 'second' ? 200 : category ? 100 : 0
    const sortOffset = sort === 'trending' ? 50 : sort === 'recommended' ? 300 : 0
    const count = category ? 2 : Number(query.get('size'))
    const items = Array.from({ length: count }, (_, index) => ({
      id: String(987000 + offset + sortOffset + index), authorId: '42', type,
      title: category ? `${category}-${sort}-${index}` : `${sort} 【作品】一段比较长的作品标题与没有空格的英文VeryLongTitleWithoutSpaces ${index}`,
      summary: '与朋友一起踏上新的旅程，发现隐藏在日常生活中的故事与风景。每一次相遇都会带来不同的选择，在不断变化的世界中寻找属于自己的答案。', cover: { id: '1', url: '/discovery-cover.svg', width: 800, height: 450 },
      editorRecommendation: '编辑推荐：值得细细品味的创作，用独特的视角与细腻的表达记录友情、日常和远方。每一次重温都能发现新的感动，也值得与朋友一起分享。',
      author: { id: '42', displayName: '作品作者', avatarUrl: type === 'VIDEO' ? '/discovery-avatar.svg' : null },
      stats: { views: 100, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z', tags,
      preview: type === 'VIDEO' ? { kind: type, durationMs: 60000 }
        : type === 'MUSIC' ? { kind: type, artist: '', album: '', durationMs: 60000 }
          : type === 'LITERATURE' ? { kind: type, wordCount: 2000, readingMinutes: 7 }
            : type === 'GALLERY' ? { kind: type, layoutStyle: 'MASONRY', aspectRatio: '16:9' }
              : { kind: type, engine: '' }
    }))
    return fulfill(route, { items, hasMore: false, nextCursor: null, size: count, personalized: personalized && sort === 'recommended',
      seed: 1, reasons: personalized && sort === 'recommended' ? items.map(item => ({ articleId: item.id, channel: 'INTEREST', subject: '冒险' })) : [] })
  }
  await page.route('**/api/v1/content/feed**', respond)
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, respond)
  return requests
}

async function navigate(page: Page, path: string) {
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${path}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${path}"]`).click()
  }
}

async function selectFeatured(page: Page, index: number) {
  const thumbnail = page.getByTestId(`video-hero-thumbnail-${index}`)
  if (await thumbnail.isVisible()) await thumbnail.click()
  else await selectCarouselItem(page, page.getByTestId('video-hero-carousel'), index)
}

for (const kind of types) {
  test(`${kind.type} shares feed controls, keeps mobile content compact and applies category sorting on the server`, async ({ page }, info) => {
    test.setTimeout(60_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const requests = await mockFeeds(page)
    await navigate(page, kind.path)
    const header = page.getByTestId('content-feed-header')
    const intro = page.getByTestId('content-feed-intro')
    await expect(header.getByTestId('content-feed-order-recommended')).toHaveAttribute('aria-current', 'true')
    await expect(intro.getByTestId('content-feed-heading')).toHaveText(kind.heading)
    await expect(header.getByTestId(`content-feed-category-${kind.category}`)).toBeVisible()
    const widths = info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        await intro.scrollIntoViewIfNeeded()
        await expect(intro.getByTestId('content-feed-heading')).toHaveCSS('font-size', '18px')
        await expect(intro.locator('p')).toHaveCSS('font-size', '12px')
        expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        if (kind.type === 'VIDEO') {
          const hero = page.getByTestId('video-hero-carousel')
          await hero.scrollIntoViewIfNeeded()
          expect(await hero.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
          await expect(hero.getByTestId('video-hero-cover')).toHaveCSS('object-fit', 'cover')
          const rippleBounds = await hero.evaluate(element => [...element.querySelectorAll('button')].flatMap(button => {
            const control = button.getBoundingClientRect()
            const ripple = button.querySelector('md-ripple')?.getBoundingClientRect()
            if (!ripple || !control.width || !control.height) return []
            return [{ label: button.getAttribute('aria-label'), contained: ripple.left >= control.left - 1 && ripple.top >= control.top - 1
              && ripple.right <= control.right + 1 && ripple.bottom <= control.bottom + 1,
            controlWidth: control.width, rippleWidth: ripple.width }]
          }))
          expect(rippleBounds.every(bounds => bounds.contained), JSON.stringify(rippleBounds)).toBe(true)
          await expectCarouselControls(hero)
          if ((await hero.boundingBox())!.width >= 640) {
            await hero.getByTestId('video-hero-next').hover()
            const previousArrow = (await hero.getByTestId('video-hero-previous').boundingBox())!
            const nextArrow = (await hero.getByTestId('video-hero-next').boundingBox())!
            expect(previousArrow.x + previousArrow.width).toBeLessThanOrEqual(nextArrow.x + 1)
          }
          const palette = await hero.evaluate(element => {
            const background = getComputedStyle(element).backgroundColor
            const context = document.createElement('canvas').getContext('2d')!
            const luminance = (color: string, surface: string) => {
              context.clearRect(0, 0, 1, 1)
              context.fillStyle = surface
              context.fillRect(0, 0, 1, 1)
              context.fillStyle = color
              context.fillRect(0, 0, 1, 1)
              const channels = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map(channel => {
                const value = channel / 255
                return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
              })
              return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722
            }
            const contrast = (selector: string, useOwnSurface = false) => {
              const style = getComputedStyle(element.querySelector(selector)!)
              const surface = useOwnSurface ? style.backgroundColor : background
              const first = luminance(style.color, surface)
              const second = luminance(surface, surface)
              return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
            }
            return { background, scrim: getComputedStyle(element.querySelector('.video-feature-carousel__scrim')!).backgroundImage,
              title: contrast('.video-feature-carousel__title-link'), meta: contrast('.video-feature-carousel__meta'),
              action: contrast('.video-feature-carousel__watch', true) }
          })
          expect(palette.background).toBe(theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)')
          expect(palette.scrim).toContain(palette.background)
          expect(palette.title).toBeGreaterThanOrEqual(4.5)
          expect(palette.meta).toBeGreaterThanOrEqual(4.5)
          expect(palette.action).toBeGreaterThanOrEqual(4.5)
          const avatar = hero.getByTestId('content-publisher-avatar-image')
          await expect(avatar).toHaveAttribute('src', '/discovery-avatar.svg')
          await expect.poll(() => avatar.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(48)
          expect((await avatar.boundingBox())!.width).toBe(24)
          await expect(hero.getByTestId('content-featured-badge')).toHaveCount(0)
          expect((await header.boundingBox())!.y).toBeGreaterThanOrEqual((await hero.boundingBox())!.y + (await hero.boundingBox())!.height)
          await expect(page.getByTestId('content-discovery-grid').getByTestId('video-card')).toHaveCount(20)
          await expect(page.getByTestId('content-discovery-leading-grid')).toHaveCount(0)
          await expect(page.getByTestId('content-feed-refresh')).toHaveCount(1)
          const before = await hero.getByTestId('video-hero-link').getAttribute('href')
          await selectFeatured(page, 1)
          await expect(hero.getByTestId('video-hero-link')).not.toHaveAttribute('href', before!)
          await selectFeatured(page, 0)
          await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
          await page.screenshot({ path: info.outputPath(`video-full-hero-${width}-${theme}.png`), scale: 'css' })
        }
        if (kind.type === 'GALLERY') {
          const scroll = page.getByTestId('gallery-feature-scroll')
          await scroll.scrollIntoViewIfNeeded()
          const geometry = await scroll.evaluate(element => {
            const bounds = [...element.querySelectorAll('[data-testid="gallery-feature-card"]')].map(child => child.getBoundingClientRect()).filter(bounds => bounds.width > 0)
            return { width: element.clientWidth, height: element.clientHeight, topRows: new Set(bounds.map(bound => Math.round(bound.top))).size, scroll: element.scrollWidth > element.clientWidth }
          })
          expect(geometry.height).toBeLessThanOrEqual(geometry.width < 640 ? 448 : 528)
          expect(geometry.topRows).toBe(geometry.width < 640 ? 3 : 1)
          if (width < 1280 && geometry.width >= 640) {
            expect(geometry.scroll).toBe(true)
            await scroll.evaluate(element => { element.scrollLeft = element.scrollWidth })
            await expect.poll(() => scroll.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
            await scroll.evaluate(element => { element.scrollLeft = 0 })
          }
        }
        await header.scrollIntoViewIfNeeded()
        await page.screenshot({ path: info.outputPath(`${kind.path}-feed-${width}-${theme}.png`), scale: 'css' })
      }
    }
    await header.getByTestId('content-feed-order-trending').click()
    await expect(page).toHaveURL(url => url.searchParams.get('sort') === 'trending')
    await expect.poll(() => requests.at(-1)).toMatchObject({ type: kind.type, sort: 'trending', category: null })
    await expect(page.getByTestId('content-discovery-grid').getByTestId(kind.card).first()).toContainText('trending')
    await header.getByTestId(`content-feed-category-${kind.category}`).click()
    await expect(page).toHaveURL(url => url.searchParams.get('category') === kind.category && url.searchParams.get('sort') === 'trending')
    const list = page.getByTestId('content-discovery-grid')
    await expect(list.getByTestId(kind.card)).toHaveCount(2)
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-trending`)
    expect(requests.at(-1)).toMatchObject({ type: kind.type, sort: 'trending', category: kind.category })
    await header.getByTestId('content-feed-order-latest').click()
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-latest`)
    await page.goBack()
    await expect(header.getByTestId('content-feed-order-trending')).toHaveAttribute('aria-current', 'true')
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-trending`)
    await header.getByTestId('content-feed-category-all').click()
    await expect(page).toHaveURL(url => !url.searchParams.has('category') && url.searchParams.get('sort') === 'trending')
    await expect(list.getByTestId(kind.card).first()).toContainText('trending')
    await header.getByTestId('content-feed-order-recommended').click()
    await expect(list.getByTestId(kind.card).first()).toContainText('recommended')
    expect(requests.findLast(request => request.sort === 'recommended')).toMatchObject({ type: kind.type, sort: 'recommended', category: null })
    await header.getByTestId(`content-feed-category-${kind.category}`).click()
    await expect(list.getByTestId(kind.card)).toHaveCount(2)
    await expect(list.getByTestId(kind.card).first()).toContainText(`${kind.category}-recommended`)
    expect(requests.at(-1)).toMatchObject({ type: kind.type, sort: 'recommended', category: kind.category })
  })
}

test('video exploration handles failed and empty batches without changing the featured work', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockFeeds(page)
  let outcome: 'failed' | 'empty' | 'ready' = 'failed'
  await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, route => {
    if (outcome === 'failed') return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, "api.unavailable", "Temporarily unavailable") })
    if (outcome === 'empty') return fulfill(route, { items: [], hasMore: false, nextCursor: null, size: 20 })
    return route.fallback()
  })
  await navigate(page, 'video')
  const hero = page.getByTestId('video-hero-carousel')
  const work = await hero.getByTestId('video-hero-link').getAttribute('href')
  const error = page.getByTestId('content-discovery-error')
  await expect(error).toBeVisible()
  outcome = 'empty'
  await error.getByRole('button', { name: '重试' }).click()
  await expect(error).toHaveCount(0)
  await expect(page.getByTestId('empty-state')).toBeVisible()
  outcome = 'ready'
  await page.getByTestId('content-feed-refresh').click()
  await expect(page.getByTestId('content-feed-refresh')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByTestId('content-discovery-grid').getByTestId('video-card')).toHaveCount(20)
  await expect(page.getByTestId('content-discovery-leading-grid')).toHaveCount(0)
  await expect(hero.getByTestId('video-hero-link')).toHaveAttribute('href', work!)
})

for (const kind of types) {
  test(`${kind.type} shows one centered failure and retries the whole section`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockFeeds(page)
    let recovered = false
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const attempts = { hero: 0, discovery: 0 }
    const respond = async (route: Route) => {
      const key = new URL(route.request().url()).pathname === '/api/v1/recommendations' ? 'discovery' : 'hero'
      attempts[key]++
      if (!recovered) return route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, "api.unavailable", "Unavailable") })
      await gate
      return route.fallback()
    }
    await page.route('**/api/v1/content/feed**', respond)
    await page.route(/\/api\/v1\/recommendations(?:\?.*)?$/, respond)
    await navigate(page, kind.path)
    const section = page.getByTestId('content-discovery-section')
    const frame = section.getByTestId('content-section-error')
    const error = section.getByTestId('content-discovery-error')
    await expect(frame).toBeVisible()
    await expect(section.getByRole('alert')).toHaveCount(1)
    await expect(page.getByTestId('content-feed-header')).toHaveCount(0)
    for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(await frame.evaluate(element => {
        const frame = element.getBoundingClientRect()
        const panel = element.querySelector('[role="alert"]')!.getBoundingClientRect()
        return Math.abs(panel.x + panel.width / 2 - frame.x - frame.width / 2) < 2
          && Math.abs(panel.y + panel.height / 2 - frame.y - frame.height / 2) < 2
          && element.scrollWidth <= element.clientWidth + 1
      })).toBe(true)
      await frame.screenshot({ path: info.outputPath(`${kind.path}-combined-error-${width}.png`), scale: 'css', animations: 'disabled' })
    }
    const before = { ...attempts }
    recovered = true
    const retry = error.getByRole('button', { name: '重试', exact: true })
    await retry.click()
    await expect(retry).toBeDisabled()
    await expect.poll(() => attempts).toEqual({ hero: before.hero + 1, discovery: before.discovery + 1 })
    await retry.evaluate(element => (element as HTMLElement).click())
    expect(attempts).toEqual({ hero: before.hero + 1, discovery: before.discovery + 1 })
    await expect(section.getByRole('alert')).toHaveCount(1)
    release()
    await expect(frame).toHaveCount(0)
    await expect(page.getByTestId('content-feed-header')).toBeVisible()
    await expect(page.getByTestId('content-discovery-grid').getByTestId(kind.card).first()).toBeVisible()
  })
}

test('complete video hero preserves cover geometry, group controls and exploration visibility', async ({ page }, info) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockFeeds(page, false, ['C++ & MLP', '冒险', '友情', '同人', '剧情', '很长的标签WithoutWordBreaksForResponsiveWrapping'])
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/v1/content/feed**', async route => { await gate; await route.fallback() })
  const widths = info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]
  const loading = new Map<number, { width: number; height: number; frame: number }>()
  try {
    await navigate(page, 'video')
    const skeleton = page.getByTestId('video-hero-skeleton-carousel')
    await expect(skeleton).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 })
      const root = (await skeleton.boundingBox())!
      loading.set(width, { width: root.width, height: root.height, frame: (await skeleton.getByTestId('video-hero-skeleton-frame').boundingBox())!.height })
    }
  } finally { release() }
  const hero = page.getByTestId('video-hero-carousel')
  await expect(hero).toBeVisible()
  for (const width of widths) {
    for (const height of [900, 650]) {
      await page.setViewportSize({ width, height })
      await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
      await expect(page.getByTestId('content-feed-heading')).toBeInViewport({ ratio: 1 })
      const block = (await hero.boundingBox())!
      if (block.width < 640) {
        expect((await hero.getByTestId('video-hero-title').boundingBox())!.height).toBeLessThanOrEqual(24)
        const summary = hero.getByTestId('video-hero-summary')
        await expect(summary).toBeVisible()
        expect((await summary.boundingBox())!.height).toBe(40)
        expect(await summary.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
      }
      const exploration = (await page.getByTestId('content-feed-intro').boundingBox())!
      const main = (await page.getByTestId('app-content').boundingBox())!
      expect(block.x).toBeCloseTo(exploration.x, 0)
      expect(block.width).toBeCloseTo(exploration.width, 0)
      expect(block.x - main.x).toBeGreaterThanOrEqual(16)
      expect(block.y).toBeGreaterThanOrEqual(main.y + 16)
      await expect(hero).toHaveCSS('border-top-left-radius', '28px')
      await expectCarouselControls(hero)
      expect(await page.getByTestId('app-content').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await expect(hero.getByTestId('video-hero-cover')).toHaveCSS('object-fit', 'cover')
      if (height === 900) {
        const actual = (await hero.boundingBox())!
        expect(actual.width).toBeCloseTo(loading.get(width)!.width, 0)
        expect(actual.height).toBeCloseTo(loading.get(width)!.height, 0)
        expect((await hero.getByTestId('video-hero-frame').boundingBox())!.height).toBeCloseTo(loading.get(width)!.frame, 0)
      }
      const thumbnails = hero.getByRole('button').filter({ has: page.locator('img') }).filter({ visible: true })
      if ((await hero.boundingBox())!.width >= 640) await expect(thumbnails).toHaveCount(5)
      else await expectCarouselControls(hero)
      await expect(hero.getByTestId('video-hero-thumbnail-0')).toHaveText('')
      await expect(hero.getByTestId('video-hero-thumbnail-0')).toHaveAttribute('title', /作品/)
      await expect(hero.getByTestId('video-hero-likes')).toHaveText('12')
      const tags = hero.getByTestId('content-card-tags')
      expect(await hero.locator('a a').count()).toBe(0)
      await expect(tags).toBeVisible()
      {
        await expect(tags).toBeVisible()
        expect(new URL((await tags.locator('a').first().getAttribute('href'))!, 'https://example.test').searchParams.get('tag')).toBe('C++ & MLP')
        const more = tags.getByTestId('content-card-tags-more')
        await more.click()
        await expect(tags).toHaveAttribute('data-expanded', 'true')
        const expanded = await tags.evaluate(element => {
          const area = element.parentElement!.getBoundingClientRect()
          const story = element.closest('.video-feature-carousel__story')!
          const title = story.querySelector('[data-testid="video-hero-title"]')!.getBoundingClientRect()
          const meta = story.querySelector('.video-feature-carousel__meta')!.getBoundingClientRect()
          return { top: area.top, bottom: area.bottom, titleBottom: title.bottom, metaTop: meta.top,
            overflow: element.scrollWidth > element.clientWidth + 1 }
        })
        expect(expanded.overflow).toBe(false)
        expect(expanded.top).toBeGreaterThanOrEqual(expanded.titleBottom)
        expect(expanded.bottom).toBeLessThanOrEqual(expanded.metaTop)
        await more.scrollIntoViewIfNeeded()
        await more.press('Escape')
        await expect(tags).toHaveAttribute('data-expanded', 'false')
        await expect(more).toBeFocused()
      }
      expect((await hero.boundingBox())!.height).toBeCloseTo(block.height, 0)
      await selectFeatured(page, 1)
      await expect(tags).toHaveAttribute('data-expanded', 'false')
      await expect(hero.getByTestId('video-hero-thumbnail-1')).toHaveAttribute('aria-pressed', 'true')
      await expectCarouselControls(hero)
      const thumbnail = hero.getByTestId('video-hero-thumbnail-1')
      if (await thumbnail.isVisible()) {
        await thumbnail.focus()
        await page.keyboard.press('ArrowRight')
        await expect(hero.getByTestId('video-hero-thumbnail-2')).toBeFocused()
        await expect(hero.getByTestId('video-hero-thumbnail-2')).toHaveAttribute('aria-pressed', 'true')
      }
      await selectFeatured(page, 0)
      await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
      await page.screenshot({ path: info.outputPath(`video-complete-${width}-${height}.png`), scale: 'css' })
    }
  }
})


test('section feedback is shared by all three orders, supports keyboard and undo, and preserves card geometry', async ({ page }, info) => {
  await mockFeeds(page, true)
  const writes: string[] = []
  let optionsLoaded = 0
  await page.route('**/api/v1/recommendations/targets/*', route => {
    optionsLoaded++
    return fulfill(route, { articleId: route.request().url().split('/').at(-1), author: { id: '42', name: '作品作者' }, tags: [] })
  })
  await page.route('**/api/v1/recommendations/feedback/articles/*', route => {
    writes.push(route.request().method())
    return route.fulfill({ status: 204 })
  })
  await signInRecommendationViewer(page, '/literature')
  const feed = page.getByTestId('content-discovery-feed')
  await expect(feed.getByTestId('content-feedback-card').first()).toBeVisible()
  expect(optionsLoaded).toBe(0)
  for (const order of ['recommended', 'latest', 'trending']) {
    await page.getByTestId(`content-feed-order-${order}`).click()
    const card = feed.getByTestId('content-feedback-card').first()
    await expect(card).toContainText(order)
    const id = await card.getAttribute('data-article-id')
    const menu = card.getByTestId(`recommended-card-menu-${id}`)
    await menu.scrollIntoViewIfNeeded()
    const before = await card.boundingBox()
    await menu.focus()
    await menu.press('Enter')
    const option = page.getByTestId(`recommended-card-menu-${id}-item-article:${id}`)
    await expect(option).toBeVisible()
    await expect(page.getByTestId(`recommended-card-menu-${id}-item-author:42`)).toBeVisible()
    const bounds = await option.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await option.click()
    await expect(card.getByTestId('content-feedback-body')).toHaveAttribute('inert', '')
    await expect(card.getByTestId(`recommended-card-dismissed-${id}`)).toBeVisible()
    expect((await card.boundingBox())!.height).toBeCloseTo(before!.height, 0)
    await card.screenshot({ path: info.outputPath(`feedback-${order}.png`) })
    await card.getByTestId(`recommended-card-undo-${id}`).click()
    await expect(card.getByTestId(`recommended-card-dismissed-${id}`)).toHaveCount(0)
  }
  expect(writes).toEqual(['PUT', 'DELETE', 'PUT', 'DELETE', 'PUT', 'DELETE'])
})
