import { expect, test, type Page, type Route } from '@playwright/test'
import { signInRecommendationViewer } from '../fixtures/recommendation-viewer'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const firstBatch = '11111111-1111-4111-8111-111111111111'
const secondBatch = '22222222-2222-4222-8222-222222222222'
type Exposure = { batchId: string; type: string; category?: string; articleIds: string[]; clicked: boolean }
const kinds = [
  { type: 'VIDEO', path: 'video' }, { type: 'MUSIC', path: 'music' }, { type: 'GALLERY', path: 'gallery' },
  { type: 'LITERATURE', path: 'literature' }, { type: 'GAME', path: 'games' }
] as const

function items(type: string, from: number, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: String(990000 + from + index), authorId: '42', type, title: `星光作品 ${from + index + 1}`, summary: '关于友情与探索的故事。',
    cover: { id: '1', url: '/discovery-review.svg', width: 800, height: 450 }, tags: ['友情'], publishedAt: '2026-11-19T00:00:00Z',
    author: { id: '42', displayName: '创作者', avatarUrl: null }, stats: { views: 100, likes: 3, comments: 0, favorites: 1 },
    preview: type === 'GAME' ? { kind: type, engine: 'Godot' } : type === 'VIDEO' ? { kind: type, durationMs: 60000 }
      : type === 'MUSIC' ? { kind: type, artist: '音乐人', album: '星光', durationMs: 60000 }
        : type === 'LITERATURE' ? { kind: type, wordCount: 3000, readingMinutes: 8 }
          : { kind: type, layoutStyle: 'MASONRY', aspectRatio: '16:9' }
  }))
}

async function mocks(page: Page, type: string, options: { paginated?: boolean; empty?: boolean } = {}) {
  const requests: Array<{ category: string | null; order: string; cursor: string | null }> = []
  const exposures: Exposure[] = []
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { dimensions: [{ id: '1', articleType: type, key: 'genre', active: true,
    nameZh: '分类', nameEn: 'Category', selectionMode: 'MULTI', position: 0,
    terms: [{ id: '2', key: 'adventure', dimensionId: '1', nameZh: '冒险', nameEn: 'Adventure', active: true, position: 0, parentId: null }] }] }))
  await page.route('**/discovery-review.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#40545e"/><circle cx="600" cy="120" r="80" fill="#eddaa7"/></svg>' }))
  await page.route(/\/api\/v1\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => {
    const query = new URL(route.request().url()).searchParams
    const recommended = new URL(route.request().url()).pathname === '/api/v1/recommendations'
    const cursor = query.get('cursor')
    const seed = query.get('seed')
    const category = query.get('category')
    const order = recommended ? 'recommended' : query.get('sort')!
    requests.push({ category, order, cursor })
    const rebuilding = options.paginated && Boolean(cursor)
    const shuffled = Boolean(seed && seed !== '10')
    const rows = items(type, rebuilding || shuffled ? 100 : 0, recommended ? options.empty ? 0 : options.paginated ? 20 : 7 : 9)
    const hasMore = recommended && options.paginated && !cursor
    return fulfill(route, { items: rows, size: rows.length, hasMore, nextCursor: hasMore ? 'next' : null,
      personalized: recommended, seed: Number(seed ?? 10), batchId: recommended ? rebuilding || shuffled ? secondBatch : firstBatch : null,
      reasons: recommended ? rows.map(row => ({ articleId: row.id, channel: 'DISCOVERY', subject: null })) : [] })
  })
  await page.route('**/api/v1/recommendations/exposures', async route => {
    exposures.push(route.request().postDataJSON() as Exposure)
    await route.fulfill({ status: 204 })
  })
  return { requests, exposures }
}

for (const kind of kinds) {
  test(`${kind.type} distinguishes a recommendation batch from the full category catalogue`, async ({ page }, info) => {
    test.setTimeout(60_000)
    const { requests } = await mocks(page, kind.type)
    await signInRecommendationViewer(page, `/${kind.path}?category=adventure`)
    await expect(page.getByTestId('content-discovery-grid').getByTestId('mixed-content-card')).toHaveCount(7)
    await expect(page.getByTestId('content-feed-category-all')).toHaveText('全部分类')
    const end = page.getByTestId('content-discovery-sentinel').getByTestId('infinite-scroll-end')
    await end.scrollIntoViewIfNeeded()
    await expect(end).toHaveText('已经没有余粮啦，看看其他内容吧~')
    await expect(page.getByTestId('content-discovery-recommendation-end')).toHaveCount(0)
    await expect(page.getByTestId('content-discovery-next-batch')).toHaveCount(0)
    await expect(page.getByTestId('content-discovery-catalogue')).toHaveCount(0)
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of info.project.name.includes('mobile') ? [412, 320] : [1440, 1024]) {
        await page.setViewportSize({ width, height: 1000 })
        await end.scrollIntoViewIfNeeded()
        expect(await end.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`recommendation-end-${width}-${theme}.png`), animations: 'disabled', scale: 'css' })
      }
    }
    await page.getByTestId('content-feed-order-latest').click()
    await expect(page).toHaveURL(new RegExp(`/${kind.path}\\?category=adventure&sort=latest$`))
    await expect(page.getByTestId('content-discovery-grid').getByTestId('mixed-content-card')).toHaveCount(9)
    expect(requests.some(request => request.order === 'latest' && request.category === 'adventure')).toBe(true)
  })
}

test('records only visible recommendations and retains the scope and batch for clicks', async ({ page }) => {
  const { exposures } = await mocks(page, 'GAME', { paginated: true })
  await signInRecommendationViewer(page, '/games?category=adventure')
  const cards = page.getByTestId('content-discovery-grid').getByTestId('content-feedback-card')
  await expect(cards).toHaveCount(20)
  await cards.first().scrollIntoViewIfNeeded()
  await expect.poll(() => exposures.length).toBeGreaterThan(0)
  expect(exposures.flatMap(entry => entry.articleIds)).not.toContain('990019')
  expect(exposures.every(entry => entry.batchId === firstBatch && entry.type === 'game' && entry.category === 'adventure')).toBe(true)
  await page.route('**/api/v1/content/articles/990000', route => fulfill(route, {
    ...items('GAME', 0, 1)[0], status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL', bodyHtml: '', version: 1,
    updatedAt: '2026-11-19T00:00:00Z', taxonomy: [], content: { kind: 'GAME', developer: '', engine: 'Godot', releaseDate: null, releases: [] }
  }))
  await page.route('**/api/v1/interaction/articles/990000/**', route => fulfill(route, { items: [], hasMore: false }))
  await page.route('**/api/v1/collections/articles/990000/**', route => fulfill(route, { collected: false }))
  await page.route('**/api/v1/recommendations/related/**', route => fulfill(route, []))
  await cards.first().locator('a[href="/games/990000"]').first().click()
  await expect.poll(() => exposures.filter(entry => entry.clicked).length).toBe(1)
  expect(exposures.find(entry => entry.clicked)).toMatchObject({ batchId: firstBatch, articleIds: ['990000'], category: 'adventure' })
})

test('preserves rendered cards and appends deduplicated items when a recommendation batch expires during pagination', async ({ page }) => {
  await mocks(page, 'GAME', { paginated: true })
  await signInRecommendationViewer(page, '/games?category=adventure')
  const cards = page.getByTestId('content-discovery-grid').getByTestId('content-feedback-card')
  await expect(cards).toHaveCount(20)
  await page.getByTestId('content-discovery-sentinel').scrollIntoViewIfNeeded()
  await expect(cards).toHaveCount(40)
  await expect(cards.first()).toHaveAttribute('data-article-id', '990000')
  await expect(cards.nth(20)).toHaveAttribute('data-article-id', '990100')
  await expect(page.getByTestId('content-discovery-sentinel').getByTestId('infinite-scroll-end')).toHaveText('已经没有余粮啦，看看其他内容吧~')
})

test('an empty recommendation batch shows a plain empty state and allows switching to latest via header', async ({ page }) => {
  await mocks(page, 'GAME', { empty: true })
  await signInRecommendationViewer(page, '/games?category=adventure')
  await expect(page.getByTestId('empty-state')).toContainText('暂时没有匹配的推荐')
  await expect(page.getByTestId('empty-state')).toHaveClass(/ui-empty-state--plain/)
  await expect(page.getByTestId('content-discovery-catalogue')).toHaveCount(0)
  await page.getByTestId('content-feed-order-latest').click()
  await expect(page.getByTestId('content-discovery-grid').getByTestId('mixed-content-card')).toHaveCount(9)
})
