import { computed, nextTick, ref } from 'vue'
import { useArticleComments } from '../../app/composables/content/useArticleComments'
import type { ArticleCommentView } from '../../app/features/content/api/article-detail'

function comment(id: string, overrides: Partial<ArticleCommentView> = {}): ArticleCommentView {
  return {
    id,
    userId: `user-${id}`,
    author: `Author ${id}`,
    avatarUrl: '',
    content: `Comment ${id}`,
    postedAt: 'now',
    likes: 0,
    isLiked: false,
    children: [],
    ...overrides
  }
}

describe('useArticleComments', () => {
  it('shares root/reply insertion and comment count behavior across detail pages', async () => {
    const values = ref<ArticleCommentView[]>([comment('root')])
    const comments = computed({ get: () => values.value, set: value => { values.value = value } })
    const onCountChange = vi.fn()
    const onSubmitSuccess = vi.fn()
    const post = vi.fn()
      .mockResolvedValueOnce(comment('new-root'))
      .mockResolvedValueOnce(comment('reply'))
    const state = useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(true),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      onCountChange,
      onSubmitSuccess,
      services: { post }
    })

    await state.submit({ content: 'new root' })
    await state.submit({ content: 'reply', parentId: 'root' })

    expect(values.value.map(item => item.id)).toEqual(['new-root', 'root'])
    expect(values.value[1]?.children?.map(item => item.id)).toEqual(['reply'])
    expect(onCountChange).toHaveBeenCalledTimes(2)
    expect(onSubmitSuccess).toHaveBeenCalledTimes(2)
  })

  it('optimistically likes nested comments, rolls back failures, and preserves unrelated roots', async () => {
    let rejectLike!: (error: Error) => void
    const untouched = comment('untouched')
    const values = ref<ArticleCommentView[]>([
      comment('root', { children: [comment('child', { likes: 2 })] }),
      untouched
    ])
    const untouchedReference = values.value[1]
    const comments = computed({ get: () => values.value, set: value => { values.value = value } })
    const error = new Error('like failed')
    const onError = vi.fn()
    const setLike = vi.fn(() => new Promise<boolean>((_resolve, reject) => { rejectLike = reject }))
    const state = useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(true),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      onError,
      services: { setLike }
    })

    const pending = state.toggleLike({ commentId: 'child' })
    expect(values.value[0]?.children?.[0]).toMatchObject({ isLiked: true, likes: 3 })
    expect(values.value[1]).toBe(untouchedReference)

    rejectLike(error)
    await pending

    expect(values.value[0]?.children?.[0]).toMatchObject({ isLiked: false, likes: 2 })
    expect(values.value[1]).toBe(untouchedReference)
    expect(onError).toHaveBeenCalledWith(error)
    expect(state.likingIds.value).toEqual([])
  })

  it('loads cursor pages and resets pagination when the article changes', async () => {
    const articleId = ref('article-1')
    const values = ref<ArticleCommentView[]>([comment('first')])
    const comments = computed({ get: () => values.value, set: value => { values.value = value } })
    const cursor = ref<string | null>('cursor-1')
    const hasMore = ref(true)
    const fetchPage = vi.fn(async () => ({
      items: [comment('second')],
      nextCursor: 'cursor-2',
      hasMore: false
    }))
    const state = useArticleComments({
      articleId,
      comments,
      cursor,
      hasMore,
      apiBase: '/api',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      services: { fetchPage }
    })

    await state.loadMore()
    expect(fetchPage).toHaveBeenCalledWith('article-1', expect.objectContaining({
      cursor: 'cursor-1',
      size: 20,
      apiBase: '/api'
    }))
    expect(values.value.map(item => item.id)).toEqual(['first', 'second'])
    expect(cursor.value).toBe('cursor-2')
    expect(hasMore.value).toBe(false)

    articleId.value = 'article-2'
    await nextTick()
    expect(cursor.value).toBeNull()
    expect(hasMore.value).toBe(true)
  })
})
