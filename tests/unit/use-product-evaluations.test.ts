/**
 * 商品页评价区的状态。
 *
 * 钉住：汇总与第一页各自成败（一边挂了另一边照常）、查看更多是追加而不是替换、
 * 换筛选时丢掉慢回来的旧结果（按请求序号而不是按筛选值判断）、
 * 以及失败后状态摆对——列表失败退回骨架，翻页失败留着已有几条等重试。
 */
import { effectScope } from 'vue'
import { useProductEvaluations } from '../../app/composables/commerce/useProductEvaluations'
import type { EvaluationPage } from '../../app/features/commerce/api/product-evaluation'
import type {
  EvaluationFilter,
  EvaluationSummary,
  PublicEvaluation
} from '../../app/features/commerce/model/evaluation'

function evaluation(id: string, score = 5): PublicEvaluation {
  return {
    id,
    productId: '113',
    productTitle: null,
    score,
    sentiment: score >= 4 ? 'POSITIVE' : score === 3 ? 'NEUTRAL' : 'NEGATIVE',
    content: `评价 ${id}`,
    imageUrls: [],
    anonymous: false,
    systemDefault: false,
    author: { userId: '7', displayName: '夜流', avatar: null },
    skuName: null,
    createdAt: '2026-09-20T08:00:00Z',
    reply: null
  }
}

function pageOf(ids: string[], totalPages = 1): EvaluationPage<PublicEvaluation> {
  return { content: ids.map((id) => evaluation(id)), totalElements: ids.length, totalPages, number: 1, size: 2 }
}

const SUMMARY: EvaluationSummary = {
  total: 3, averageScore: 3.7, positive: 2, neutral: 0, negative: 1, withImages: 1, systemDefaults: 0,
  countByScore: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 2 }
}

/** 手动放行的 promise：用来制造"先发的请求后回来"。 */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useProductEvaluations', () => {
  it('loads the summary and the first page, then appends further pages', async () => {
    const pageLoader = vi.fn(async (_id: string, _filter: EvaluationFilter, page: number) =>
      page === 1 ? pageOf(['1', '2'], 2) : pageOf(['3'], 2))
    const evaluations = useProductEvaluations({ pageSize: 2, pageLoader, summaryLoader: async () => SUMMARY })

    expect(evaluations.loaded.value).toBe(false)
    await evaluations.load('113')

    expect(evaluations.summary.value).toEqual(SUMMARY)
    expect(evaluations.items.value.map((item) => item.id)).toEqual(['1', '2'])
    expect(evaluations.hasMore.value).toBe(true)
    expect(pageLoader).toHaveBeenCalledWith('113', 'all', 1, 2)

    await evaluations.loadMore()

    expect(evaluations.items.value.map((item) => item.id)).toEqual(['1', '2', '3'])
    expect(evaluations.hasMore.value).toBe(false)
    expect(pageLoader).toHaveBeenLastCalledWith('113', 'all', 2, 2)
  })

  it('drops a slow response that belongs to a filter the buyer already left', async () => {
    const negative = deferred<EvaluationPage<PublicEvaluation>>()
    const pageLoader = vi.fn(async (_id: string, filter: EvaluationFilter) =>
      filter === 'negative' ? negative.promise : pageOf([filter === 'with_images' ? 'img' : 'all']))
    const evaluations = useProductEvaluations({ pageLoader, summaryLoader: async () => SUMMARY })
    await evaluations.load('113')

    const slow = evaluations.switchFilter('negative')
    await evaluations.switchFilter('with_images')
    negative.resolve(pageOf(['neg']))
    await slow

    expect(evaluations.filter.value).toBe('with_images')
    expect(evaluations.items.value.map((item) => item.id)).toEqual(['img'])
    expect(evaluations.loading.value).toBe(false)
  })

  it('discards a "show more" page that arrives after the filter changed', async () => {
    const second = deferred<EvaluationPage<PublicEvaluation>>()
    const pageLoader = vi.fn(async (_id: string, filter: EvaluationFilter, page: number) => {
      if (filter === 'all' && page === 2) return second.promise
      return filter === 'all' ? pageOf(['1', '2'], 2) : pageOf(['p'])
    })
    const evaluations = useProductEvaluations({ pageSize: 2, pageLoader, summaryLoader: async () => SUMMARY })
    await evaluations.load('113')

    const more = evaluations.loadMore()
    await evaluations.switchFilter('positive')
    second.resolve(pageOf(['3'], 2))
    await more

    expect(evaluations.items.value.map((item) => item.id)).toEqual(['p'])
  })

  it('keeps the list usable when the summary fails, and the summary when the list fails', async () => {
    const withoutSummary = useProductEvaluations({
      pageLoader: async () => pageOf(['1']),
      summaryLoader: async () => { throw new Error('summary down') }
    })
    await withoutSummary.load('113')
    expect(withoutSummary.summary.value).toBeNull()
    expect(withoutSummary.items.value).toHaveLength(1)
    expect(withoutSummary.loaded.value).toBe(true)

    const withoutList = useProductEvaluations({
      pageLoader: async () => { throw new Error('list down') },
      summaryLoader: async () => SUMMARY
    })
    await withoutList.load('113')
    expect(withoutList.summary.value).toEqual(SUMMARY)
    // 失败提供重试，不能冒充“还没有评价”。
    expect(withoutList.loaded.value).toBe(false)
    expect(withoutList.failed.value).toBe(true)
    expect(withoutList.loading.value).toBe(false)
  })

  it('keeps the loaded items and the button when a further page fails', async () => {
    const pageLoader = vi.fn(async (_id: string, _filter: EvaluationFilter, page: number) => {
      if (page === 2) throw new Error('page 2 down')
      return pageOf(['1', '2'], 2)
    })
    const evaluations = useProductEvaluations({ pageSize: 2, pageLoader, summaryLoader: async () => SUMMARY })
    await evaluations.load('113')

    await evaluations.loadMore()

    expect(evaluations.items.value.map((item) => item.id)).toEqual(['1', '2'])
    expect(evaluations.hasMore.value).toBe(true)
    expect(evaluations.loadingMore.value).toBe(false)
  })

  it('does not refetch when the buyer taps the filter that is already selected', async () => {
    const pageLoader = vi.fn(async () => pageOf(['1']))
    const evaluations = useProductEvaluations({ pageLoader, summaryLoader: async () => SUMMARY })
    await evaluations.load('113')

    await evaluations.switchFilter('all')

    expect(pageLoader).toHaveBeenCalledTimes(1)
  })

  it('does not mix a previous product summary or list into the current product', async () => {
    const oldSummary = deferred<EvaluationSummary>()
    const oldPage = deferred<EvaluationPage<PublicEvaluation>>()
    const scope = effectScope()
    const state = scope.run(() => useProductEvaluations({
      pageLoader: async id => id === 'old' ? oldPage.promise : pageOf(['new']),
      summaryLoader: async id => id === 'old' ? oldSummary.promise : { ...SUMMARY, total: 1 }
    }))!
    const old = state.load('old')
    await state.load('new')
    oldSummary.resolve(SUMMARY)
    oldPage.resolve(pageOf(['old']))
    await old
    expect(state.summary.value?.total).toBe(1)
    expect(state.items.value.map(item => item.id)).toEqual(['new'])
    scope.stop()
  })

  it('discards pending results on disposal and retries a failed first page', async () => {
    const slow = deferred<EvaluationPage<PublicEvaluation>>()
    const pageLoader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(pageOf(['retry']))
      .mockReturnValueOnce(slow.promise)
    const scope = effectScope()
    const state = scope.run(() => useProductEvaluations({ pageLoader, summaryLoader: async () => SUMMARY }))!
    await state.load('113')
    expect(state.failed.value).toBe(true)
    await state.reload()
    expect(state.failed.value).toBe(false)
    const pending = state.reload()
    scope.stop()
    slow.resolve(pageOf(['disposed']))
    await pending
    expect(state.items.value.map(item => item.id)).toEqual(['retry'])
  })
})
