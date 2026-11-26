import { expect, test, type Page, type Route } from '@playwright/test'
import { expectCarouselControls, selectCarouselItem } from '../fixtures/carousel-controls'

test.use({ locale: 'zh-CN' })

const ids = ['9007199254740993', '9007199254740995']
const titles = ['精选视频：晨光', '精选视频：夜航']
const cover = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><rect width="960" height="540" fill="#75678d"/><circle cx="650" cy="180" r="100" fill="#e9d8ac"/><path d="M0 440L350 160L760 540H0" fill="#494254"/></svg>'
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })

async function enterVideo(page: Page) {
  await page.route('**/api/content/feed**', route => fulfill(route, {
    items: ids.map((id, i) => ({ id, authorId: '42', type: 'VIDEO', title: titles[i], summary: '', cover: { id: '1', url: '/hero-fixture.svg', width: 960, height: 540 },
      author: { id: '42', displayName: 'Test author', avatarUrl: null }, stats: { views: 20, likes: 2, comments: 0, favorites: 0 },
      publishedAt: '2026-11-09T00:00:00Z', tags: [], preview: { kind: 'VIDEO', durationMs: 60_000 } })),
    nextCursor: null, hasMore: false, size: 20
  }))
  await page.route('**/api/content/taxonomy**', route => fulfill(route, { dimensions: [] }))
  await page.route('**/hero-fixture.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: cover }))
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) await desktop.locator('[data-nav-key="video"]').click()
  else {
    await page.getByTestId('topbar-mobile-menu').click()
    await page.getByTestId('mobile-sidebar-drawer').locator('[data-nav-key="video"]').click()
  }
  await expect(page.getByTestId('video-hero-cover-link')).toBeVisible()
}

async function activeSidebarFooter(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) return desktop.getByTestId('sidebar-footer')
  const drawer = page.getByTestId('mobile-sidebar-drawer')
  if ((await drawer.getAttribute('data-open')) !== 'true') {
    await page.getByTestId('topbar-mobile-menu').click()
    await expect(drawer).toHaveAttribute('data-open', 'true')
  }
  return drawer.getByTestId('sidebar-footer')
}

test('footer opens documentation and the public sidebar has no duplicate entry', async ({ page }, info) => {
  await page.route('**/api/content/documents/categories', route => fulfill(route, []))
  await page.route(/\/api\/content\/documents(?:\?.*)?$/, route => fulfill(route, { content: [], totalElements: 0, totalPages: 0, number: 0, size: 30 }))
  await enterVideo(page)
  await expect(page.locator('[data-nav-key="documentation"]')).toHaveCount(0)
  const footer = page.getByTestId('app-footer')
  await expect(footer.locator('a')).toHaveCount(0)
  await expect(footer).not.toContainText('服务条款')
  await expect(footer).not.toContainText('用户文档')
  expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)

  const sidebarFooter = await activeSidebarFooter(page)
  const docs = sidebarFooter.getByTestId('sidebar-docs')
  await expect(docs).toHaveAttribute('href', '/docs')
  await expect(sidebarFooter.getByRole('link', { name: '关于我们', exact: true })).toHaveAttribute('href', '/docs/about')
  await expect(sidebarFooter.getByRole('link', { name: '隐私政策', exact: true })).toHaveAttribute('href', '/docs/privacy-policy')
  await expect(sidebarFooter.getByRole('link', { name: '用户协议', exact: true })).toHaveAttribute('href', '/docs/user-agreement')
  expect(await sidebarFooter.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await sidebarFooter.screenshot({ path: info.outputPath('sidebar-documents.png'), scale: 'css' })
  await docs.click()
  await expect(page).toHaveURL(/\/docs$/)
  await expect(page.getByTestId('documentation-index')).toBeVisible()
})

test('footer shortcuts and authentication notices open readable handbook pages', async ({ page }, info) => {
  const documents = [
    { slug: 'about', title: '关于我们' },
    { slug: 'privacy-policy', title: '隐私政策' },
    { slug: 'user-agreement', title: '用户协议' }
  ].map((document, i) => ({ ...document, id: String(i + 10), categoryId: '4', categoryTitle: '关于我们', summary: '站点说明与使用约定。',
    status: 'PUBLISHED', position: i, version: 0, updatedAt: '2026-11-09T00:00:00Z', publishedAt: '2026-11-09T00:00:00Z',
    bodyHtml: Array.from({ length: 24 }, (_, section) => `<h2>使用说明 ${section + 1}</h2><p>如需帮助，请通过站内私信联系管理员。</p>`).join('') }))
  await page.route(/\/api\/content\/documents(?:\?.*)?$/, route => fulfill(route, { content: documents, totalElements: 3, totalPages: 1, number: 0, size: 100 }))
  for (const document of documents) await page.route(`**/api/content/documents/${document.slug}`, route => fulfill(route, document))
  await page.goto('/auth/login')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const terms = page.getByTestId('auth-panel-terms')
  await expect(terms.getByRole('link', { name: '用户协议' })).toHaveAttribute('href', '/docs/user-agreement')
  await terms.getByRole('link', { name: '隐私政策' }).click()
  await expect(page.getByTestId('documentation-reader').getByRole('heading', { level: 1 })).toHaveText('隐私政策')

  const footer = page.getByTestId('app-footer')
  for (const document of documents) {
    const sidebarFooter = await activeSidebarFooter(page)
    await sidebarFooter.getByRole('link', { name: document.title, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/docs/${document.slug}$`))
    await expect(page.getByTestId('documentation-reader').getByRole('heading', { level: 1 })).toHaveText(document.title)
    const checkedFooter = await activeSidebarFooter(page)
    await expect(checkedFooter.getByRole('link', { name: document.title, exact: true })).toHaveAttribute('aria-current', 'page')
    if (info.project.name.includes('mobile')) {
      await page.getByTestId('mobile-sidebar-drawer').getByTestId('sidebar-toggle').click()
      await expect(page.getByTestId('mobile-sidebar-drawer')).toHaveAttribute('data-open', 'false')
    }
  }
  const focusFooter = await activeSidebarFooter(page)
  await focusFooter.getByRole('link', { name: '关于我们', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/docs\/about$/)
  await expect(page.getByTestId('documentation-reader').getByRole('heading', { level: 1 })).toHaveText('关于我们')
  if (!info.project.name.includes('mobile')) {
    await page.setViewportSize({ width: 1440, height: 650 })
    const outline = page.getByTestId('documentation-outline')
    await expect(outline).toBeVisible()
    expect(await outline.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
    await expect.poll(async () => {
      const outlineBounds = await outline.boundingBox()
      const footerBounds = await footer.boundingBox()
      return outlineBounds && footerBounds ? outlineBounds.y + outlineBounds.height - footerBounds.y : Infinity
    }).toBeLessThan(0)
    await outline.getByRole('link', { name: '使用说明 24', exact: true }).click()
    await expect(page.getByTestId('documentation-reader').locator('article').getByRole('heading', { name: '使用说明 24', exact: true })).toBeInViewport()
  }
  const sizes = info.project.name.includes('mobile') ? [412, 320] : [1440]
  for (const width of sizes) {
    await page.setViewportSize({ width, height: 900 })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveClass(colorScheme === 'dark' ? /dark/ : /light/)
      expect(await footer.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      const sidebarFooter = await activeSidebarFooter(page)
      expect(await sidebarFooter.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      for (const link of await sidebarFooter.locator('a').all()) {
        await expect(link).toBeVisible()
        expect(await link.evaluate(element => getComputedStyle(element).textDecorationLine)).toBe('none')
      }
      await page.mouse.move(0, 0)
      await footer.screenshot({ path: info.outputPath(`footer-${width}-${colorScheme}.png`), scale: 'css' })
      if (info.project.name.includes('mobile')) {
        await page.getByTestId('mobile-sidebar-drawer').getByTestId('sidebar-toggle').click()
        await expect(page.getByTestId('mobile-sidebar-drawer')).toHaveAttribute('data-open', 'false')
      }
    }
  }
})

test('hero cover and title open the current video while indicators only change slides', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/content/articles/*', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)!
    return fulfill(route, { id, authorId: '42', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL', slug: null,
      title: titles[ids.indexOf(id)], summary: '', bodyHtml: '', version: 1, tags: [], taxonomy: [], cover: null,
      publishedAt: '2026-11-09T00:00:00Z', updatedAt: '2026-11-09T00:00:00Z',
      author: { id: '42', displayName: 'Test author', avatarUrl: null }, stats: { views: 20, likes: 2, comments: 0, favorites: 0 }, content: { kind: 'VIDEO', episodes: [] } })
  })
  await page.route('**/api/users/42', route => fulfill(route, { id: '42', nickname: 'Test author', role: 'USER', level: 1 }))
  await page.route('**/api/interaction/articles/*/status', route => fulfill(route, { liked: false }))
  await page.route('**/api/collections/articles/*/status', route => fulfill(route, { collected: false }))
  await page.route('**/api/interaction/articles/*/comments?**', route => fulfill(route, { items: [], nextCursor: null, hasMore: false }))
  await page.route('**/api/recommendations/related/*?**', route => fulfill(route, []))
  await enterVideo(page)
  const hero = page.getByTestId('video-hero-carousel')
  const link = page.getByTestId('video-hero-cover-link')
  await expect(link).toHaveAttribute('href', `/video/${ids[0]}`)
  const previous = hero.getByTestId('video-hero-previous')
  await hero.hover()
  await expectCarouselControls(hero)
  await selectCarouselItem(page, hero, 1)
  await expect(link).toHaveAttribute('href', `/video/${ids[1]}`)
  await expect(page.getByTestId('video-hero-thumbnail-1')).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/\/video$/)
  await previous.focus()
  await previous.press('Enter')
  await expect(link).toHaveAttribute('href', `/video/${ids[0]}`)
  await selectCarouselItem(page, hero, 1)
  await expect(page).toHaveURL(/\/video$/)
  await expect(link).toHaveAttribute('href', `/video/${ids[1]}`)
  await expect(link.getByRole('button')).toHaveCount(0)
  await hero.screenshot({ path: info.outputPath('video-hero-link.png'), scale: 'css' })
  await page.getByTestId('video-hero-title').click()
  await expect(page).toHaveURL(new RegExp(`/video/${ids[1]}$`))
  await expect(page.getByTestId('video-detail-title')).toHaveText(titles[1]!)
  await page.goBack()
  await expect(link).toBeVisible()
  await selectCarouselItem(page, hero, 0)
  await link.click({ position: { x: 24, y: 24 } })
  await expect(page).toHaveURL(new RegExp(`/video/${ids[0]}$`))
  await page.goBack()
  await expect(link).toBeVisible()
  if ((await hero.boundingBox())!.width < 640) {
    await hero.getByTestId('video-hero-next').focus()
    await page.keyboard.press('Enter')
  } else {
    await page.getByTestId('video-hero-thumbnail-1').focus()
    await page.keyboard.press('Space')
  }
  await expect(link).toHaveAttribute('href', `/video/${ids[1]}`)
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/video/${ids[1]}$`))
})

test('video progress outline follows thumbnail corners at desktop and narrow widths', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enterVideo(page)
  const hero = page.getByTestId('video-hero-carousel')
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 })
    const thumbnail = hero.getByTestId('video-hero-thumbnail-0')
    await expect(thumbnail).toBeVisible()
    const geometry = await thumbnail.evaluate(element => {
      const svg = element.querySelector('svg')!
      const rect = element.querySelector<SVGRectElement>('.carousel-progress__stroke')!
      const host = element.getBoundingClientRect()
      const outline = rect.getBoundingClientRect()
      return {
        viewBox: svg.getAttribute('viewBox'),
        radius: parseFloat(getComputedStyle(element).borderTopLeftRadius),
        rx: parseFloat(getComputedStyle(rect).rx), ry: parseFloat(getComputedStyle(rect).ry),
        stroke: parseFloat(getComputedStyle(rect).strokeWidth),
        widthDifference: Math.abs(host.width - outline.width), heightDifference: Math.abs(host.height - outline.height)
      }
    })
    expect(geometry.viewBox).toBeNull()
    expect(geometry.rx).toBe(geometry.radius)
    expect(geometry.ry).toBe(geometry.radius)
    expect(geometry.stroke).toBe(6)
    expect(geometry.widthDifference).toBeLessThan(1)
    expect(geometry.heightDifference).toBeLessThan(1)
    await thumbnail.screenshot({ path: info.outputPath(`video-progress-outline-${width}.png`), scale: 'css' })
  }
})

test('video hero overlaps cover transitions and preserves focus when navigation is reversed', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await enterVideo(page)
  const hero = page.getByTestId('video-hero-carousel')
  const link = hero.getByTestId('video-hero-cover-link')
  await expect.poll(() => hero.evaluate(element => element.closest('[inert]') === null)).toBe(true)
  await expect.poll(() => hero.locator('img').evaluateAll(images => images.filter(image => image.getBoundingClientRect().width > 0)
    .every(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))).toBe(true)
  const originalLink = await link.elementHandle()
  const originalBounds = (await hero.boundingBox())!
  await link.focus()
  await expect(link).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(link).toHaveAttribute('href', `/video/${ids[1]}`)
  const samples = await hero.evaluate(async element => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const incoming = element.querySelector('.video-cover-enter-active')!
    const outgoing = element.querySelector('.video-cover-leave-active')!
    const transitions = element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition
      && (animation.effect as KeyframeEffect).target?.classList.contains('video-feature-carousel__artwork'))
    if (!incoming || !outgoing || !transitions.length) throw new Error('Missing overlapping cover transitions')
    transitions.forEach(animation => animation.pause())
    const frames = [0, 100, 250, 600].map(time => {
      transitions.forEach(animation => { animation.currentTime = time })
      return { incoming: Number(getComputedStyle(incoming).opacity), outgoing: Number(getComputedStyle(outgoing).opacity) }
    })
    transitions.forEach(animation => animation.finish())
    return frames
  })
  expect(samples[0]).toEqual({ incoming: 0, outgoing: 1 })
  expect(samples[1]!.incoming).toBeGreaterThan(0)
  expect(samples[1]!.incoming).toBeLessThan(1)
  expect(samples[1]!.outgoing).toBeGreaterThan(0)
  expect(samples[1]!.outgoing).toBeLessThan(1)
  expect(samples.at(-1)).toEqual({ incoming: 1, outgoing: 0 })
  expect(await link.evaluate((node, original) => node === original, originalLink)).toBe(true)
  await expect(link).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await expect(link).toHaveAttribute('href', `/video/${ids[1]}`)
  await expect(link).toBeFocused()
  await expect.poll(() => hero.locator('.video-feature-carousel__artwork').evaluateAll(visuals => visuals.filter(visual => getComputedStyle(visual).display !== 'none').length)).toBe(1)
  expect((await hero.boundingBox())!.height).toBeCloseTo(originalBounds.height, 0)
  await hero.screenshot({ path: info.outputPath('video-hero-motion.png'), scale: 'css' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('ArrowLeft')
  await expect(link).toHaveAttribute('href', `/video/${ids[0]}`)
  await expect(hero.locator('.video-feature-carousel__text').first()).toHaveCSS('animation-name', 'none')
  await expect(hero.getByTestId('video-hero-cover')).toHaveCSS('transform', 'none')
  expect(await hero.locator('.video-feature-carousel__artwork').evaluateAll(visuals => visuals
    .filter(visual => getComputedStyle(visual).display !== 'none').map(visual => getComputedStyle(visual).opacity))).toEqual(['1'])
})
