import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useLiteratureDetail } from '../../app/composables/content/useLiteratureDetail'
import { createEmptyLiteratureDetail, type LiteratureDetailDTO } from '../../app/features/content/model/literature-detail'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function detail(id: string, title: string): LiteratureDetailDTO {
  return { ...createEmptyLiteratureDetail(id), title }
}

describe('useLiteratureDetail', () => {
  it('loads recommendations as a deferred section alongside comments', async () => {
    const initial = detail('1', 'SSR detail')
    const baseFetcher = vi.fn(async () => initial)
    const commentsFetcher = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false }))
    const recommendationsFetcher = vi.fn(async () => [])
    const state = useLiteratureDetail(ref('1'), { initialDetail: initial, fetcher: baseFetcher, commentsFetcher, recommendationsFetcher })

    expect(state.loaded.value).toBe(true)
    expect(baseFetcher).not.toHaveBeenCalled()

    await state.loadDeferred()
    expect(commentsFetcher).toHaveBeenCalled()
    expect(recommendationsFetcher).toHaveBeenCalled()
  })

  it('publishes base detail before recommendations settle, then fills the sidebar block', async () => {
    const recommendations = deferred<LiteratureDetailDTO['recommendations']>()
    const state = useLiteratureDetail(ref('1'), {
      fetcher: vi.fn(async () => detail('1', 'Base detail')),
      commentsFetcher: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
      recommendationsFetcher: vi.fn(() => recommendations.promise)
    })

    await state.load()
    const deferredLoad = state.loadDeferred()

    expect(state.detail.value.title).toBe('Base detail')
    expect(state.detail.value.recommendations).toHaveLength(0)
    expect(state.recommendationsPending.value).toBe(true)

    recommendations.resolve([{ id: '2', type: 'LITERATURE', title: 'Next book', coverUrl: '', author: '', duration: '', views: '' }])
    await deferredLoad

    expect(state.detail.value.recommendations).toHaveLength(1)
    expect(state.recommendationsPending.value).toBe(false)
  })
})
