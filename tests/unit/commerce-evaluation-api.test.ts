/**
 * 商品评价三组接口（商品页 / 商户后台 / 平台处置台）的传输契约。
 *
 * 钉住：路径与动词、查询参数名（filter / replied / visibility 各归各的端点）、
 * 写评价的请求体里没有商品 id（评的是哪件由订单行决定），
 * 以及 id 字符串化与 countByScore 的数字键——JSON 的对象键永远是字符串。
 */
import {
  fetchEvaluationSummary,
  fetchMyOrderEvaluations,
  fetchProductEvaluations,
  submitEvaluation
} from '../../app/features/commerce/api/product-evaluation'
import { fetchMerchantEvaluations, replyEvaluation } from '../../app/features/commerce/api/merchant-evaluation'
import {
  fetchAdminEvaluations,
  hideEvaluation,
  unhideEvaluation
} from '../../app/features/commerce/api/evaluation-moderation'
import type { Fetcher } from '../../app/services/http'

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: Record<string, unknown> }> = []
  const fetcher = vi.fn(async (url: string, options: Record<string, unknown>) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function pageOf<T>(content: T[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 1, size: 10 }
}

const publicWire = {
  id: 9001,
  productId: 113,
  productTitle: null,
  score: 1,
  sentiment: 'NEGATIVE',
  content: '和图片不一样',
  imageUrls: null,
  anonymous: false,
  systemDefault: false,
  author: { userId: 7, displayName: '夜流', avatar: null },
  skuName: null,
  createdAt: '2026-09-20T08:00:00Z',
  reply: null
}

describe('storefront evaluation api', () => {
  it('fetchEvaluationSummary turns the string score keys into numbers and fills the missing ones', async () => {
    const { calls, fetcher } = recordingFetcher({
      total: 3, averageScore: 3.7, positive: 2, neutral: 0, negative: 1, withImages: 1, systemDefaults: 1,
      countByScore: { 1: 1, 5: 2 }
    })

    const summary = await fetchEvaluationSummary('113', { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/storefront/products/113/evaluation-summary')
    expect(summary.countByScore).toEqual({ 1: 1, 2: 0, 3: 0, 4: 0, 5: 2 })
    expect(summary.averageScore).toBe(3.7)
    expect(summary.systemDefaults).toBe(1)
  })

  it('fetchProductEvaluations sends filter/page/size and stringifies every id', async () => {
    const { calls, fetcher } = recordingFetcher(pageOf([publicWire, { ...publicWire, id: 9002, author: null, anonymous: true }]))

    const page = await fetchProductEvaluations('113', { filter: 'negative', page: 2, size: 10 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/storefront/products/113/evaluations')
    expect(calls[0]?.options.query).toEqual({ filter: 'negative', page: 2, size: 10 })
    expect(page.content[0]).toMatchObject({ id: '9001', productId: '113', imageUrls: [] })
    expect(page.content[0]?.author?.userId).toBe('7')
    // 匿名评价服务端不下发作者，映射层不能凭空造一个出来
    expect(page.content[1]?.author).toBeNull()
  })
})

describe('buyer evaluation api', () => {
  it('fetchMyOrderEvaluations reads the evaluations hanging off one order', async () => {
    const { calls, fetcher } = recordingFetcher([{
      id: 1, orderLineId: 1001, score: 5, content: null, imageUrls: ['https://cdn.example.com/a.png'],
      anonymous: false, systemDefault: false, createdAt: '2026-09-21T08:00:00Z', reply: null, hidden: true, hiddenReason: '广告'
    }])

    const list = await fetchMyOrderEvaluations('42', { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/orders/42/evaluations')
    expect(list[0]).toMatchObject({ id: '1', orderLineId: '1001', hidden: true, hiddenReason: '广告' })
  })

  it('submitEvaluation posts under the order line and never names the product', async () => {
    const { calls, fetcher } = recordingFetcher({
      id: 5, orderLineId: 1001, score: 4, content: '不错', imageUrls: [], anonymous: true, systemDefault: false,
      createdAt: '2026-09-21T08:00:00Z', reply: null, hidden: false, hiddenReason: null
    })
    const input = { score: 4, content: '不错', imageUrls: [], anonymous: true }

    const created = await submitEvaluation('42', '1001', input, { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/orders/42/lines/1001/evaluation')
    expect(calls[0]?.options.method).toBe('POST')
    expect(calls[0]?.options.body).toEqual(input)
    expect(created.orderLineId).toBe('1001')
  })
})

describe('merchant evaluation api', () => {
  it('fetchMerchantEvaluations filters by reply state and never sends a merchant id', async () => {
    const { calls, fetcher } = recordingFetcher(pageOf([{ ...publicWire, productTitle: '亚克力立牌' }]))

    const page = await fetchMerchantEvaluations({ replied: 'unreplied', page: 1, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/merchant/evaluations')
    expect(calls[0]?.options.query).toEqual({ replied: 'unreplied', page: 1, size: 20 })
    expect(page.content[0]).toMatchObject({ id: '9001', productTitle: '亚克力立牌' })
  })

  it('replyEvaluation posts the reply text', async () => {
    const { calls, fetcher } = recordingFetcher({ ...publicWire, reply: { content: '已补发', repliedAt: '2026-09-22T08:00:00Z' } })

    const updated = await replyEvaluation('9001', '已补发', { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/merchant/evaluations/9001/reply')
    expect(calls[0]?.options.method).toBe('POST')
    expect(calls[0]?.options.body).toEqual({ content: '已补发' })
    expect(updated.reply?.content).toBe('已补发')
  })
})

describe('evaluation moderation api', () => {
  const moderationWire = {
    id: 9001, productId: 113, productTitle: '亚克力立牌', productCoverUrl: '/api/content/media-assets/501/content',
    orderLineId: null, authorUserId: 7,
    authorName: '夜流', authorAvatar: null, anonymous: true, systemDefault: false, score: 1, content: '差', imageUrls: null,
    skuName: null, createdAt: '2026-09-20T08:00:00Z', replyContent: null, repliedAt: null,
    hiddenBy: 1, hiddenByName: '总编管理', hiddenReason: '人身攻击', hiddenAt: '2026-09-22T08:00:00Z'
  }

  it('fetchAdminEvaluations filters by visibility and keeps imported rows without an order line', async () => {
    const { calls, fetcher } = recordingFetcher(pageOf([moderationWire]))

    const page = await fetchAdminEvaluations({ visibility: 'hidden', page: 1, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/admin/commerce/evaluations')
    expect(calls[0]?.options.query).toEqual({ visibility: 'hidden', page: 1, size: 20 })
    expect(page.content[0]).toMatchObject({
      id: '9001',
      productId: '113',
      productCoverUrl: '/api/content/media-assets/501/content',
      orderLineId: null,
      authorUserId: '7',
      hiddenBy: '1',
      hiddenByName: '总编管理',
      imageUrls: []
    })
  })

  it('fetchAdminEvaluations forwards focus, trimmed keyword, productId and authorUserId', async () => {
    const { calls, fetcher } = recordingFetcher(pageOf([moderationWire]))

    await fetchAdminEvaluations({
      visibility: 'all',
      focus: 'negative',
      keyword: '  掉漆  ',
      productId: '113',
      authorUserId: '7',
      page: 2,
      size: 20
    }, { fetcher })

    expect(calls[0]?.options.query).toEqual({
      visibility: 'all',
      focus: 'negative',
      keyword: '掉漆',
      productId: '113',
      authorUserId: '7',
      page: 2,
      size: 20
    })
  })

  it('hideEvaluation posts the reason; unhideEvaluation posts nothing', async () => {
    const hide = recordingFetcher(moderationWire)
    await hideEvaluation('9001', '人身攻击', { fetcher: hide.fetcher })
    expect(hide.calls[0]?.url).toBe('/api/admin/commerce/evaluations/9001/hide')
    expect(hide.calls[0]?.options.body).toEqual({ reason: '人身攻击' })

    const unhide = recordingFetcher({ ...moderationWire, hiddenBy: null, hiddenReason: null, hiddenAt: null })
    const restored = await unhideEvaluation('9001', { fetcher: unhide.fetcher })
    expect(unhide.calls[0]?.url).toBe('/api/admin/commerce/evaluations/9001/unhide')
    expect(unhide.calls[0]?.options.method).toBe('POST')
    expect(unhide.calls[0]?.options.body).toBeUndefined()
    expect(restored.hiddenBy).toBeNull()
  })
})
