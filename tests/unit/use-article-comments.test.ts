import { computed, effectScope, nextTick, ref } from 'vue'
import { useArticleComments } from '../../app/composables/content/useArticleComments'
import type { ArticleCommentView } from '../../app/features/content/api/articleDetail'
import { ApiError } from '../../app/services/http'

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
  it('keeps the server reply cursor when a new reply is appended locally', async () => {
    const values = ref([comment('1', { children: [comment('2'), comment('3'), comment('4')], childCount: 8, childCursor: '4' })])
    const fetchReplies = vi.fn(async () => ({ items: [comment('5'), comment('6'), comment('7'), comment('8'), comment('9')],
      nextCursor: null, hasMore: false }))
    const scope = effectScope()
    const state = scope.run(() => useArticleComments({
      articleId: '1', comments: computed({ get: () => values.value, set: (value) => { values.value = value } }),
      cursor: ref(null), hasMore: ref(false), apiBase: '', isAuthenticated: true, allowCreation: true,
      onLoginRequired: vi.fn(), services: { post: async () => comment('9'), fetchReplies }
    }))!
    await state.submit({ content: 'Reply', parentId: '1' })
    await state.expandChildren({ commentId: '1' })
    expect(fetchReplies).toHaveBeenCalledWith('1', '1', expect.objectContaining({ cursor: '4' }))
    expect(values.value[0]!.children!.map(value => value.id)).toEqual(['2', '3', '4', '5', '6', '7', '8', '9'])
    expect(values.value[0]!.childCount).toBe(8)
    scope.stop()
  })
  it('discards a previous article submission and pagination without resetting a new in-flight submit', async () => {
    const articleId = ref('first')
    const values = ref<ArticleCommentView[]>([])
    const cursor = ref<string | null>(null)
    const hasMore = ref(true)
    const success = vi.fn()
    const completed: Array<(value: ArticleCommentView) => void> = []
    let finishPage!: (page: { items: ArticleCommentView[], nextCursor: string | null, hasMore: boolean }) => void
    const scope = effectScope()
    const state = scope.run(() => useArticleComments({ articleId,
      comments: computed({ get: () => values.value, set: (value) => { values.value = value } }),
      cursor, hasMore, apiBase: '', isAuthenticated: true, allowCreation: true, onLoginRequired: vi.fn(), onSubmitSuccess: success,
      services: { post: () => new Promise((resolve) => { completed.push(resolve) }),
        fetchPage: () => new Promise((resolve) => { finishPage = resolve }) }
    }))!
    const old = state.submit({ content: 'old' })
    const oldPage = state.loadMore()
    articleId.value = 'second'
    values.value = [comment('current')]
    await nextTick()
    const current = state.submit({ content: 'new' })
    completed[0]!(comment('obsolete'))
    finishPage({ items: [comment('old-page')], nextCursor: 'stale', hasMore: false })
    await Promise.all([old, oldPage])
    expect(values.value.map(value => value.id)).toEqual(['current'])
    expect(state.submitting.value).toBe(true)
    expect(cursor.value).toBeNull()
    expect(success).not.toHaveBeenCalled()
    completed[1]!(comment('new'))
    await current
    expect(values.value.map(value => value.id)).toEqual(['new', 'current'])
    expect(success).toHaveBeenCalledTimes(1)
    scope.stop()
  })

  it('shares root/reply insertion and comment count behavior across detail pages', async () => {
    const values = ref<ArticleCommentView[]>([comment('root')])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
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

  it('keeps comments list and public count unchanged when comment enters pending review', async () => {
    const values = ref<ArticleCommentView[]>([comment('root')])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
    const onCountChange = vi.fn()
    const onSubmitSuccess = vi.fn()
    const post = vi.fn().mockResolvedValue(comment('pending-1', { pending: true }))
    const state = useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(false),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      onCountChange,
      onSubmitSuccess,
      services: { post }
    })

    await state.submit({ content: '等待审核的评论' })

    expect(values.value.map(item => item.id)).toEqual(['root'])
    expect(onCountChange).not.toHaveBeenCalled()
    expect(onSubmitSuccess).toHaveBeenCalledWith({ pending: true })
  })

  it('forwards picked @ mentions as ids so the backend can notify them', async () => {
    const values = ref<ArticleCommentView[]>([])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
    const post = vi.fn().mockResolvedValue(comment('posted'))
    const state = useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(false),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      services: { post }
    })

    await state.submit({ content: '@圣刃 在吗', mentions: [{ id: '42', label: '圣刃' }] })
    // 正文里的 @ 还原成 span[data-mention]，ids 另外单独带一份给通知用
    expect(post).toHaveBeenCalledWith('article-1', expect.objectContaining({
      content: '<p><span data-mention="42">@圣刃</span> 在吗</p>',
      mentionUserIds: ['42']
    }), expect.anything())

    // 没 @ 人时也要给出空数组，避免后端把 undefined 当成"沿用上一次"
    await state.submit({ content: '普通评论' })
    expect(post).toHaveBeenLastCalledWith('article-1', expect.objectContaining({
      mentionUserIds: []
    }), expect.anything())
  })

  it('submits code fences and attached images as rich content, matching the forum reply area', async () => {
    const values = ref<ArticleCommentView[]>([])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
    const post = vi.fn().mockResolvedValue(comment('posted'))
    const state = useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(false),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      services: { post }
    })

    await state.submit({ content: '看这段\n```js\nconst a = 1 < 2\n```', images: ['/api/uploads/a.png'] })
    expect(post).toHaveBeenCalledWith('article-1', expect.objectContaining({
      content: '<p>看这段</p><pre><code>const a = 1 &lt; 2</code></pre><p><img src="/api/uploads/a.png" alt="" loading="lazy" decoding="async"></p>'
    }), expect.anything())

    // 只贴图不写字也要能发出去
    await state.submit({ content: '  ', images: ['/api/uploads/b.png'] })
    expect(post).toHaveBeenLastCalledWith('article-1', expect.objectContaining({
      content: '<p><img src="/api/uploads/b.png" alt="" loading="lazy" decoding="async"></p>'
    }), expect.anything())

    // 既没正文也没贴图时不发请求
    await state.submit({ content: '   ' })
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('optimistically likes nested comments, rolls back failures, and preserves unrelated roots', async () => {
    let rejectLike!: (error: Error) => void
    const untouched = comment('untouched')
    const values = ref<ArticleCommentView[]>([
      comment('root', { children: [comment('child', { likes: 2 })] }),
      untouched
    ])
    const untouchedReference = values.value[1]
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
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

  it('keeps the previous sort and cursor on failure and accepts a retry of the same sort', async () => {
    const values = ref([comment('latest')])
    const cursor = ref<string | null>('latest-cursor')
    const hasMore = ref(true)
    const fetchPage = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
      items: [comment('popular')], nextCursor: null, hasMore: false
    })
    const scope = effectScope()
    const state = scope.run(() => useArticleComments({
      articleId: 'one', comments: computed({ get: () => values.value, set: (next) => { values.value = next } }),
      cursor, hasMore, apiBase: '', isAuthenticated: false, allowCreation: false,
      onLoginRequired: vi.fn(), services: { fetchPage }
    }))!
    await state.changeSort('hot')
    expect([state.sort.value, values.value[0]?.id, cursor.value]).toEqual(['latest', 'latest', 'latest-cursor'])
    await state.changeSort('hot')
    expect([state.sort.value, values.value[0]?.id, cursor.value, hasMore.value]).toEqual(['hot', 'popular', null, false])
    scope.stop()
  })

  it('loads cursor pages and resets pagination when the article changes', async () => {
    const articleId = ref('article-1')
    const values = ref<ArticleCommentView[]>([comment('first')])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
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

  it('returns explicit submission outcome on success and failure without firing duplicate error toasts', async () => {
    const values = ref<ArticleCommentView[]>([])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
    const onError = vi.fn()
    const failure = new ApiError(400, '评论包含违规内容')
    const post = vi.fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(comment('retry-ok'))
    const scope = effectScope()
    const state = scope.run(() => useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(false),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      onError,
      services: { post }
    }))!

    const failed = await state.submit({ content: '测试评论' })
    expect(failed).toEqual({ ok: false, error: '评论包含违规内容' })
    expect(failure.silent).toBe(true)
    expect(onError).not.toHaveBeenCalled()
    expect(state.submitting.value).toBe(false)

    const succeeded = await state.submit({ content: '重试评论' })
    expect(succeeded).toEqual({ ok: true })
    expect(values.value.map(item => item.id)).toEqual(['retry-ok'])
    scope.stop()
  })

  it('edits an existing comment in place while preserving its children', async () => {
    const child = comment('c1-1')
    const values = ref<ArticleCommentView[]>([comment('c1', { children: [child], childCount: 1, childCursor: 'c1-1' })])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
    const edit = vi.fn(async () => comment('c1', {
      content: 'Edited text',
      contentHtml: '<p>Edited text</p>',
      editedAt: '2026-07-19T04:00:00Z',
      children: []
    }))
    const scope = effectScope()
    const state = scope.run(() => useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(false),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      services: { edit }
    }))!

    await state.editComment({ commentId: 'c1', content: 'Edited text' })

    expect(edit).toHaveBeenCalledWith('article-1', 'c1', '<p>Edited text</p>', expect.any(Object))
    expect(values.value[0]?.content).toBe('Edited text')
    expect(values.value[0]?.editedAt).toBe('2026-07-19T04:00:00Z')
    expect(values.value[0]?.children?.map(item => item.id)).toEqual(['c1-1'])
    expect(values.value[0]?.childCount).toBe(1)
    expect(state.editingIds.value).toEqual([])
    scope.stop()
  })

  it('replaces any previously pinned root comment and supports unpinning', async () => {
    const values = ref<ArticleCommentView[]>([
      comment('c1', { pinned: true }),
      comment('c2', { pinned: false, children: [comment('c2-1')], childCount: 1 })
    ])
    const comments = computed({ get: () => values.value, set: (value) => { values.value = value } })
    const pin = vi.fn(async () => comment('c2', { pinned: true }))
    const unpin = vi.fn(async () => comment('c2', { pinned: false }))
    const scope = effectScope()
    const state = scope.run(() => useArticleComments({
      articleId: 'article-1',
      comments,
      cursor: ref(null),
      hasMore: ref(false),
      apiBase: '',
      isAuthenticated: true,
      allowCreation: true,
      onLoginRequired: vi.fn(),
      services: { pin, unpin }
    }))!

    await state.togglePin({ commentId: 'c2', pinned: true })

    expect(pin).toHaveBeenCalledWith('article-1', 'c2', expect.any(Object))
    expect(values.value.map(item => item.id)).toEqual(['c2', 'c1'])
    expect(values.value[0]?.pinned).toBe(true)
    expect(values.value[0]?.children?.map(item => item.id)).toEqual(['c2-1'])
    expect(values.value[1]?.pinned).toBe(false)

    await state.togglePin({ commentId: 'c2', pinned: false })

    expect(unpin).toHaveBeenCalledWith('article-1', 'c2', expect.any(Object))
    expect(values.value[0]?.pinned).toBe(false)
    expect(state.pinningIds.value).toEqual([])
    scope.stop()
  })
})
