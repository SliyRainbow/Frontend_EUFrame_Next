import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { ContentDetailTimeoutError, useContentDetail } from '../../app/composables/content/useContentDetail'
import { useGalleryDetail } from '../../app/composables/content/useGalleryDetail'
import { useGameDetail } from '../../app/composables/content/useGameDetail'
import { createEmptyGalleryDetail, type GalleryDetailDTO } from '../../app/features/content/model/gallery-detail'
import { createEmptyGameDetail, type GameDetailView } from '../../app/features/content/model/game-detail'
import type { ArticleCommentView } from '../../app/features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../app/types/content'

interface TestDetail {
  id: string
  title: string
  comments: string[]
}

function createEmpty(id: string): TestDetail {
  return { id, title: '', comments: [] }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useContentDetail 共享骨架', () => {
  it('discards unlocked content immediately when the viewer changes and ignores their pending request', async () => {
    const viewerKey = ref('member')
    const request = deferred<TestDetail>()
    const state = useContentDetail<TestDetail>('7', {
      viewerKey, createEmpty, fetcher: () => request.promise,
      initialDetail: { id: '7', title: 'unlocked secret', comments: [] }
    })
    const loading = state.load()
    viewerKey.value = 'guest'
    expect(state.detail.value.title).toBe('')
    expect(state.loaded.value).toBe(false)
    request.resolve({ id: '7', title: 'late secret', comments: [] })
    await loading
    expect(state.detail.value.title).toBe('')
    expect(state.loaded.value).toBe(false)
  })

  it('加载详情并经 mapLoadedDetail 落地，同 id 并发请求去重', async () => {
    const first = deferred<TestDetail>()
    const fetcher = vi.fn(() => first.promise)
    const { detail, pending, loaded, load } = useContentDetail<TestDetail>('7', {
      fetcher,
      createEmpty,
      mapLoadedDetail: result => ({ ...result, comments: [] })
    })

    const a = load()
    const b = load()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(a).toBe(b)
    expect(pending.value).toBe(true)

    first.resolve({ id: '7', title: '正文', comments: ['旧'] })
    await a
    expect(detail.value.title).toBe('正文')
    expect(detail.value.comments).toEqual([])
    expect(loaded.value).toBe(true)
    expect(pending.value).toBe(false)
  })

  it('请求迟迟不返回时超时置 error，让页面从骨架屏切到错误态', async () => {
    vi.useFakeTimers()
    try {
      // 永不 settle 的请求：没有超时的话页面会一直停在骨架屏。
      const fetcher = vi.fn(() => new Promise<TestDetail>(() => {}))
      const { error, loaded, pending, load } = useContentDetail<TestDetail>('7', {
        fetcher,
        createEmpty,
        timeoutMs: 1000
      })

      const request = load()
      await vi.advanceTimersByTimeAsync(999)
      expect(error.value).toBeNull()

      await vi.advanceTimersByTimeAsync(1)
      await request

      expect(error.value).toBeInstanceOf(ContentDetailTimeoutError)
      // 带 messageKey 才能被 resolveErrorMessage 翻成用户文案，而不是把英文技术描述弹进 toast。
      expect((error.value as ContentDetailTimeoutError).messageKey).toBe('detailError.timeout')
      expect(loaded.value).toBe(false)
      expect(pending.value).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('timeoutMs 为 0 表示不限时，请求仍能正常落地', async () => {
    vi.useFakeTimers()
    try {
      const slow = deferred<TestDetail>()
      const { detail, error, load } = useContentDetail<TestDetail>('7', {
        fetcher: () => slow.promise,
        createEmpty,
        timeoutMs: 0
      })

      const request = load()
      await vi.advanceTimersByTimeAsync(600_000)
      expect(error.value).toBeNull()

      slow.resolve({ id: '7', title: '很慢但成功了', comments: [] })
      await request
      expect(detail.value.title).toBe('很慢但成功了')
      expect(error.value).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('超时后原请求再失败不会变成 unhandled rejection', async () => {
    vi.useFakeTimers()
    try {
      const late = deferred<TestDetail>()
      const { error, load } = useContentDetail<TestDetail>('7', {
        fetcher: () => late.promise,
        createEmpty,
        timeoutMs: 500
      })

      const request = load()
      await vi.advanceTimersByTimeAsync(500)
      await request
      expect(error.value).toBeInstanceOf(ContentDetailTimeoutError)

      // 超时判定之后原请求才失败：withTimeout 已替它挂了吞掉的 handler。
      late.reject(new Error('后端最终也失败了'))
      await vi.advanceTimersByTimeAsync(0)
      expect(error.value).toBeInstanceOf(ContentDetailTimeoutError)
    } finally {
      vi.useRealTimers()
    }
  })

  it('旧 id 的迟到响应不会回填新详情', async () => {
    const id = ref('7')
    const slow = deferred<TestDetail>()
    const fast = deferred<TestDetail>()
    const fetcher = vi.fn((requested: string) => requested === '7' ? slow.promise : fast.promise)
    const { detail, load } = useContentDetail<TestDetail>(id, { fetcher, createEmpty })

    void load()
    id.value = '8'
    await nextTick()
    fast.resolve({ id: '8', title: '新', comments: [] })
    await vi.waitFor(() => expect(detail.value.title).toBe('新'))

    slow.resolve({ id: '7', title: '旧', comments: [] })
    await nextTick()
    expect(detail.value.title).toBe('新')
  })

  it('loadDeferred 并行拉取分区、各自置 pending，且每个代次只跑一次', async () => {
    const base = deferred<TestDetail>()
    const comments = deferred<string[]>()
    const { detail, load, loadDeferred, deferredPending } = useContentDetail<TestDetail>('7', {
      fetcher: () => base.promise,
      createEmpty,
      deferredSections: {
        comments: {
          fetcher: () => comments.promise,
          apply(detail, value: string[]) {
            return { ...detail, comments: value }
          }
        }
      }
    })

    // 未加载完成时 loadDeferred 不取数
    await loadDeferred()
    expect(deferredPending.comments!.value).toBe(false)

    base.resolve({ id: '7', title: '正文', comments: [] })
    await load()

    const firstRun = loadDeferred()
    const secondRun = loadDeferred()
    expect(deferredPending.comments!.value).toBe(true)
    comments.resolve(['好看'])
    await Promise.all([firstRun, secondRun])
    expect(detail.value.comments).toEqual(['好看'])
    expect(deferredPending.comments!.value).toBe(false)
  })

  it('分区失败只告警不置 error，其他分区照常落地', async () => {
    const base = deferred<TestDetail>()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { detail, error, load, loadDeferred } = useContentDetail<TestDetail>('7', {
      fetcher: () => base.promise,
      createEmpty,
      deferredSections: {
        comments: {
          fetcher: () => Promise.reject(new Error('boom')),
          apply(detail, value: string[]) {
            return { ...detail, comments: value }
          },
          warnLabel: '评论'
        },
        extra: {
          fetcher: () => Promise.resolve(['x'] as unknown as string[]),
          apply(detail, value: string[]) {
            return { ...detail, comments: value }
          }
        }
      }
    })

    base.resolve({ id: '7', title: '正文', comments: [] })
    await load()
    await loadDeferred()

    expect(error.value).toBeNull()
    expect(detail.value.comments).toEqual(['x'])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('id 变化后重置详情与延迟分区，可对新 id 重新 loadDeferred', async () => {
    const id = ref('7')
    const fetcher = vi.fn((requested: string) =>
      Promise.resolve({ id: requested, title: `正文${requested}`, comments: [] }))
    const sectionFetch = vi.fn(() => Promise.resolve(['评论']))
    const { detail, load, loadDeferred, deferredPending } = useContentDetail<TestDetail>(id, {
      fetcher,
      createEmpty,
      deferredSections: {
        comments: {
          fetcher: sectionFetch,
          apply(detail, value: string[]) {
            return { ...detail, comments: value }
          }
        }
      }
    })

    await load()
    await loadDeferred()
    expect(sectionFetch).toHaveBeenCalledTimes(1)

    id.value = '8'
    await nextTick()
    await vi.waitFor(() => expect(detail.value.title).toBe('正文8'))
    expect(detail.value.comments).toEqual([])

    await loadDeferred()
    expect(sectionFetch).toHaveBeenCalledTimes(2)
    expect(detail.value.comments).toEqual(['评论'])
    expect(deferredPending.comments!.value).toBe(false)
  })

  it('SSR 注入的详情直接视为已加载，id 不匹配的注入被忽略', () => {
    const injected = ref<TestDetail | null>({ id: '7', title: 'SSR', comments: ['c'] })
    const { detail, loaded } = useContentDetail<TestDetail>('7', {
      fetcher: () => Promise.reject(new Error('不应取数')),
      createEmpty,
      initialDetail: injected,
      autoLoadOnIdChange: false
    })

    expect(loaded.value).toBe(true)
    expect(detail.value.title).toBe('SSR')
  })
})

describe('useGalleryDetail / useGameDetail 迁移后的包装层', () => {
  const galleryDetail: GalleryDetailDTO = {
    ...createEmptyGalleryDetail('9'),
    title: '图集',
    comments: [{ id: 1 } as unknown as ArticleCommentView],
    recommendations: [{ id: 2 } as unknown as ContentRecommendationItem]
  }

  it('gallery：重新加载清空旧分区，延迟分区写回详情', async () => {
    const { detail, commentsPending, recommendationsPending, load, loadDeferred } = useGalleryDetail('9', {
      fetcher: () => Promise.resolve(galleryDetail),
      commentsFetcher: () => Promise.resolve({ items: [{ id: 3 } as unknown as ArticleCommentView], nextCursor: null, hasMore: false }),
      recommendationsFetcher: () => Promise.resolve([{ id: 4 } as unknown as ContentRecommendationItem])
    })

    await load()
    expect(detail.value.title).toBe('图集')
    expect(detail.value.comments).toEqual([])
    expect(detail.value.recommendations).toEqual([])

    await loadDeferred()
    expect(commentsPending.value).toBe(false)
    expect(recommendationsPending.value).toBe(false)
    expect(detail.value.comments).toHaveLength(1)
    expect(detail.value.recommendations).toHaveLength(1)
  })

  it('game：只注册评论分区，行为与原实现一致', async () => {
    const gameDetail: GameDetailView = { ...createEmptyGameDetail('5'), title: '游戏' }
    const { detail, commentsPending, load, loadDeferred } = useGameDetail('5', {
      fetcher: () => Promise.resolve(gameDetail),
      commentsFetcher: () => Promise.resolve({ items: [{ id: 1 } as unknown as ArticleCommentView], nextCursor: null, hasMore: false })
    })

    await load()
    expect(detail.value.title).toBe('游戏')
    expect(detail.value.comments).toEqual([])

    await loadDeferred()
    expect(commentsPending.value).toBe(false)
    expect(detail.value.comments).toHaveLength(1)
  })
})
