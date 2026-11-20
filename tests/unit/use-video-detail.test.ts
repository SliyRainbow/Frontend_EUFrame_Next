import { nextTick, ref } from 'vue'
import { useVideoDetail } from '../../app/composables/content/useVideoDetail'
import { createEmptyVideoDetail, type VideoDetailDTO } from '../../app/features/content/model/video-detail'
import { createVideoDetailFixture } from '../fixtures/video-detail'

describe('useVideoDetail', () => {
  it('initialises with an empty detail (no prototype leakage) so loading state has no fake content', () => {
    const fetcher = vi.fn()
    const composable = useVideoDetail('42', { fetcher })

    expect(composable.detail.value.title).toBe('')
    expect(composable.detail.value.episodes).toEqual([])
    expect(composable.detail.value.recommendations).toEqual([])
    expect(composable.detail.value.comments).toEqual([])
    expect(composable.detail.value.danmaku).toEqual([])
    expect(composable.detail.value.promotionImageUrl).toBe('')
    expect(composable.detail.value.player.sourceUrl).toBe('')
    expect(composable.pending.value).toBe(false)
    expect(composable.loaded.value).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('still allows opting in to a custom initialDetail when callers want a non-empty fallback', () => {
    const initial = createVideoDetailFixture('demo')
    const composable = useVideoDetail('demo', { fetcher: vi.fn(), initialDetail: initial })

    expect(composable.detail.value.title).toContain('入门级教学')
    expect(composable.detail.value.episodes.length).toBeGreaterThan(0)
    expect(composable.loaded.value).toBe(true)
  })

  it('replaces the empty fallback with the fetched detail on load()', async () => {
    const fetched = createVideoDetailFixture('42')
    fetched.title = '后端视频详情'
    const fetcher = vi.fn(async () => fetched)

    const composable = useVideoDetail('42', { fetcher, apiBase: 'http://localhost:8080' })

    expect(composable.detail.value.title).toBe('')
    await composable.load()

    expect(fetcher).toHaveBeenCalledWith('42', {
      apiBase: 'http://localhost:8080',
      authToken: undefined
    })
    expect(composable.detail.value.title).toBe('后端视频详情')
    expect(composable.loaded.value).toBe(true)
    expect(composable.pending.value).toBe(false)
  })

  it('keeps the empty fallback and stores the error when the backend rejects', async () => {
    const fetcher = vi.fn(async () => {
      throw new Error('网络异常')
    })

    const composable = useVideoDetail('42', { fetcher })
    await composable.load()

    expect(composable.error.value).toBeInstanceOf(Error)
    expect((composable.error.value as Error).message).toBe('网络异常')
    expect(composable.detail.value).toEqual(createEmptyVideoDetail('42'))
    expect(composable.loaded.value).toBe(false)
  })

  it('reloads the detail when the reactive id changes', async () => {
    const id = ref('42')
    const fetched42 = createVideoDetailFixture('42')
    fetched42.title = '资源 42'
    const fetched43 = createVideoDetailFixture('43')
    fetched43.title = '另一个后端视频'
    const fetcher = vi.fn(async (articleId: string) => {
      if (articleId === '43') return fetched43
      return fetched42
    })

    const composable = useVideoDetail(id, { fetcher })
    await composable.load()
    expect(composable.detail.value.title).toBe('资源 42')
    expect(fetcher).toHaveBeenCalledTimes(1)

    id.value = '43'
    await nextTick()
    // watch fires `load()` automatically when id changes
    await Promise.resolve()
    await Promise.resolve()

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher).toHaveBeenLastCalledWith('43', expect.objectContaining({ apiBase: undefined }))
    expect(composable.detail.value.title).toBe('另一个后端视频')
  })

  it('forwards the auth token to the underlying fetcher', async () => {
    const fetcher = vi.fn(async () => createVideoDetailFixture('99'))

    const composable = useVideoDetail('99', { fetcher, authToken: 'token-1' })
    await composable.load()

    expect(fetcher).toHaveBeenCalledWith('99', {
      apiBase: undefined,
      authToken: 'token-1'
    })
  })

  it('keeps base and deferred requests separate for an injected SSR detail', async () => {
    const initial = createVideoDetailFixture('42')
    initial.comments = []
    initial.danmaku = []
    initial.recommendations = []
    const baseFetcher = vi.fn(async () => initial)
    const danmakuFetcher = vi.fn(async () => [{ text: 'hi', time: 1, color: '#fff', mode: 0 as const }])
    const commentsFetcher = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false }))
    const recommendationsFetcher = vi.fn(async () => [] as VideoDetailDTO['recommendations'])
    const composable = useVideoDetail('42', {
      initialDetail: initial,
      fetcher: baseFetcher,
      danmakuFetcher,
      commentsFetcher,
      recommendationsFetcher
    })

    await composable.loadDeferred()

    expect(baseFetcher).not.toHaveBeenCalled()
    expect(danmakuFetcher).toHaveBeenCalledWith('42', expect.any(Object))
    expect(commentsFetcher).toHaveBeenCalledWith('42', expect.any(Object))
    expect(recommendationsFetcher).toHaveBeenCalledWith('42', expect.any(Object))
    expect(composable.detail.value.danmaku).toHaveLength(1)
  })

  it('does not allow concurrent loads to stack on each other', async () => {
    let resolveFirst: (value: unknown) => void = () => {}
    const fetcher = vi.fn(() => new Promise((resolve) => {
      resolveFirst = resolve
    })) as unknown as (id: string) => Promise<ReturnType<typeof createVideoDetailFixture>>

    const composable = useVideoDetail('42', { fetcher })
    const first = composable.load()
    const second = composable.load()
    expect(fetcher).toHaveBeenCalledTimes(1)

    resolveFirst(createVideoDetailFixture('42'))
    await Promise.all([first, second])
  })
})
