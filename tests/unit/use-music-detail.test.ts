import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useMusicDetail } from '../../app/composables/content/useMusicDetail'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../app/features/content/model/music-detail'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function detail(id: string, title: string): MusicDetailDTO {
  return { ...createEmptyMusicDetail(id), title }
}

describe('useMusicDetail', () => {
  it('marks an injected SSR base detail as loaded without fetching it again', async () => {
    const initial = detail('1', 'SSR detail')
    const baseFetcher = vi.fn(async () => initial)
    const commentsFetcher = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false }))
    const recommendationsFetcher = vi.fn(async () => [])
    const state = useMusicDetail(ref('1'), { initialDetail: initial, fetcher: baseFetcher, commentsFetcher, recommendationsFetcher })

    expect(state.loaded.value).toBe(true)
    expect(state.detail.value.title).toBe('SSR detail')
    expect(baseFetcher).not.toHaveBeenCalled()

    await state.loadDeferred()
    expect(baseFetcher).not.toHaveBeenCalled()
    expect(commentsFetcher).toHaveBeenCalled()
    expect(recommendationsFetcher).toHaveBeenCalled()
  })

  it('publishes base detail before comments and recommendations settle', async () => {
    const comments = deferred<MusicDetailDTO['comments']>()
    const recommendations = deferred<MusicDetailDTO['recommendations']>()
    const state = useMusicDetail(ref('1'), {
      fetcher: vi.fn(async () => detail('1', 'Base detail')),
      commentsFetcher: vi.fn(async () => ({ items: await comments.promise, nextCursor: null, hasMore: false })),
      recommendationsFetcher: vi.fn(() => recommendations.promise)
    })

    await state.load()
    void state.loadDeferred()
    await flushPromises()

    expect(state.loaded.value).toBe(true)
    expect(state.pending.value).toBe(false)
    expect(state.detail.value.title).toBe('Base detail')
    expect(state.commentsPending.value).toBe(true)
    expect(state.recommendationsPending.value).toBe(true)

    comments.resolve([{ id: 'c1', userId: 'u1', author: 'User', avatarUrl: '', content: 'Hi', postedAt: '', likes: 0, isLiked: false }])
    await flushPromises()
    expect(state.detail.value.comments).toHaveLength(1)
    expect(state.commentsPending.value).toBe(false)
    expect(state.recommendationsPending.value).toBe(true)

    recommendations.resolve([{ id: '2', type: 'MUSIC', title: 'Next', coverUrl: '', author: '', duration: '', views: '' }])
    await flushPromises()
    expect(state.detail.value.recommendations).toHaveLength(1)
    expect(state.recommendationsPending.value).toBe(false)
  })

  it('ignores late results from the previous content id', async () => {
    const id = ref('old')
    const oldBase = deferred<MusicDetailDTO>()
    const newBase = deferred<MusicDetailDTO>()
    const fetcher = vi.fn((requestedId: string) => requestedId === 'old' ? oldBase.promise : newBase.promise)
    const state = useMusicDetail(id, {
      fetcher,
      commentsFetcher: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
      recommendationsFetcher: vi.fn(async () => [])
    })

    void state.load()
    id.value = 'new'
    await flushPromises()
    newBase.resolve(detail('new', 'New detail'))
    await flushPromises()
    void state.loadDeferred()
    oldBase.resolve(detail('old', 'Stale detail'))
    await flushPromises()

    expect(fetcher).toHaveBeenCalledWith('old', expect.any(Object))
    expect(fetcher).toHaveBeenCalledWith('new', expect.any(Object))
    expect(state.detail.value.id).toBe('new')
    expect(state.detail.value.title).toBe('New detail')
    expect(state.loaded.value).toBe(true)
  })
})
