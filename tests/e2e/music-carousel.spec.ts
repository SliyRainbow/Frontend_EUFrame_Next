import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page, type Route } from '@playwright/test'
import { expectCarouselControls, selectCarouselItem, swipeCarousel } from '../fixtures/carousel-controls'
import { coverEdgeBrightnessExcess } from '../fixtures/cover-edge'
import { CONTENT_CARD_COLUMNS } from '../../app/features/content/presentation/cardLayout'

test.use({ locale: 'zh-CN' })
const items = Array.from({ length: 12 }, (_, index) => ({
  id: String(985000 + index), authorId: '42', type: 'MUSIC',
  title: index === 1 ? 'MusicTitleWithoutSpacesThatShouldStayInsideTheCarouselOnNarrowScreens' : `【专辑推荐】友谊的声音与远方的故事 ${index + 1}`,
  summary: index === 2 ? '' : '让旋律带你走进一个关于友情、冒险与远方的世界。在熟悉的声音中发现新的感动，与喜欢的作品再次相遇。这是一段足够长的专辑简介，用于验证移动端两行省略展示。', cover: index === 2 ? null : { id: String(index + 1), url: `/music-carousel-${index % 6}.svg`, width: 400, height: 400 },
  editorRecommendation: index === 2 ? '' : '编辑推荐：用层次丰富的编曲与温柔旋律记录友情和旅途，耳熟的主题在这里展现了新的光彩。适合在安静的夜晚慢慢聆听，也值得与喜欢音乐的朋友分享。',
  author: { id: '42', displayName: index === 1 ? '作品发布者VeryLongPublisherNameWithoutSpaces' : '作品发布者', avatarUrl: index === 0 ? '/music-publisher.svg' : index === 1 ? '/missing-music-publisher.svg' : null },
  stats: { views: 113, likes: 12, comments: 0, favorites: 0 }, publishedAt: '2026-11-10T00:00:00Z',
  tags: ['音乐', '同人'], preview: { kind: 'MUSIC', artist: '音乐人', album: '专辑', durationMs: null }
}))
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const expectedColumns = (width: number) => CONTENT_CARD_COLUMNS.find(({ minWidth }) => width >= minWidth)!.columns

async function mocks(page: Page, gate = Promise.resolve(), requests: URLSearchParams[] = [], tags?: string[]) {
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, async (route) => {
    const url = new URL(route.request().url())
    const query = url.searchParams
    if (url.pathname === '/api/v1/recommendations') query.set('sort', 'recommended')
    requests.push(query)
    await gate
    await fulfill(route, { items: tags ? items.map(item => ({ ...item, tags })) : items, nextCursor: null, hasMore: false, size: 12 })
  })
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
  await page.route('**/music-publisher.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#e4d6f5"/><circle cx="24" cy="18" r="8" fill="#65577d"/><path d="M8 48V40a16 16 0 0 1 32 0V48" fill="#65577d"/></svg>' }))
  await page.route('**/missing-music-publisher.svg', route => route.fulfill({ status: 404, body: '' }))
  await page.route('**/music-carousel-*.svg', (route) => {
    const index = Number(route.request().url().match(/music-carousel-(\d)/)![1])
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${['#486c81', '#81648c', '#42675f', '#a55c6b', '#87722f', '#6f6f88'][index]}"/><circle cx="200" cy="180" r="100" fill="#ecdcf1"/><text x="200" y="215" text-anchor="middle" font-size="100" fill="#403245">${index + 1}</text></svg>` })
  })
}

async function openMusic(page: Page) {
  await page.goto('/docs')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const sidebar = page.getByTestId('desktop-sidebar-region')
  if (await sidebar.isVisible()) await sidebar.locator('[data-nav-key="music"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="music"]').click()
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`music carousel preserves centered previews and keyboard controls (${theme})`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme })
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    const requests: URLSearchParams[] = []
    await mocks(page, gate, requests)
    const widths = info.project.name.includes('mobile') ? [412, 320] : [1920, 1440, 1024]
    const loadingWidths = new Map<number, number>()
    try {
      await openMusic(page)
      await expect(page.getByTestId('music-feature-carousel-skeleton')).toBeVisible()
      const skeletons = page.getByTestId('content-discovery-skeleton')
      await expect(skeletons).toHaveCount(1)
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 })
        const layout = await skeletons.first().evaluate(element => ({
          width: element.clientWidth, columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
          cardWidth: element.firstElementChild!.getBoundingClientRect().width
        }))
        expect(layout.columns).toBe(expectedColumns(layout.width))
        loadingWidths.set(width, layout.cardWidth)
      }
    } finally { release() }
    const carousel = page.getByTestId('music-feature-carousel')
    await expect(carousel).toBeVisible()
    await expect(carousel.getByTestId('music-carousel-listen')).toHaveAttribute('href', '/music/' + items[0]!.id)
    await expect(carousel.getByTestId('music-carousel-listen')).toHaveText('聆听音乐')
    const publisher = carousel.getByTestId('music-carousel-publisher')
    await expect(publisher).toContainText('作品发布者')
    await expect(carousel.getByTestId('music-carousel-views')).toHaveText('113')
    await expect(carousel.getByTestId('music-carousel-likes')).toHaveText('12')
    await expect.poll(() => publisher.locator('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(48)
    expect((await publisher.getByTestId('content-publisher-avatar').boundingBox())!.width).toBe(24)
    await expect(carousel.getByTestId('music-carousel-slide')).toHaveCount(5)
    await expect(carousel.getByTestId('music-carousel-pause')).toHaveCount(0)
    await expect(page.getByTestId('shelf-scroller')).toHaveCount(0)
    await expect(page.getByTestId('music-random-section')).toHaveCount(0)
    await expect(page.getByTestId('music-popular-section')).toHaveCount(0)
    expect(requests.map(query => ({ sort: query.get('sort'), size: query.get('size'), seed: query.get('seed') }))
      .sort((a, b) => a.sort!.localeCompare(b.sort!))).toEqual([
      { sort: 'curated', size: '5', seed: null },
      { sort: 'recommended', size: '12', seed: null }
    ])
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      {
        const section = page.getByTestId('content-discovery-feed')
        await expect(section.getByTestId('music-mini-card')).toHaveCount(12)
        const grid = section.getByTestId('content-discovery-grid')
        const layout = await grid.evaluate((element) => {
          const cards = [...element.children].map(child => child.getBoundingClientRect())
          const bounds = element.getBoundingClientRect()
          return {
            width: element.clientWidth, columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
            firstRow: cards.filter(card => Math.abs(card.top - cards[0]!.top) < 1).length,
            cardWidth: cards[0]!.width,
            rowFits: cards.every(card => card.left >= bounds.left - 1 && card.right <= bounds.right + 1),
            overflow: element.scrollWidth > element.clientWidth + 1,
            cardOverflow: [...element.children].some(child => child.scrollWidth > child.clientWidth + 1)
          }
        })
        expect(layout.columns).toBe(expectedColumns(layout.width))
        expect(layout.firstRow).toBe(layout.columns)
        expect(layout.cardWidth).toBeCloseTo(loadingWidths.get(width)!, 0)
        expect(layout.rowFits).toBe(true)
        expect(layout.overflow || layout.cardOverflow).toBe(false)
        await expect(section.getByTestId('music-mini-card-rank')).toHaveCount(0)
      }
      await carousel.scrollIntoViewIfNeeded()
      await expectCarouselControls(carousel)
      if ((await carousel.boundingBox())!.width < 640) {
        expect((await carousel.getByTestId('music-carousel-title').boundingBox())!.height).toBeLessThanOrEqual(24)
        const summary = carousel.getByTestId('music-carousel-summary')
        await expect(summary).toBeVisible()
        expect((await summary.boundingBox())!.height).toBe(40)
        expect(await summary.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
      }
      const bounds = await carousel.evaluate((element) => {
        const stage = element.querySelector('[data-testid="music-carousel-stage"]')!.getBoundingClientRect()
        const active = element.querySelector('[data-position="active"]')!.getBoundingClientRect()
        const listenEl = element.querySelector<HTMLElement>('[data-testid="music-carousel-listen"]')!
        const action = listenEl.getBoundingClientRect()
        const pagination = element.querySelector('.ui-carousel-pagination')!.getBoundingClientRect()
        const title = element.querySelector('[data-testid="music-carousel-title"]')!
        const mobileControlsClipped = element.getBoundingClientRect().width < 640
        return {
          coverWidth: active.width,
          coverHeight: active.height,
          height: element.clientHeight,
          actionInsideCover: getComputedStyle(listenEl).display === 'none'
            || (action.left >= active.left && action.right <= active.right && action.top >= active.top && action.bottom <= active.bottom),
          paginationCentered: mobileControlsClipped
            || Math.abs(pagination.left + pagination.width / 2 - stage.left - stage.width / 2) <= 1,
          visibleCovers: [...element.querySelectorAll('[data-testid="music-carousel-slide"]')].filter((slide) => {
            const slideBounds = slide.getBoundingClientRect()
            return getComputedStyle(slide).visibility === 'visible' && slideBounds.right > stage.left && slideBounds.left < stage.right
          }).length,
          centered: Math.abs(active.left + active.width / 2 - stage.left - stage.width / 2) < 1,
          overflow: element.scrollWidth > element.clientWidth + 1 || title.scrollWidth > title.clientWidth + 1,
          titleBelow: title.getBoundingClientRect().top >= active.bottom
        }
      })
      expect(bounds.coverWidth).toBeCloseTo(bounds.coverHeight, 0)
      expect(bounds.height).toBeLessThan(width >= 1024 ? 700 : 520)
      if (width >= 1440) expect(bounds.coverWidth).toBeGreaterThan(320)
      expect(bounds.visibleCovers).toBe(width >= 1024 ? 5 : 3)
      expect(bounds.centered && bounds.titleBelow).toBe(true)
      expect(bounds.actionInsideCover && bounds.paginationCentered).toBe(true)
      expect(bounds.overflow).toBe(false)
      await carousel.hover()
      await selectCarouselItem(page, carousel, 1)
      await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[1]!.title)
      await expect(publisher.getByTestId('content-publisher-avatar-fallback')).toBeVisible()
      expect(await publisher.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await carousel.getByTestId('music-carousel-previous').focus()
      await page.keyboard.press('ArrowRight')
      await expect(carousel.locator('[data-position="active"]').getByTestId('content-cover-placeholder')).toBeVisible()
      await selectCarouselItem(page, carousel, 0)
      const preview = carousel.locator('[data-position="next"] button')
      await preview.focus()
      await preview.press('Enter')
      await expect(carousel.getByTestId('music-carousel-cover-link')).toBeFocused()
      await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[1]!.title)
      await selectCarouselItem(page, carousel, 0)
      if (width >= 1024) {
        const outer = carousel.locator('[data-position="previous-outer"] button')
        if (width >= 1440) await outer.click()
        else {
          await outer.focus()
          await outer.press('Enter')
        }
        await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[3]!.title)
        await expect(carousel.getByTestId('music-carousel-cover-link')).toBeFocused()
        await selectCarouselItem(page, carousel, 0)
      }
      await carousel.screenshot({ path: info.outputPath(`music-carousel-${width}-${theme}.png`), scale: 'css' })
      await page.getByTestId('content-discovery-feed').screenshot({ path: info.outputPath(`music-grid-${width}-${theme}.png`), scale: 'css' })
    }
  })
}

test('music Hero centers stage tags below the title and preserves tag navigation across viewports', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mocks(page, Promise.resolve(), [], ['C++ & MLP', '同人音乐', '很长的标签WithoutSpacesForResponsiveWrapping', '专辑', '配乐', '社区'])
  await openMusic(page)
  const hero = page.getByTestId('music-feature-carousel')
  await expect(hero).toBeVisible()
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  const mobile = info.project.name.includes('mobile')
  for (const width of mobile ? [412, 320] : [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    const panel = hero.locator('.music-feature-carousel__tags')
    await expect(hero.locator('a a')).toHaveCount(0)
    const tags = panel.getByTestId('content-card-tags')
    const more = tags.getByTestId('content-card-tags-more')
    const title = (await hero.getByTestId('music-carousel-title').boundingBox())!
    const row = (await tags.boundingBox())!
    const meta = (await hero.getByTestId('music-carousel-meta').boundingBox())!
    expect(row.y).toBeGreaterThanOrEqual(title.y + title.height)
    expect(row.y + row.height).toBeLessThanOrEqual(meta.y + 1)
    expect(row.height).toBeGreaterThanOrEqual(24)
    await expect(tags).toHaveCSS('justify-content', 'center')
    expect(await tags.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await tags.locator('a').first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(hero.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
    await more.click()
    await expect(tags).toHaveAttribute('data-expanded', 'true')
    await expect(tags.locator('a')).toHaveCount(6)
    expect(await tags.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await hero.screenshot({ path: info.outputPath(`music-tags-expanded-${width}.png`), animations: 'disabled', scale: 'css' })
    await more.press('Escape')
    await expect(tags).toHaveAttribute('data-expanded', 'false')
    await expect(more).toBeFocused()
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
      await hero.screenshot({ path: info.outputPath(`music-tags-${width}-${theme}.png`), scale: 'css' })
    }
  }
  if (!mobile) {
    await hero.getByTestId('content-card-tags').locator('a').first().click()
    await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('tag') === 'C++ & MLP')
  }
})

test('music hides resizing recommendation text while preserving focus and the blur backdrop', async ({ page }) => {
  await page.clock.install()
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mocks(page)
  await openMusic(page)
  const carousel = page.getByTestId('music-feature-carousel')
  await expect.poll(() => carousel.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  await carousel.getByTestId('music-carousel-stage').evaluate(element => element.style.setProperty('--music-carousel-transition', '800ms'))
  const action = carousel.getByTestId('music-carousel-listen')
  await action.focus()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  await action.press('ArrowRight')
  await expect(action).toBeFocused()
  await expect(action).toBeVisible()
  const active = carousel.locator('[data-position="active"]')
  const text = active.locator('.music-feature-carousel__summary-content')
  await expect(text).toHaveCSS('visibility', 'hidden')
  await expect(active.locator('.music-feature-carousel__cover-dock')).toHaveCSS('opacity', '1')
  await expect(active.locator('.content-cover-scrim')).toHaveCSS('opacity', '1')
  await page.clock.fastForward(500)
  await expect(text).toHaveCSS('visibility', 'hidden')
  await page.clock.fastForward(300)
  await expect(text).toHaveCSS('visibility', 'visible')
  await action.press('ArrowLeft')
  await expect(text).toHaveCSS('visibility', 'hidden')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(text).toHaveCSS('visibility', 'visible')
  await action.press('ArrowRight')
  await expect(action).toBeFocused()
  await expect(text).toHaveCSS('opacity', '1')
})

test('music cover description rises with continuous backdrop blur and envelops the stationary cover action', async ({ page }, info) => {
  test.skip(info.project.name.includes('mobile'), 'Hover is verified with a mouse device')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mocks(page)
  await openMusic(page)
  const carousel = page.getByTestId('music-feature-carousel')
  await expect(carousel).toBeVisible()
  const active = carousel.locator('[data-position="active"]')
  const jacket = active.locator('.music-feature-carousel__jacket')
  const overlay = active.getByTestId('music-carousel-cover-summary')
  const scrim = active.locator('.content-cover-scrim')
  const summaryContent = active.locator('.music-feature-carousel__summary-content')
  const action = active.getByTestId('music-carousel-listen')
  const actionOffset = () => action.evaluate(element => element.getBoundingClientRect().top - element.closest('.music-feature-carousel__jacket')!.getBoundingClientRect().top)
  await page.mouse.move(0, 0)
  await expect(overlay).toHaveCSS('opacity', '1')
  await expect(overlay).toHaveCSS('isolation', 'auto')
  await expect(summaryContent).toHaveCSS('opacity', '0')
  const restingOffset = await actionOffset()
  expect(await scrim.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m42)).toBeGreaterThan(40)
  await jacket.hover()

  // Verify mid-transition backdrop-filter continuity so the scrim never rises unblurred and snaps darker at the end.
  const midFlight = await active.evaluate((element) => {
    const scrimEl = element.querySelector<HTMLElement>('.content-cover-scrim')!
    const summaryEl = element.querySelector<HTMLElement>('[data-testid="music-carousel-cover-summary"]')!
    const animations = scrimEl.getAnimations()
    for (const animation of animations) {
      animation.pause()
      animation.currentTime = 100
    }
    const scrimStyle = getComputedStyle(scrimEl)
    const summaryStyle = getComputedStyle(summaryEl)
    const snapshot = {
      animationCount: animations.length,
      summaryOpacity: summaryStyle.opacity,
      summaryIsolation: summaryStyle.isolation,
      scrimOpacity: scrimStyle.opacity,
      backdropFilter: scrimStyle.backdropFilter,
      translateY: new DOMMatrix(scrimStyle.transform).m42,
      scrimHeight: scrimEl.offsetHeight
    }
    for (const animation of animations) animation.play()
    return snapshot
  })
  expect(midFlight.animationCount).toBeGreaterThan(0)
  expect(midFlight.summaryOpacity).toBe('1')
  expect(midFlight.summaryIsolation).toBe('auto')
  expect(midFlight.scrimOpacity).toBe('1')
  expect(midFlight.backdropFilter).toContain('blur(')
  expect(midFlight.translateY).toBeGreaterThan(0)
  expect(midFlight.translateY).toBeLessThan(midFlight.scrimHeight)

  await expect(summaryContent).toHaveCSS('opacity', '1')
  await expect.poll(() => scrim.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m42)).toBe(0)
  expect(await actionOffset()).toBeCloseTo(restingOffset, 0)
  const scrimBounds = (await scrim.boundingBox())!
  const summaryBounds = (await summaryContent.boundingBox())!
  const actionBounds = (await action.boundingBox())!
  expect(summaryBounds.x + summaryBounds.width).toBeLessThanOrEqual(actionBounds.x)
  expect(Math.abs(summaryBounds.y - actionBounds.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(summaryBounds.height - actionBounds.height)).toBeLessThanOrEqual(1)
  expect(scrimBounds.y).toBeLessThanOrEqual(summaryBounds.y)
  expect(scrimBounds.y + scrimBounds.height).toBeGreaterThanOrEqual(actionBounds.y + actionBounds.height)
  await expect(overlay).toHaveText(items[0]!.editorRecommendation)
  await carousel.screenshot({ path: info.outputPath('music-cover-summary-hover.png'), scale: 'css' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await carousel.screenshot({ path: info.outputPath('music-cover-summary-hover-dark.png'), scale: 'css' })
  await page.mouse.move(0, 0)
  await expect(summaryContent).toHaveCSS('opacity', '0')
  expect(await actionOffset()).toBeCloseTo(restingOffset, 0)
  await carousel.getByTestId('music-carousel-cover-link').focus()
  await expect(summaryContent).toHaveCSS('opacity', '1')
  await expect.poll(() => scrim.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m42)).toBe(0)
  expect(await actionOffset()).toBeCloseTo(restingOffset, 0)
  await expect(carousel.getByTestId('music-carousel-cover-link')).toHaveAttribute('aria-description', items[0]!.editorRecommendation)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(scrim).toHaveCSS('transition-duration', '0s')
  await expect(summaryContent).toHaveCSS('transition-duration', '0s')
})

test('music carousel supports touch navigation and independent work links', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mocks(page)
  await openMusic(page)
  const carousel = page.getByTestId('music-feature-carousel')
  await expect(carousel).toBeVisible()
  await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
  if (info.project.name.includes('mobile')) {
    await carousel.scrollIntoViewIfNeeded()
    const client = await page.context().newCDPSession(page)
    const cover = await carousel.getByTestId('music-carousel-cover-link').boundingBox()
    const x = cover!.x + cover!.width / 2
    const y = cover!.y + cover!.height / 2
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 40, y }] })
    for (const offset of [20, 0, -20, -50]) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + offset, y }] })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[1]!.title)
    await expect(page).toHaveURL(/\/music$/)
    await swipeCarousel(page, carousel, -1)
    await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
    const main = page.getByTestId('app-content')
    const before = await main.evaluate(element => element.scrollTop)
    const currentCover = (await carousel.getByTestId('music-carousel-cover-link').boundingBox())!
    const verticalX = currentCover.x + currentCover.width / 2
    const verticalY = currentCover.y + currentCover.height / 2
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: verticalX, y: verticalY + 40 }] })
    for (const offset of [20, 0, -30, -80]) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: verticalX, y: verticalY + offset }] })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => main.evaluate(element => element.scrollTop)).toBeGreaterThan(before)
    await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
    await client.detach()
  }
  await carousel.getByTestId('music-carousel-title-link').click()
  await expect(page).toHaveURL(url => url.pathname === `/music/${items[0]!.id}`)
  await openMusic(page)
  await page.getByTestId('music-carousel-cover-link').click()
  await expect(page).toHaveURL(url => url.pathname === `/music/${items[0]!.id}`)
  await openMusic(page)
  const listen = page.getByTestId('music-carousel-listen')
  if (info.project.name.includes('mobile')) {
    await expect(listen).toBeHidden()
    await page.getByTestId('music-carousel-cover-link').tap()
  } else await listen.click()
  await expect(page).toHaveURL(url => url.pathname === `/music/${items[0]!.id}`)
})

test('outer album fades out before wrapping and reverses without disappearing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mocks(page)
  await openMusic(page)
  const carousel = page.getByTestId('music-feature-carousel')
  await expect(carousel).toBeVisible()
  await page.addStyleTag({ content: '.music-feature-carousel__slide.is-repositioning { animation-play-state: paused !important; }' })
  await carousel.hover()
  await carousel.getByTestId('music-carousel-previous').click()

  async function sample(origin: string, time: number) {
    return carousel.locator(`[data-wrap-from="${origin}"]`).evaluate((element, time) => {
      const animation = element.getAnimations().find(animation => (animation as CSSAnimation).animationName?.startsWith('music-preview-wrap'))
      if (!animation) throw new Error(`Missing album wrap animation: ${getComputedStyle(element).animationName}`)
      animation.pause()
      animation.currentTime = time
      const bounds = element.getBoundingClientRect()
      const stage = element.closest('[data-testid="music-carousel-stage"]')!.getBoundingClientRect()
      return {
        opacity: Number(getComputedStyle(element).opacity),
        side: bounds.left + bounds.width / 2 > stage.left + stage.width / 2 ? 'right' : 'left'
      }
    }, time)
  }

  expect(await sample('next-outer', 0)).toEqual({ opacity: 1, side: 'right' })
  const leaving = await sample('next-outer', 90)
  expect(leaving.side).toBe('right')
  expect(leaving.opacity).toBeGreaterThan(0)
  expect(leaving.opacity).toBeLessThan(1)
  expect((await sample('next-outer', 180)).opacity).toBeCloseTo(0, 2)
  const arriving = await sample('next-outer', 270)
  expect(arriving.side).toBe('left')
  expect(arriving.opacity).toBeGreaterThan(0)
  expect(arriving.opacity).toBeLessThan(1)
  expect(await sample('next-outer', 500)).toEqual({ opacity: 1, side: 'left' })

  await carousel.getByTestId('music-carousel-next').click()
  expect(await sample('previous-outer', 0)).toEqual({ opacity: 1, side: 'left' })
  const reverse = await sample('previous-outer', 90)
  expect(reverse.opacity).toBeGreaterThan(0)
  expect(reverse.opacity).toBeLessThan(1)
  expect(await sample('previous-outer', 500)).toEqual({ opacity: 1, side: 'right' })
  await expect(carousel.getByTestId('music-carousel-title')).toHaveText(items[0]!.title)
  await expect(carousel.getByTestId('music-carousel-cover-link')).toHaveAttribute('href', `/music/${items[0]!.id}`)
  await carousel.locator('[data-position="next-outer"] button').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(carousel.getByTestId('music-carousel-cover-link')).toBeFocused()
})

test('latest music loads in place, retains cards after a failed page and retries the same cursor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mocks(page)
  const cursors: string[] = []
  let failNextPage = true
  const additionalItems = items.slice(0, 3).map((item, index) => ({ ...item, id: String(986000 + index), title: `下一页音乐 ${index + 1}` }))
  await page.route('**/api/v1/content/feed**', async (route) => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('sort') === 'curated') return fulfill(route, { items: items.slice(0, 5), nextCursor: null, hasMore: false, size: 5 })
    const cursor = query.get('cursor')
    if (!cursor) return fulfill(route, { items, nextCursor: 'music-next-page', hasMore: true, size: 12 })
    cursors.push(cursor)
    if (failNextPage) {
      return route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify(apiProblem(503, 'api.unavailable', 'Temporarily unavailable')) })
    }
    return fulfill(route, { items: [items.at(-1), ...additionalItems], nextCursor: null, hasMore: false, size: 12 })
  })
  await openMusic(page)
  const grid = page.getByTestId('content-discovery-grid')
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(12)
  await page.getByTestId('content-feed-order-latest').click()
  await expect(page.getByTestId('content-feed-order-latest')).toHaveAttribute('aria-current', 'true')
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(12)
  const error = page.getByTestId('content-discovery-load-more-error')
  if (!(await error.isVisible())) {
    await page.getByTestId('content-discovery-sentinel').scrollIntoViewIfNeeded()
  }
  await expect(error).toBeVisible()
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(12)
  failNextPage = false
  await error.getByRole('button', { name: '重试' }).click()
  await expect(error).toHaveCount(0)
  await expect(grid.getByTestId('music-mini-card')).toHaveCount(15)
  expect(await grid.getByTestId('music-mini-card-link').evaluateAll(links => links.map(link => link.getAttribute('href'))))
    .toEqual([...items, ...additionalItems].map(item => `/music/${item.id}`))
  await expect(page.getByTestId('content-discovery-sentinel').getByTestId('infinite-scroll-end')).toBeVisible()
  expect(cursors.length).toBeGreaterThanOrEqual(2)
  expect(new Set(cursors)).toEqual(new Set(['music-next-page']))
  await expect(page).toHaveURL(url => url.pathname === '/music' && url.searchParams.get('sort') === 'latest')
})

test('large music tag lists expand naturally without clipping the square artwork', async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name.includes('mobile') ? 320 : 1024, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const values = Array.from({ length: 28 }, (_, index) => `音乐与世界的故事 ${index + 1}`)
  await mocks(page, Promise.resolve(), [], values)
  await openMusic(page)
  const hero = page.getByTestId('music-feature-carousel')
  const artwork = hero.locator('[data-position="active"]')
  const before = (await artwork.boundingBox())!
  const tags = hero.getByTestId('content-card-tags')
  const more = tags.getByTestId('content-card-tags-more')
  await more.click()
  await expect(tags.locator('a')).toHaveCount(values.length)
  if (!info.project.name.includes('mobile')) {
    await expect(hero.getByTestId('music-carousel-listen')).toBeVisible()
  }
  expect(await tags.evaluate((element) => {
    const bounds = element.closest('.music-feature-carousel')!.getBoundingClientRect()
    return [...element.querySelectorAll('a, button')].every((link) => {
      const box = link.getBoundingClientRect()
      return box.left >= bounds.left && box.right <= bounds.right + 1 && box.top >= bounds.top && box.bottom <= bounds.bottom + 1
    })
  })).toBe(true)
  expect((await artwork.boundingBox())!.height).toBeCloseTo(before.height, 0)
  await page.screenshot({ path: info.outputPath('music-expanded-tags.png'), scale: 'css', animations: 'disabled' })
  if (!info.project.name.includes('mobile')) {
    await page.setViewportSize({ width: 412, height: 1000 })
    await expect(hero.getByTestId('music-carousel-listen')).toBeHidden()
    await expect(tags).toHaveAttribute('data-expanded', 'true')
    await expect(tags.locator('a')).toHaveCount(values.length)
    await page.setViewportSize({ width: 1024, height: 1000 })
    await expect(hero.getByTestId('music-carousel-listen')).toBeVisible()
    await expect(tags).toHaveAttribute('data-expanded', 'true')
  }
  await more.press('Escape')
  await expect(tags).toHaveAttribute('data-expanded', 'false')
  await expect(more).toBeFocused()
})

test.describe('music corner compositing', () => {
  test.use({ deviceScaleFactor: 1.25 })

  test('rounded music covers do not expose a bright edge through the dark scrim', async ({ page }, info) => {
    test.skip(info.project.name.includes('mobile'), 'The cover summary is shown on desktop')
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    await mocks(page)
    await page.route('**/music-carousel-*.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="white"/></svg>' }))
    await openMusic(page)
    const hero = page.getByTestId('music-feature-carousel')
    const active = hero.locator('[data-position="active"]')
    await expect.poll(() => active.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
    await hero.getByTestId('music-carousel-cover-link').focus()
    await expect(active.locator('.music-feature-carousel__summary-content')).toHaveCSS('opacity', '1')
    const excess = await coverEdgeBrightnessExcess(page, active.locator('.music-feature-carousel__jacket'), info.outputPath('music-rounded-edge.png'))
    expect(excess).toBeLessThanOrEqual(8)
  })
})
