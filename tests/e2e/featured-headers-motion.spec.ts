import { expect, test, type Page } from '@playwright/test'
import { swipeCarousel } from '../fixtures/carousel-controls'
import { coverEdgeBrightnessExcess } from '../fixtures/cover-edge'
import { expectCoverToolbarLayout } from '../fixtures/cover-toolbar'

test.describe('gallery corner compositing', () => {
  test.use({ deviceScaleFactor: 1.25 })

  test('rounded gallery corners do not expose a bright cover through the caption gradient', async ({ page }, info) => {
    await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    const release = await mockFeatured(page, 'GALLERY')
    await page.route('**/featured-art-*.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="white"/></svg>' }))
    release()
    await openSection(page, 'gallery')
    const card = page.getByTestId('gallery-feature-card').first()
    await expect.poll(() => card.getByTestId('gallery-feature-cover').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
    await expect(page.locator('html')).toHaveClass(/dark/)
    await card.getByTestId('gallery-feature-link').focus()
    const excess = await coverEdgeBrightnessExcess(page, card, info.outputPath('gallery-rounded-edge.png'))
    expect(excess).toBeLessThanOrEqual(8)
  })
})

test.use({ locale: 'zh-CN' })
const galleryArtworkSizes = [{ width: 640, height: 800 }, { width: 1200, height: 800 }, { width: 800, height: 800 }, { width: 650, height: 800 }, { width: 160, height: 2400 }]

async function mockFeatured(page: Page, type: 'GAME' | 'GALLERY', limit?: number, tags = ['冒险', '友情', '同人', '创作', '社区']) {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"dimensions":[]}}' }))
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, async route => {
    await gate
    const size = Number(new URL(route.request().url()).searchParams.get('size') ?? 20)
    const items = Array.from({ length: limit ? Math.min(limit, size) : size }, (_, index) => ({
      id: String(986000 + index), authorId: '42', type, title: `向着光与远方：一次奇妙的冒险 ${index + 1}`,
      summary: '与朋友一起寻找藏在群山中的故事，踏上关于勇气与友情的旅途。',
      editorRecommendation: '编辑推荐：从独特的画面与色彩里发现友情和旅途的片刻，把故事留在每一次驻足之间。',
      cover: index === 5 || (type === 'GALLERY' && index === 1) ? null : { id: String(index + 1), url: `/featured-art-${index % 5}.svg`,
        width: type === 'GALLERY' ? galleryArtworkSizes[index % 5]!.width : 800, height: type === 'GALLERY' ? galleryArtworkSizes[index % 5]!.height : 450 },
      author: { id: '42', displayName: '创作者', avatarUrl: type === 'GALLERY' && index < 5 ? '/featured-author.svg' : null }, publishedAt: '2026-11-10T00:00:00Z',
      stats: { views: 302, likes: 12, comments: 0, favorites: 0 }, tags,
      preview: type === 'GAME' ? { kind: type, engine: 'Unity' } : { kind: type, layoutStyle: 'MASONRY', aspectRatio: '1:1' }
    }))
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { items, nextCursor: null, hasMore: false, size } }) })
  })
  await page.route('**/featured-art-*.svg', route => {
    const index = Number(route.request().url().match(/featured-art-(\d)/)![1])
    const width = type === 'GALLERY' ? galleryArtworkSizes[index]!.width : 800
    const height = type === 'GALLERY' ? galleryArtworkSizes[index]!.height : 450
    if (type === 'GALLERY' && index === 4) {
      const panels = Array.from({ length: 12 }, (_, panel) => `<g transform="translate(8 ${panel * 200 + 8})"><rect width="144" height="184" rx="8" fill="#e4dfeb" stroke="#65577d" stroke-width="3"/><circle cx="46" cy="60" r="25" fill="#9f8cb3"/><path d="M20 160Q60 70 100 160M90 25H130V60H90Z" fill="#65577d"/><text x="112" y="152" fill="#65577d" font-size="24">${panel + 1}</text></g>`).join('')
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="2400"><rect width="160" height="2400" fill="#f5f2f8"/>${panels}</svg>` })
    }
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${['#65577d', '#486c81', '#42675f', '#a55c6b', '#87722f'][index]}"/><circle cx="${width * 0.75}" cy="${height * 0.25}" r="${Math.min(width, height) * 0.12}" fill="#eedbb0"/><path d="M0 ${height}L${width * 0.35} ${height * 0.2}L${width * 0.85} ${height}Z" fill="#9f8cb3"/><path d="M${width * 0.5} ${height}L${width * 0.8} ${height * 0.55}L${width} ${height * 0.8}V${height}Z" fill="#4e525f"/></svg>` })
  })
  await page.route('**/featured-author.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#e4d6f5"/><circle cx="24" cy="18" r="8" fill="#65577d"/><path d="M8 48V40a16 16 0 0 1 32 0V48" fill="#65577d"/></svg>' }))
  return release
}

async function openSection(page: Page, section: 'games' | 'gallery') {
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true', { timeout: 10000 })
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator(`[data-nav-key="${section}"]`).click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator(`[data-nav-key="${section}"]`).click()
  }
}

test('gallery caption visibility follows motion duration and updates immediately for reduced motion', async ({ page }, info) => {
  await page.clock.install()
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 412 : 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GALLERY')
  release()
  await openSection(page, 'gallery')
  const hero = page.getByTestId('gallery-feature-showcase')
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  const track = hero.getByTestId('gallery-feature-track')
  await track.evaluate(element => element.style.setProperty('--gallery-feature-transition', '800ms'))
  const cards = hero.getByTestId('gallery-feature-card')
  const link = cards.first().getByTestId('gallery-feature-link')
  await link.focus()
  await link.press('ArrowRight')
  const caption = cards.nth(1).locator('.gallery-feature__caption')
  await expect(cards.nth(1).getByTestId('gallery-feature-link')).toBeFocused()
  await expect(caption).toHaveCSS('visibility', 'hidden')
  await page.clock.fastForward(500)
  await expect(caption).toHaveCSS('visibility', 'hidden')
  await cards.nth(1).getByTestId('gallery-feature-link').press('ArrowRight')
  await expect(cards.first()).toHaveAttribute('data-turning', 'true')
  await page.clock.fastForward(300)
  await expect(cards.first()).not.toHaveAttribute('data-turning', 'true')
  await expect(caption).toHaveCSS('visibility', 'hidden')
  await expect(cards.nth(2).getByTestId('gallery-feature-link')).toBeFocused()
  await page.clock.fastForward(500)
  await expect(cards.nth(2).locator('.gallery-feature__caption')).toHaveCSS('visibility', 'visible')
  await cards.nth(2).getByTestId('gallery-feature-link').press('ArrowLeft')
  await expect(caption).toHaveCSS('visibility', 'hidden')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(caption).toHaveCSS('visibility', 'visible')
  await cards.nth(1).getByTestId('gallery-feature-link').press('ArrowRight')
  await expect(cards.nth(2).locator('.gallery-feature__caption')).toHaveCSS('visibility', 'visible')
  await expect(cards.nth(2).locator('.gallery-feature__caption')).toHaveCSS('opacity', '1')
})

test('game featured artwork crossfades while the directory retains keyboard selection', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GAME')
  release()
  await openSection(page, 'games')
  const hero = page.getByTestId('game-feature-showcase')
  await expect(hero).toBeVisible()
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  const choices = hero.getByTestId('game-showcase-choice')
  await choices.nth(1).click()
  const frames = await hero.evaluate(async element => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const transitions = element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition && animation.transitionProperty === 'opacity')
    if (!transitions.length) throw new Error('Missing artwork crossfade')
    transitions.forEach(animation => animation.pause())
    const artwork = element.querySelector('[data-testid="game-showcase-cover"]')!.parentElement!
    const samples = [0, 200, 400].map(time => {
      transitions.forEach(animation => { animation.currentTime = time })
      return Number(getComputedStyle(artwork).opacity)
    })
    transitions.forEach(animation => animation.finish())
    return samples
  })
  expect(frames[0]).toBe(0)
  expect(frames[1]).toBeGreaterThan(0)
  expect(frames[1]).toBeLessThan(1)
  expect(frames[2]).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await choices.nth(1).focus()
  await page.keyboard.press('ArrowUp')
  await expect(choices.first()).toBeFocused()
  await expect(hero.getByTestId('game-showcase-feature')).toHaveAttribute('data-active-id', '986000')
  await page.keyboard.press('End')
  await expect(choices.last()).toBeFocused()
  await expect(hero.getByTestId('game-showcase-empty-cover')).toBeVisible()
  await page.keyboard.press('Home')
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    await hero.screenshot({ path: info.outputPath('game-feature-motion-' + theme + '.png'), scale: 'css' })
  }
})

test('gallery featured strip aligns large covers and visible captions with accessible browsing', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GALLERY')
  await openSection(page, 'gallery')
  const hero = page.getByTestId('gallery-feature-showcase')
  const row = hero.getByTestId('gallery-feature-scroll')
  await expect(hero).toHaveAttribute('aria-busy', 'true')
  await expect(hero.locator('h2')).toHaveCount(0)
  const widths = info.project.name.includes('mobile') ? [412, 320] : [2560, 1920, 1440, 1024]
  const loading = new Map<number, { width: number; height: number; regionHeight: number }>()
  try {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await expect(hero.locator('.gallery-feature__controls')).toHaveCount(1)
      const bounds = (await row.getByTestId('gallery-feature-skeleton-card').first().boundingBox())!
      loading.set(width, { ...bounds, regionHeight: (await hero.boundingBox())!.height })
      await hero.screenshot({ path: info.outputPath(`gallery-skeleton-${width}.png`), animations: 'disabled', scale: 'css' })
    }
  } finally { release() }
  const cards = hero.getByTestId('gallery-feature-card')
  await expect(cards).toHaveCount(6)
  const opacity = await cards.first().evaluate(element => {
    const animations = element.getAnimations().filter(animation => animation instanceof CSSAnimation && animation.animationName.startsWith('gallery-card-enter'))
    if (!animations.length) throw new Error('Missing gallery entrance animation')
    animations.forEach(animation => animation.pause())
    const samples = [0, 150, 450].map(time => {
      animations.forEach(animation => { animation.currentTime = time })
      return Number(getComputedStyle(element).opacity)
    })
    return samples
  })
  expect(opacity[0]).toBe(0)
  expect(opacity[1]).toBeGreaterThan(0)
  expect(opacity[1]).toBeLessThan(1)
  expect(opacity[2]).toBe(1)
  await hero.evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSAnimation && animation.animationName.startsWith('gallery-card-enter')).forEach(animation => animation.finish()))
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await page.mouse.move(0, 0)
      await row.focus()
      await page.keyboard.press('Home')
      await expect(cards.first()).toHaveClass(/is-active/)
      await expect.poll(async () => (await cards.first().boundingBox())!.width).toBeCloseTo(loading.get(width)!.width, 0)
      const bounds = (await cards.first().boundingBox())!
      expect(await cards.first().evaluate(element => {
        const artwork = element.querySelector('[data-testid="gallery-feature-artwork"]')!.getBoundingClientRect()
        const control = element.querySelector('[data-testid="gallery-feature-browse"]')!
        const action = control.getBoundingClientRect()
        const title = element.querySelector('[data-testid="gallery-feature-title"]')!.getBoundingClientRect()
        return getComputedStyle(control).display === 'none' || (action.left >= artwork.left && action.right <= artwork.right && action.top >= artwork.top && action.bottom <= artwork.bottom
          && action.bottom <= title.top)
      })).toBe(true)
      if ((await hero.boundingBox())!.width < 640) {
        await expect(cards.first().getByTestId('gallery-feature-browse')).toBeHidden()
        expect((await cards.first().getByTestId('gallery-feature-title').boundingBox())!.height).toBeCloseTo(20, 3)
        expect((await cards.first().getByTestId('gallery-feature-summary').boundingBox())!.height).toBeCloseTo(40, 3)
      }
      expect(bounds.width).toBeCloseTo(loading.get(width)!.width, 0)
      expect(bounds.height).toBeCloseTo(loading.get(width)!.height, 0)
      await expect.poll(() => hero.evaluate(element => element.getBoundingClientRect().height)).toBeCloseTo(loading.get(width)!.regionHeight, 0)
      const artworks = await cards.getByTestId('gallery-feature-artwork').evaluateAll(elements => elements.map(element => element.getBoundingClientRect()).filter(bounds => bounds.width > 0))
      if ((await hero.boundingBox())!.width >= 640) {
        expect(new Set(artworks.map(bounds => Math.round(bounds.height))).size).toBe(1)
        expect(artworks[0]!.width).toBeGreaterThan(artworks[1]!.width * 1.4)
        const title = (await cards.first().getByTestId('gallery-feature-title').boundingBox())!
        const scrim = (await cards.first().locator('.gallery-feature-card__scrim').boundingBox())!
        expect(scrim.y).toBeGreaterThanOrEqual(bounds.y)
        expect(scrim.y).toBeLessThanOrEqual(title.y - 32)
        await expect(cards.first().getByTestId('gallery-feature-summary')).toBeVisible()
        await expect(cards.nth(1).getByTestId('gallery-feature-summary')).toBeHidden()
        await expect(cards.first().locator('.gallery-feature-card__scrim')).toHaveCSS('backdrop-filter', 'none')
      }
      if ((await hero.boundingBox())!.width >= 640) {
        expect(new Set(artworks.map(bounds => Math.round(bounds.top))).size).toBe(1)
        expect(artworks[0]!.width).toBeGreaterThanOrEqual(Math.min(220, (await row.boundingBox())!.width * 0.8))
      } else {
        expect(new Set(artworks.map(bounds => Math.round(bounds.top))).size).toBe(3)
        expect(artworks[0]!.width).toBeGreaterThan(artworks[1]!.width * 1.8)
        expect(artworks[0]!.height).toBeGreaterThan(artworks[1]!.height * 1.8)
      }
      await expect(cards.first()).toHaveCSS('rotate', 'none')
      const captions = cards.locator('.gallery-feature__caption')
      const placement = 'relative'
      await expect.poll(() => captions.evaluateAll((elements, position) => elements.every(element => getComputedStyle(element).opacity === '1' && getComputedStyle(element).position === position), placement)).toBe(true)
      if ((await hero.boundingBox())!.width < 640) {
        await expect(cards.first().locator('.gallery-feature__caption')).toBeVisible()
        await expect(cards.nth(1).locator('.gallery-feature__caption')).toBeHidden()
      }
      await expect(cards.first().getByTestId('gallery-feature-cover')).toHaveCSS('object-fit', 'cover')
      const longCover = hero.locator('.is-long-cover').getByTestId('gallery-feature-cover')
      await expect(longCover).toHaveCSS('object-fit', 'cover')
      await expect(longCover).toHaveCSS('object-position', '50% 0%')
      await expect.poll(() => cards.first().getByTestId('content-publisher-avatar-image').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(48)
      expect(await hero.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      if ((await hero.boundingBox())!.width >= 640 && await row.evaluate(element => element.scrollWidth > element.clientWidth + 1)) {
        const previous = hero.getByTestId('gallery-feature-previous')
        await expect(previous).toBeDisabled()
        if ((await hero.boundingBox())!.width < 640) {
          await expect(hero.locator('.gallery-feature__controls')).toHaveCSS('clip-path', 'inset(50%)')
          await swipeCarousel(page, hero, 1, row, 220, 0.15)
        } else await hero.getByTestId('gallery-feature-next').click()
        if ((await hero.boundingBox())!.width < 640) await expect.poll(() => row.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
        else await expect(cards.nth(1)).toHaveClass(/is-active/)
        await expect(previous).toBeEnabled()
        if ((await hero.boundingBox())!.width < 640) {
          const position = await row.evaluate(element => element.scrollLeft)
          await swipeCarousel(page, hero, -1, row, 220, 0.15)
          await expect.poll(() => row.evaluate(element => element.scrollLeft)).toBeLessThan(position)
          await row.focus()
          await page.keyboard.press('Home')
        } else {
          await previous.focus()
          await page.keyboard.press('Enter')
        }
        await expect.poll(() => row.evaluate(element => element.scrollLeft)).toBeLessThan(1)
        await expect(page).toHaveURL(/\/gallery$/)
      }
      await hero.scrollIntoViewIfNeeded()
      await hero.screenshot({ path: info.outputPath(`gallery-${width}-${theme}.png`), scale: 'css' })
      await page.screenshot({ path: info.outputPath(`gallery-page-${width}-${theme}.png`), scale: 'css' })
    }
  }
  if ((await hero.boundingBox())!.width >= 640) {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await cards.nth(2).hover()
    await expect(cards.nth(2)).toHaveClass(/is-active/)
    await expect.poll(async () => (await cards.nth(2).boundingBox())!.width / (await cards.first().boundingBox())!.width).toBeGreaterThan(1.4)
    await hero.screenshot({ path: info.outputPath('gallery-expanded-hover.png'), scale: 'css' })
    await hero.getByTestId('gallery-feature-dot').nth(4).click()
    await expect(cards.nth(4)).toHaveClass(/is-active/)
    await expect(cards.nth(4)).toBeInViewport({ ratio: 0.99 })
    await hero.getByTestId('gallery-feature-dot').first().click()
    await expect(cards.first()).toHaveClass(/is-active/)
    await expect(cards.first()).toBeInViewport({ ratio: 0.99 })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const width of widths) {
    await page.setViewportSize({ width, height: 650 })
    await page.getByTestId('app-content').evaluate(element => { element.scrollTop = 0 })
    await expect(page.getByTestId('content-feed-heading')).toBeInViewport({ ratio: 0.99 })
    await page.screenshot({ path: info.outputPath(`gallery-short-${width}.png`), scale: 'css' })
  }
  await cards.first().hover()
  await expect(cards.first()).toHaveCSS('animation-name', 'none')
  await expect(cards.first().getByTestId('gallery-feature-cover')).toHaveCSS('transform', 'none')
  await cards.first().getByTestId('gallery-feature-link').focus()
  await page.keyboard.press('End')
  await expect(cards.last().getByTestId('gallery-feature-link')).toBeFocused()
  await expect(cards.last()).toBeInViewport({ ratio: 0.99 })
  const lastBounds = (await cards.last().boundingBox())!
  const viewportBounds = (await row.boundingBox())!
  expect(lastBounds.x + lastBounds.width).toBeLessThanOrEqual(viewportBounds.x + viewportBounds.width + 1)
  await expect(cards.filter({ has: page.getByTestId('content-cover-placeholder') })).toHaveCount(2)
  await page.keyboard.press('Home')
  await expect(cards.first().getByTestId('gallery-feature-link')).toBeFocused()
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 })
  await page.keyboard.press('ArrowRight')
  await expect(cards.nth(1).getByTestId('gallery-feature-link')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(cards.first().getByTestId('gallery-feature-link')).toBeFocused()
  await cards.first().getByTestId('gallery-feature-link').press('Enter')
  await expect(page).toHaveURL(url => url.pathname === '/gallery/986000')
})

test('gallery adapts one to six works to its strip or mobile mosaic without overlap', async ({ page }) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const count of [1, 2, 3, 4, 5, 6]) {
    const release = await mockFeatured(page, 'GALLERY', count)
    release()
    await openSection(page, 'gallery')
    const hero = page.getByTestId('gallery-feature-showcase')
    const cards = hero.getByTestId('gallery-feature-card')
    await expect(cards).toHaveCount(count)
    const bounds = await cards.filter({ visible: true }).evaluateAll(elements => elements.map(element => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    }))
    expect(bounds.every(rect => rect.width > 0 && rect.height > 0)).toBe(true)
    expect(bounds.every((rect, index) => bounds.slice(index + 1).every(other => rect.x + rect.width <= other.x + 1
      || other.x + other.width <= rect.x + 1 || rect.y + rect.height <= other.y + 1 || other.y + other.height <= rect.y + 1))).toBe(true)
    const scroll = hero.getByTestId('gallery-feature-scroll')
    if ((await hero.boundingBox())!.width >= 640) expect(new Set(bounds.map(rect => Math.round(rect.y))).size).toBe(1)
    else {
      expect(bounds).toHaveLength(count)
      const viewport = (await scroll.boundingBox())!
      expect(bounds.every(rect => rect.x >= viewport.x - 1 && rect.x + rect.width <= viewport.x + viewport.width + 1)).toBe(true)
      const occupied = bounds.reduce((area, rect) => area + rect.width * rect.height, 0)
      expect(occupied / (viewport.width * viewport.height)).toBeGreaterThan(0.85)
    }
    expect(await cards.getByTestId('gallery-feature-link').evaluateAll(elements => elements.map(element => new URL((element as HTMLAnchorElement).href).pathname))).toEqual(Array.from({ length: count }, (_, index) => `/gallery/${986000 + index}`))
    expect(await hero.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await scroll.focus()
    await page.keyboard.press('End')
    if ((await hero.boundingBox())!.width >= 640 && await scroll.evaluate(element => element.scrollWidth > element.clientWidth + 1)) {
      await expect.poll(() => scroll.evaluate(element => Math.abs(element.scrollWidth - element.clientWidth - element.scrollLeft))).toBeLessThan(1)
    }
  }
})

test('gallery Hero follows the theme with its original action and independently navigable tags', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const release = await mockFeatured(page, 'GALLERY', undefined, ['C++ & MLP', '场景插画', '很长的标签WithoutSpacesForResponsiveWrapping', '同人', '创作', '社区'])
  release()
  await openSection(page, 'gallery')
  const hero = page.getByTestId('gallery-feature-showcase')
  const cards = hero.getByTestId('gallery-feature-card')
  await expect(cards).toHaveCount(6)
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  const mobile = info.project.name.includes('mobile')
  for (const width of mobile ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.mouse.move(0, 0)
    await cards.first().getByTestId('gallery-feature-link').focus()
    await expect(cards.first()).toHaveAttribute('data-active', 'true')
    await expect(hero.locator('a a')).toHaveCount(0)
    await expect(hero.getByTestId('content-card-tags')).toHaveCount(1)
    await expect(cards.first().getByTestId('gallery-feature-browse')).toHaveAttribute('href', '/gallery/986000')
    await expect(cards.first().getByTestId('gallery-feature-browse')).toHaveText('欣赏图集')
    const panel = cards.first().locator('.gallery-feature-card__tags')
    const tags = panel.getByTestId('content-card-tags')
    await expect(tags).toBeVisible()
    await expectCoverToolbarLayout(tags)
    const more = tags.getByTestId('content-card-tags-more')
    const title = (await cards.first().getByTestId('gallery-feature-title').boundingBox())!
    const row = (await tags.boundingBox())!
    expect(row.y + row.height).toBeLessThanOrEqual(title.y)
    expect(row.height).toBeGreaterThanOrEqual(24)
    expect(await tags.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    const tagLink = tags.locator('a').first()
    await tagLink.focus()
    await page.keyboard.press('ArrowRight')
    await expect(cards.first()).toHaveAttribute('data-active', 'true')
    await more.click()
    await expect(tags).toHaveAttribute('data-expanded', 'true')
    await expect(tags.locator('a')).toHaveCount(6)
    await expectCoverToolbarLayout(tags)
    await hero.screenshot({ path: info.outputPath(`gallery-tags-expanded-${width}.png`), animations: 'disabled', scale: 'css' })
    await expect(page).toHaveURL(/\/gallery$/)
    await more.press('Escape')
    await expect(tags).toHaveAttribute('data-expanded', 'false')
    await expect(more).toBeFocused()
    await more.evaluate(element => element.blur())
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await expect(cards.first().getByTestId('gallery-feature-title')).toHaveCSS('color', 'rgb(255, 255, 255)')
      await expect(cards.first().getByTestId('gallery-feature-title')).toHaveCSS('text-shadow', 'none')
      await expect(cards.first().getByTestId('gallery-feature-summary')).toHaveCSS('color', 'rgba(255, 255, 255, 0.9)')
      await expect(cards.first().getByTestId('gallery-feature-browse')).toHaveClass(/ui-action--filled/)
      await expect(cards.first().locator('.gallery-feature-card__scrim')).toHaveCSS('backdrop-filter', 'none')
      await hero.screenshot({ path: info.outputPath(`gallery-tags-${width}-${theme}.png`), scale: 'css' })
    }
  }
  if (mobile) {
    await expect(cards.first().getByTestId('gallery-feature-browse')).toBeHidden()
    await cards.first().getByTestId('gallery-feature-link').tap()
    await expect(page).toHaveURL(url => url.pathname === '/gallery/986000')
  } else {
    await hero.getByTestId('content-card-tags').locator('a').first().click()
    await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === 'C++ & MLP')
  }
})

test('mobile gallery mosaic keeps each work once and supports tile selection, swipe and navigation', async ({ page }, info) => {
  test.skip(!info.project.name.includes('mobile'), 'Touch interaction is checked on mobile')
  await page.setViewportSize({ width: 412, height: 950 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GALLERY')
  release()
  await openSection(page, 'gallery')
  const hero = page.getByTestId('gallery-feature-showcase')
  const cards = hero.getByTestId('gallery-feature-card')
  const row = hero.getByTestId('gallery-feature-scroll')
  await expect(cards).toHaveCount(6)
  const checkMosaic = async () => {
    await expect.poll(() => hero.evaluate(element => {
      const viewport = element.querySelector('[data-testid="gallery-feature-scroll"]')!.getBoundingClientRect()
      const cards = [...element.querySelectorAll('[data-gallery-original]')]
      const bounds = cards.map(item => item.getBoundingClientRect())
      const active = cards.find(item => item.getAttribute('data-active') === 'true')!.getBoundingClientRect()
      const inactive = cards.filter(item => item.getAttribute('data-active') !== 'true')
      return cards.length === 6 && new Set(cards.map(item => item.getAttribute('data-gallery-index'))).size === 6
        && Math.abs(active.left - viewport.left) < 1 && Math.abs(active.top - viewport.top) < 5
        && bounds.every(rect => rect.width > 0 && rect.height > 0 && rect.left >= viewport.left - 1 && rect.right <= viewport.right + 1)
        && bounds.every((rect, index) => bounds.slice(index + 1).every(other => rect.right <= other.left + 1 || other.right <= rect.left + 1 || rect.bottom <= other.top + 1 || other.bottom <= rect.top + 1))
        && inactive.every(item => getComputedStyle(item.querySelector('.gallery-feature__caption')!).display === 'none')
    })).toBe(true)
  }
  await checkMosaic()
  // 在触摸选择前暂停布局动画，使几何采样不依赖链接的导航等待时间。
  await hero.evaluate(element => {
    const original = Element.prototype.animate
    const target = element as HTMLElement & { restoreAnimation?: () => void }
    target.restoreAnimation = () => { Element.prototype.animate = original }
    Element.prototype.animate = function (this: Element, keyframes, options) {
      const animation = original.call(this, keyframes, options)
      if (this.hasAttribute('data-gallery-original')) {
        animation.pause()
        this.getAnimations({ subtree: true }).forEach(candidate => {
          if (candidate instanceof CSSAnimation && candidate.animationName === 'gallery-caption-enter') candidate.pause()
        })
      }
      return animation
    }
  })
  await cards.nth(1).getByTestId('gallery-feature-link').tap()
  await expect(page).toHaveURL(/\/gallery$/)
  await expect(cards.nth(1)).toHaveAttribute('data-active', 'true')
  const motion = await hero.evaluate(element => {
    const target = element as HTMLElement & { restoreAnimation?: () => void }
    target.restoreAnimation?.()
    const moves = element.getAnimations({ subtree: true }).filter(animation => animation.id === 'gallery-mosaic-move')
    if (!moves.length) throw new Error('Missing mosaic movement')
    const caption = element.getAnimations({ subtree: true }).find(animation => animation instanceof CSSAnimation && animation.animationName === 'gallery-caption-enter')!
    moves.forEach(animation => animation.pause())
    caption.pause()
    const active = element.querySelector('[data-active="true"]')!
    const samples = [0, 200, 400].map(time => {
      moves.forEach(animation => { animation.currentTime = time })
      caption.currentTime = Math.min(time, 320)
      return { width: active.getBoundingClientRect().width, opacity: Number(getComputedStyle(active.querySelector('.gallery-feature__caption')!).opacity) }
    })
    moves.forEach(animation => animation.finish())
    caption.finish()
    return samples
  })
  expect(motion[0]!.width).toBeLessThan(motion[1]!.width)
  expect(motion[1]!.width).toBeLessThan(motion[2]!.width)
  expect(motion[0]!.opacity).toBe(0)
  expect(motion[1]!.opacity).toBeGreaterThan(0)
  expect(motion[2]!.opacity).toBe(1)
  await checkMosaic()
  await swipeCarousel(page, hero, 1, row, 100, 0.15)
  await expect(cards.nth(2)).toHaveAttribute('data-active', 'true')
  await checkMosaic()
  await cards.first().getByTestId('gallery-feature-link').click()
  await expect(page).toHaveURL(/\/gallery$/)
  await expect(cards.first()).toHaveAttribute('data-active', 'true')
  await cards.nth(2).getByTestId('gallery-feature-link').tap()
  await expect(cards.nth(2)).toHaveAttribute('data-active', 'true')
  for (const width of [412, 320]) {
    await page.setViewportSize({ width, height: 950 })
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
      await checkMosaic()
      await page.screenshot({ path: info.outputPath(`gallery-mosaic-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await cards.first().getByTestId('gallery-feature-link').tap()
  await cards.nth(2).getByTestId('gallery-feature-link').tap()
  expect(await hero.evaluate(element => element.getAnimations({ subtree: true }).some(animation => animation.id === 'gallery-mosaic-move'))).toBe(false)
  await cards.nth(2).getByTestId('gallery-feature-link').tap()
  await expect(page).toHaveURL(url => url.pathname === '/gallery/986002')
})

test('mobile gallery resumes autoplay after touch without requiring focus to leave the Hero', async ({ page }, info) => {
  test.skip(!info.project.name.includes('mobile'), 'Touch autoplay is checked on mobile')
  await page.clock.install()
  await page.setViewportSize({ width: 412, height: 950 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const release = await mockFeatured(page, 'GALLERY')
  release()
  await openSection(page, 'gallery')
  const hero = page.getByTestId('gallery-feature-showcase')
  const cards = hero.getByTestId('gallery-feature-card')
  const progress = hero.locator('.carousel-progress')
  await expect(cards.first()).toHaveAttribute('data-active', 'true')
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  await expect(progress).toHaveAttribute('data-running', 'true')
  const finishMotion = () => hero.evaluate(element => element.getAnimations({ subtree: true })
    .filter(animation => animation.id === 'gallery-mosaic-move' || (animation instanceof CSSAnimation && animation.animationName === 'gallery-caption-enter'))
    .forEach(animation => animation.finish()))
  await page.clock.fastForward(8000)
  await expect(cards.nth(1)).toHaveAttribute('data-active', 'true')
  await finishMotion()
  const viewport = hero.getByTestId('gallery-feature-scroll')
  const main = (await cards.nth(1).boundingBox())!
  await viewport.tap({ position: { x: main.width + 4, y: 12 } })
  await expect(progress).toHaveAttribute('data-running', 'true')
  await cards.nth(3).getByTestId('gallery-feature-link').tap()
  await expect(cards.nth(3)).toHaveAttribute('data-active', 'true')
  await expect(progress).toHaveAttribute('data-running', 'true')
  await finishMotion()
  await page.clock.fastForward(8000)
  await expect(cards.nth(4)).toHaveAttribute('data-active', 'true')
  await finishMotion()
  await swipeCarousel(page, hero, 1, hero.getByTestId('gallery-feature-scroll'), 100, 0.15)
  await expect(cards.nth(5)).toHaveAttribute('data-active', 'true')
  await expect(progress).toHaveAttribute('data-running', 'true')
  await finishMotion()
  await page.clock.fastForward(8000)
  await expect(cards.first()).toHaveAttribute('data-active', 'true')
})
