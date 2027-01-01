import { effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useStandardArticleDetail, type StandardArticleDetailBase } from '../../app/composables/content/useArticleDetail'
import type { ContentArticleDetail } from '../../app/features/content/model/article'
import type { ArticleCommentView } from '../../app/features/content/api/articleDetail'
import type { ContentRecommendationItem } from '../../app/types/content'

const {
  fetchContentArticleMock,
  fetchRelatedRecommendationsMock,
  fetchArticleCommentsMock
} = vi.hoisted(() => ({
  fetchContentArticleMock: vi.fn<(articleId: string, options?: { baseURL?: string, signal?: AbortSignal }) => Promise<ContentArticleDetail>>(),
  fetchRelatedRecommendationsMock: vi.fn<(articleId: string, options?: { apiBase?: string, signal?: AbortSignal }) => Promise<ContentRecommendationItem[]>>(),
  fetchArticleCommentsMock: vi.fn<(articleId: string, options?: { apiBase?: string, signal?: AbortSignal }) => Promise<{ items: ArticleCommentView[], nextCursor: string | null, hasMore: boolean }>>()
}))

vi.mock('../../app/features/content/api/article', () => ({
  fetchContentArticle: fetchContentArticleMock
}))

vi.mock('../../app/features/recommendation/api/relatedContent', () => ({
  fetchRelatedRecommendations: fetchRelatedRecommendationsMock
}))

vi.mock('../../app/features/content/api/articleActions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/features/content/api/articleActions')>()
  return {
    ...actual,
    fetchArticleComments: fetchArticleCommentsMock
  }
})

interface SampleDetail extends StandardArticleDetailBase {
  id: string
  title: string
  bodyHtml: string
}

function createEmptySample(id: string): SampleDetail {
  return { id, title: '', bodyHtml: '', comments: [], recommendations: [] }
}

function sampleComment(id: string): ArticleCommentView {
  return {
    id,
    userId: 'u1',
    author: 'Reader',
    avatarUrl: '',
    content: `Comment ${id}`,
    postedAt: '',
    likes: 0,
    isLiked: false
  }
}

function sampleRecommendation(id: string): ContentRecommendationItem {
  return {
    id,
    type: 'GALLERY',
    title: `Rec ${id}`,
    coverUrl: '',
    author: '',
    duration: '',
    views: ''
  }
}

function sampleArticle(id: string, title: string): ContentArticleDetail {
  return {
    id,
    authorId: '1',
    type: 'GALLERY',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    title,
    summary: '',
    bodyHtml: `<p>${title}</p>`,
    rating: 'GENERAL',
    publishedAt: null,
    updatedAt: '',
    version: 1,
    tags: [],
    taxonomy: [],
    cover: null,
    author: null,
    stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    content: { kind: 'GALLERY', layoutStyle: 'MASONRY', images: [] }
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useStandardArticleDetail', () => {
  beforeEach(() => {
    fetchContentArticleMock.mockReset()
    fetchRelatedRecommendationsMock.mockReset()
    fetchArticleCommentsMock.mockReset()
  })

  it('uses canonical article, comments, and recommendations fetchers and strips stale deferred lists on load', async () => {
    const article = sampleArticle('42', 'Canonical Title')
    fetchContentArticleMock.mockResolvedValue(article)
    fetchArticleCommentsMock.mockResolvedValue({
      items: [sampleComment('c1')],
      nextCursor: 'cursor-2',
      hasMore: true
    })
    fetchRelatedRecommendationsMock.mockResolvedValue([sampleRecommendation('r1')])

    const mapArticle = vi.fn((source: ContentArticleDetail): SampleDetail => ({
      id: source.id,
      title: source.title,
      bodyHtml: source.bodyHtml,
      comments: [sampleComment('stale')],
      recommendations: [sampleRecommendation('stale')]
    }))
    const cursor = ref<string | null>(null)
    const hasMore = ref(false)

    const state = useStandardArticleDetail('42', {
      createEmpty: createEmptySample,
      mapArticle
    }, {
      apiBase: 'https://api.example.test',
      commentPagination: { cursor, hasMore }
    })

    await state.load()
    expect(fetchContentArticleMock).toHaveBeenCalledWith('42', { baseURL: 'https://api.example.test', signal: undefined })
    expect(mapArticle).toHaveBeenCalledWith(article)
    expect(state.loaded.value).toBe(true)
    expect(state.detail.value.title).toBe('Canonical Title')
    expect(state.detail.value.comments).toEqual([])
    expect(state.detail.value.recommendations).toEqual([])

    await state.loadDeferred()
    expect(fetchArticleCommentsMock).toHaveBeenCalledWith('42', expect.objectContaining({ apiBase: 'https://api.example.test' }))
    expect(fetchRelatedRecommendationsMock).toHaveBeenCalledWith('42', { apiBase: 'https://api.example.test', signal: undefined })
    expect(state.detail.value.comments.map(c => c.id)).toEqual(['c1'])
    expect(state.detail.value.recommendations.map(r => r.id)).toEqual(['r1'])
    expect(cursor.value).toBe('cursor-2')
    expect(hasMore.value).toBe(true)
    expect(state.commentsPending.value).toBe(false)
    expect(state.recommendationsPending.value).toBe(false)
  })

  it('allows custom fetchers and publishes base detail before deferred sections resolve', async () => {
    const commentsDeferred = deferred<{ items: ArticleCommentView[], nextCursor: string | null, hasMore: boolean }>()
    const recsDeferred = deferred<ContentRecommendationItem[]>()

    const customFetcher = vi.fn(async (id: string): Promise<SampleDetail> => ({
      ...createEmptySample(id),
      title: 'Custom Detail'
    }))

    const state = useStandardArticleDetail(ref('9'), {
      createEmpty: createEmptySample,
      mapArticle: source => ({ ...createEmptySample(source.id), title: source.title })
    }, {
      fetcher: customFetcher,
      commentsFetcher: vi.fn(() => commentsDeferred.promise),
      recommendationsFetcher: vi.fn(() => recsDeferred.promise)
    })

    await state.load()
    expect(fetchContentArticleMock).not.toHaveBeenCalled()
    expect(state.detail.value.title).toBe('Custom Detail')

    const deferredPromise = state.loadDeferred()
    expect(state.commentsPending.value).toBe(true)
    expect(state.recommendationsPending.value).toBe(true)

    commentsDeferred.resolve({ items: [sampleComment('c9')], nextCursor: null, hasMore: false })
    recsDeferred.resolve([sampleRecommendation('r9')])
    await deferredPromise

    expect(fetchRelatedRecommendationsMock).not.toHaveBeenCalled()
    expect(state.detail.value.comments).toHaveLength(1)
    expect(state.detail.value.recommendations).toHaveLength(1)
    expect(state.commentsPending.value).toBe(false)
    expect(state.recommendationsPending.value).toBe(false)
  })

  it('preserves deferred sections on SSR base refresh and resets immediately on viewerKey change', async () => {
    const scope = effectScope()
    const viewerKey = ref('user:1')
    const initialDetail = ref<SampleDetail>({
      ...createEmptySample('10'),
      title: 'SSR Initial',
      bodyHtml: '<p>Locked</p>'
    })

    const state = scope.run(() => useStandardArticleDetail(ref('10'), {
      createEmpty: createEmptySample,
      mapArticle: source => ({ ...createEmptySample(source.id), title: source.title })
    }, {
      initialDetail,
      viewerKey,
      commentsFetcher: vi.fn(async () => ({ items: [sampleComment('c10')], nextCursor: null, hasMore: false })),
      recommendationsFetcher: vi.fn(async () => [sampleRecommendation('r10')])
    }))!

    expect(state.loaded.value).toBe(true)
    expect(fetchContentArticleMock).not.toHaveBeenCalled()

    await state.loadDeferred()
    expect(state.detail.value.comments.map(c => c.id)).toEqual(['c10'])
    expect(state.detail.value.recommendations.map(r => r.id)).toEqual(['r10'])

    initialDetail.value = { ...createEmptySample('10'), title: 'SSR Updated', bodyHtml: '<p>Unlocked</p>' }
    await nextTick()
    expect(state.detail.value.title).toBe('SSR Updated')
    expect(state.detail.value.bodyHtml).toBe('<p>Unlocked</p>')
    expect(state.detail.value.comments.map(c => c.id)).toEqual(['c10'])
    expect(state.detail.value.recommendations.map(r => r.id)).toEqual(['r10'])

    viewerKey.value = 'guest'
    expect(state.loaded.value).toBe(false)
    expect(state.detail.value.title).toBe('')
    expect(state.detail.value.comments).toEqual([])
    expect(state.detail.value.recommendations).toEqual([])
    scope.stop()
  })

  it('isolates deferred section errors and retries only the requested section', async () => {
    const commentsFailure = new Error('comments failed')
    const recsFailure = new Error('recommendations failed')
    const commentsFetcher = vi.fn<() => Promise<{ items: ArticleCommentView[], nextCursor: string | null, hasMore: boolean }>>()
      .mockRejectedValueOnce(commentsFailure)
      .mockResolvedValue({ items: [sampleComment('c1')], nextCursor: null, hasMore: false })
    const recommendationsFetcher = vi.fn<() => Promise<ContentRecommendationItem[]>>()
      .mockRejectedValueOnce(recsFailure)
      .mockResolvedValue([sampleRecommendation('r1')])

    const state = useStandardArticleDetail('12', {
      createEmpty: createEmptySample,
      mapArticle: source => ({ ...createEmptySample(source.id), title: source.title })
    }, {
      initialDetail: { ...createEmptySample('12'), title: 'Ready' },
      commentsFetcher,
      recommendationsFetcher
    })

    await state.loadDeferred()
    expect(state.error.value).toBeNull()
    expect(state.commentsError.value).toBe(commentsFailure)
    expect(state.recommendationsError.value).toBe(recsFailure)

    await state.retrySection('comments')
    expect(commentsFetcher).toHaveBeenCalledTimes(2)
    expect(recommendationsFetcher).toHaveBeenCalledTimes(1)
    expect(state.commentsError.value).toBeNull()
    expect(state.detail.value.comments.map(c => c.id)).toEqual(['c1'])
    expect(state.recommendationsError.value).toBe(recsFailure)

    await state.retrySection('recommendations')
    expect(recommendationsFetcher).toHaveBeenCalledTimes(2)
    expect(state.recommendationsError.value).toBeNull()
    expect(state.detail.value.recommendations.map(r => r.id)).toEqual(['r1'])
  })
})
