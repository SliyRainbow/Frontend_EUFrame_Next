import { expect, test, type Page } from '@playwright/test'
import { selectCarouselItem, tapVisiblePreview, swipeCarousel } from '../fixtures/carousel-controls'
import { coverEdgeBrightnessExcess } from '../fixtures/cover-edge'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

const games = Array.from({ length: 6 }, (_, index) => ({
  id: String(984000 + index), authorId: '42', type: 'GAME',
  title: index === 1 ? 'VeryLongGameTitleWithoutSpacesThatMustStayWithinTheShowcase' : '【汉化／Win&Mac】小马调查员：友情与冒险的故事 ' + (index + 1),
  summary: '在充满谜团的小镇中，与朋友一起寻找线索，踏上关于勇气与友情的冒险。一次意外的相遇开启了新的故事，在旅途中发现隐藏的秘密，并作出属于自己的选择。',
  editorRecommendation: '编辑推荐：在细腻的调查与对话中发现小镇的秘密，每一次选择都会改变这段关于友情与勇气的旅程。值得静下心来体验。',
  cover: index === 5 ? null : { id: String(index + 1), url: '/game-hero-cover-' + index + '.svg', width: 800, height: 450 },
  author: { id: '42', displayName: '作品发布者', avatarUrl: index === 5 ? null : index === 4 ? '/missing-game-publisher.svg' : '/game-publisher.svg' },
  stats: { views: 302, likes: 1, comments: 0, favorites: 0 },
  publishedAt: '2026-11-10T00:00:00Z', tags: index === 5 ? [] : ['C++ & MLP', '单人', '冒险', '友情', '剧情', '很长的标签WithoutSpacesForResponsiveWrapping'],
  preview: { kind: 'GAME', engine: 'Unity' }
}))

test('direct game listing requests hydrate the server-rendered page', async ({ page }) => {
  const warnings: string[] = []
  page.on('console', message => {
    if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) warnings.push(message.text())
  })
  const response = await page.goto('/games')
  expect(response?.ok()).toBe(true)
  expect(await response!.text()).toContain('data-testid="content-discovery-section"')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await expect(page.getByTestId('content-discovery-section')).toBeVisible()
  expect(warnings).toEqual([])
})

async function openGames(page: Page) {
  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('[data-nav-key="games"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="games"]').click()
  }
}

async function selectGame(page: Page, index: number) {
  const choice = page.getByTestId('game-showcase-choice').nth(index)
  if (await choice.isVisible()) await choice.click()
  else await selectCarouselItem(page, page.getByTestId('game-feature-showcase'), index)
}

async function mockGames(page: Page, gate = Promise.resolve(), requests: string[] = []) {
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, async route => {
    requests.push(route.request().url())
    await gate
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data: { items: games, nextCursor: null, hasMore: false, size: 20 } }) })
  })
  await page.route('**/api/content/taxonomy**', route => route.fulfill({ contentType: 'application/json', body: '{"code":200,"data":{"dimensions":[]}}' }))
  await page.route('**/game-hero-cover-*.svg', route => {
    const index = Number(route.request().url().match(/game-hero-cover-(\d)/)![1])
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="' + ['#455a79', '#65577d', '#42675f', '#a55c6b', '#87722f'][index] + '"/><circle cx="620" cy="110" r="65" fill="#eedbb0"/><path d="M180 450L480 80L720 450Z" fill="#9f8cb3"/><path d="M400 450L680 230L800 400V450Z" fill="#46505f"/><rect x="20" y="75" width="450" height="210" rx="12" fill="#fafafa"/><text x="40" y="145" font-family="sans-serif" font-size="48" font-weight="bold" fill="#181818">TEST GAME</text><text x="40" y="195" font-family="sans-serif" font-size="28" fill="#181818">Start / Continue</text><text x="40" y="245" font-family="sans-serif" font-size="24" fill="#181818">Settings / Exit</text></svg>' })
  })
  await page.route('**/game-publisher.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#e4d6f5"/><circle cx="24" cy="18" r="8" fill="#65577d"/><path d="M8 48V40a16 16 0 0 1 32 0V48" fill="#65577d"/></svg>' }))
  await page.route('**/missing-game-publisher.svg', route => route.fulfill({ status: 404, body: '' }))
}

test('game Hero keeps its desktop showcase and uses spacious portrait cards on mobile', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const requests: string[] = []
  await mockGames(page, gate, requests)
  const widths = info.project.name.includes('mobile') ? [412, 320, 768] : [1920, 1440, 1024]
  const loading = new Map<number, number>()
  try {
    await openGames(page)
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await expect(page.getByTestId('games-popular-skeleton')).toBeVisible()
      loading.set(width, (await page.getByTestId('game-showcase-feature').boundingBox())!.height)
    }
  } finally { release() }
  const hero = page.getByTestId('game-feature-showcase')
  const feature = hero.getByTestId('game-showcase-feature')
  await expect(hero).toBeVisible()
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      await selectGame(page, 0)
      const bounds = (await feature.boundingBox())!
      const root = (await hero.boundingBox())!
      expect(bounds.height).toBeCloseTo(loading.get(width)!, 0)
      expect(await hero.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await expect(feature.getByTestId('game-showcase-summary')).toHaveText(games[0]!.editorRecommendation)
      const before = requests.length
      if (root.width < 640) {
        expect(bounds.height).toBeGreaterThan(bounds.width)
        expect(Math.abs(bounds.x + bounds.width / 2 - root.x - root.width / 2)).toBeLessThan(1)
        await expect(hero.getByTestId('game-mobile-preview')).toHaveCount(2)
        await expect(feature.getByTestId('game-showcase-identity')).toContainText('Unity')
        const title = (await feature.getByTestId('game-showcase-title').boundingBox())!
        expect(title.y).toBeGreaterThanOrEqual(bounds.y)
        expect(title.y + title.height).toBeLessThanOrEqual(bounds.y + bounds.height)
        const meta = hero.getByTestId('game-mobile-meta')
        await expect(meta).toContainText('作品发布者')
        await expect(meta).toContainText('302')
        expect((await meta.boundingBox())!.y).toBeGreaterThanOrEqual(bounds.y + bounds.height)
      } else {
        await expect(hero.getByTestId('game-showcase-choices')).toBeVisible()
        await expect(feature.getByTestId('game-showcase-stats')).toContainText('浏览')
        await expect(feature.getByTestId('game-showcase-stats')).toContainText('喜欢')
        await expect(feature.getByTestId('game-showcase-meta')).toContainText('作品发布者')
      }
      await selectGame(page, 1)
      await expect(feature).toHaveAttribute('data-active-id', games[1]!.id)
      await expect(feature.getByTestId('game-showcase-title')).toHaveText(games[1]!.title)
      expect(requests.length).toBe(before)
      await selectGame(page, 0)
      await page.screenshot({ path: info.outputPath(`game-epic-${width}-${theme}.png`), scale: 'css', animations: 'disabled' })
    }
  }
})

test('mobile game posters switch through side previews and retain working links', async ({ page }, info) => {
  test.skip(!info.project.name.includes('mobile'), 'Mobile poster interaction')
  await page.setViewportSize({ width: 412, height: 950 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockGames(page)
  await openGames(page)
  const hero = page.getByTestId('game-feature-showcase')
  const feature = hero.getByTestId('game-showcase-feature')
  await expect(feature).toHaveAttribute('data-active-id', games[0]!.id)
  await tapVisiblePreview(hero.getByTestId('game-mobile-preview').nth(1), hero.locator('.game-showcase__layout'))
  await expect(feature).toHaveAttribute('data-active-id', games[1]!.id)
  await swipeCarousel(page, hero, 1, hero.locator('.game-showcase__layout'), 100, 0.25)
  await expect(feature).toHaveAttribute('data-active-id', games[2]!.id)
  await expect(feature.getByTestId('game-showcase-link')).toBeHidden()
  await feature.getByTestId('game-showcase-title-link').tap()
  await expect(page).toHaveURL(url => url.pathname === '/games/' + games[2]!.id)
})

test('game Hero rotates over artwork and resumes after pointer selection while preserving interaction pauses', async ({ page }) => {
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mockGames(page)
  await openGames(page)
  const hero = page.getByTestId('game-feature-showcase')
  const feature = hero.getByTestId('game-showcase-feature')
  await expect(hero).toBeVisible()
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  await page.mouse.move(0, 0)
  await page.clock.fastForward(8000)
  await expect(feature).toHaveAttribute('data-active-id', games[1]!.id)
  await feature.hover()
  await page.clock.fastForward(8000)
  await expect(feature).toHaveAttribute('data-active-id', games[2]!.id)
  const directory = hero.getByTestId('game-showcase-choices')
  await (await directory.isVisible() ? directory : hero.locator('.game-showcase__tags')).hover()
  await page.clock.fastForward(16000)
  await expect(feature).toHaveAttribute('data-active-id', games[2]!.id)
  await selectGame(page, 3)
  await feature.hover()
  if ((await hero.boundingBox())!.width >= 640) expect(await hero.evaluate(element => element.contains(document.activeElement))).toBe(true)
  expect(await page.evaluate(() => document.activeElement!.matches(':focus-visible'))).toBe(false)
  await page.clock.fastForward(8000)
  await expect(feature).toHaveAttribute('data-active-id', games[4]!.id)
  await hero.getByTestId('game-showcase-cover-link').focus()
  await page.keyboard.press('ArrowRight')
  await expect(feature).toHaveAttribute('data-active-id', games[5]!.id)
  await page.clock.fastForward(16000)
  await expect(feature).toHaveAttribute('data-active-id', games[5]!.id)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await hero.getByTestId('game-showcase-cover-link').evaluate(element => (element as HTMLElement).blur())
  await expect(hero.locator('.carousel-progress')).toHaveAttribute('data-running', 'false')
  await page.clock.fastForward(16000)
  await expect(feature).toHaveAttribute('data-active-id', games[5]!.id)
})

test('mobile game swipes slide the whole poster and publisher metadata in the swipe direction', async ({ page }, info) => {
  test.skip(!info.project.name.includes('mobile'), 'Mobile poster motion')
  await page.setViewportSize({ width: 412, height: 950 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mockGames(page)
  await openGames(page)
  const hero = page.getByTestId('game-feature-showcase')
  await expect(hero.locator('.game-poster-enter-active, .game-poster-leave-active')).toHaveCount(0)
  const frames = hero.evaluate(element => new Promise<Array<Array<{ opacity: number; x: number }>>>(resolve => {
    const phases: Array<Array<{ opacity: number; x: number }>> = []
    let sampling = false
    const observer = new MutationObserver(() => {
      if (sampling) return
      const current = element.querySelector(phases.length ? '.game-poster-enter-active' : '.game-poster-leave-active')
      if (!current) return
      sampling = true
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const transitions = current.getAnimations().filter(animation => animation instanceof CSSTransition && (animation.effect as KeyframeEffect).target === current)
        if (!transitions.length) { sampling = false; return }
        transitions.forEach(animation => animation.pause())
        const duration = Math.max(...transitions.map(animation => Number(animation.effect!.getComputedTiming().duration)))
        phases.push([0, duration / 2, duration].map(time => {
          transitions.forEach(animation => { animation.currentTime = time })
          return { opacity: Number(getComputedStyle(current).opacity), x: new DOMMatrixReadOnly(getComputedStyle(current).transform).m41 }
        }))
        sampling = false
        transitions.forEach(animation => animation.finish())
        if (phases.length === 2) { observer.disconnect(); resolve(phases) }
      }))
    })
    observer.observe(element, { attributes: true, childList: true, subtree: true })
  }))
  await swipeCarousel(page, hero, 1, hero.locator('.game-showcase__layout'), 100, 0.25)
  const [leaving, entering] = await frames
  expect(leaving![0]!.opacity).toBeGreaterThan(0.9)
  expect(leaving![1]!.opacity).toBeLessThan(leaving![0]!.opacity)
  expect(leaving![2]!.opacity).toBe(0)
  expect(leaving![2]!.x).toBeLessThan(0)
  expect(entering![0]!.opacity).toBe(0)
  expect(entering![0]!.x).toBeGreaterThan(0)
  expect(entering![1]!.opacity).toBeGreaterThan(0)
  expect(entering![2]).toEqual({ opacity: 1, x: 0 })
  await expect(hero.getByTestId('game-showcase-feature')).toHaveAttribute('data-active-id', games[1]!.id)
  await expect(hero.getByTestId('game-mobile-meta')).toContainText('作品发布者')
  await expect(hero.getByTestId('game-showcase-summary')).toHaveText(games[1]!.editorRecommendation)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await swipeCarousel(page, hero, -1, hero.locator('.game-showcase__layout'), 100, 0.25)
  await expect(hero.getByTestId('game-showcase-feature')).toHaveAttribute('data-active-id', games[0]!.id)
  await expect(hero.locator('.game-poster-enter-active, .game-poster-leave-active')).toHaveCount(0)
})

test.describe('game corner compositing', () => {
  test.use({ deviceScaleFactor: 1.25 })
  test('game poster corners do not expose the underlying cover through the scrim in either theme', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockGames(page)
    let color = 'white'
    await page.route('**/game-hero-cover-*.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="${color}"/></svg>` }))
    for (const theme of ['dark', 'light'] as const) {
      color = theme === 'dark' ? 'white' : 'black'
      await page.emulateMedia({ colorScheme: theme })
      await openGames(page)
      const feature = page.getByTestId('game-showcase-feature')
      await expect.poll(() => feature.getByTestId('game-showcase-cover').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
      for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
        await page.setViewportSize({ width, height: 1000 })
        const excess = await coverEdgeBrightnessExcess(page, feature, info.outputPath(`game-corner-${width}-${theme}.png`), theme === 'dark' ? 'bright' : 'dark')
        expect(excess).toBeLessThanOrEqual(8)
      }
    }
  })
})
