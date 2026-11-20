import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useGameDetail } from '../../app/composables/content/useGameDetail'
import { createEmptyGameDetail, type GameDetailView } from '../../app/features/content/model/game-detail'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function detail(id: string, title: string): GameDetailView {
  return { ...createEmptyGameDetail(id), title }
}

describe('useGameDetail', () => {
  it('loads recommendations as a deferred section alongside comments', async () => {
    const initial = detail('1', 'SSR detail')
    const baseFetcher = vi.fn(async () => initial)
    const commentsFetcher = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false }))
    const recommendationsFetcher = vi.fn(async () => [])
    const state = useGameDetail(ref('1'), { initialDetail: initial, fetcher: baseFetcher, commentsFetcher, recommendationsFetcher })

    expect(state.loaded.value).toBe(true)
    expect(baseFetcher).not.toHaveBeenCalled()

    await state.loadDeferred()
    expect(commentsFetcher).toHaveBeenCalled()
    expect(recommendationsFetcher).toHaveBeenCalled()
  })

  it('publishes base detail before recommendations settle, then fills the sidebar block', async () => {
    const recommendations = deferred<GameDetailView['recommendations']>()
    const state = useGameDetail(ref('1'), {
      fetcher: vi.fn(async () => detail('1', 'Base detail')),
      commentsFetcher: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
      recommendationsFetcher: vi.fn(() => recommendations.promise)
    })

    await state.load()
    const deferredLoad = state.loadDeferred()

    // 详情先可见，推荐位仍在 pending —— 页面靠 recommendationsPending 渲染骨架。
    expect(state.detail.value.title).toBe('Base detail')
    expect(state.detail.value.recommendations).toHaveLength(0)
    expect(state.recommendationsPending.value).toBe(true)

    recommendations.resolve([{ id: '2', type: 'GAME', title: 'Next game', coverUrl: '', author: '', duration: '', views: '' }])
    await deferredLoad

    expect(state.detail.value.recommendations).toHaveLength(1)
    expect(state.recommendationsPending.value).toBe(false)
  })
})
