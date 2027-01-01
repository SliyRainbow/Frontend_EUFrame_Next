import { computed, defineComponent, ref, toValue, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useForumTopic } from '../../app/composables/forum/useForumTopic'
import type { ForumReply, ForumReplyPage, ForumTopicDetail, ForumTopicSummary } from '../../app/features/forum/api/forum'
import { ApiError } from '../../app/services/http'

const hydratedState = vi.hoisted(() => ({ data: undefined as unknown }))

vi.mock('#imports', async (original) => {
  const imports = await original<typeof import('#imports')>()
  return { ...imports, useAsyncData: (...args: Parameters<typeof imports.useAsyncData>) => {
    if (hydratedState.data !== undefined) {
      const initial = hydratedState.data
      hydratedState.data = undefined
      return {
        data: ref(initial),
        pending: ref(false),
        error: ref<unknown>(undefined),
        refresh: vi.fn(async () => undefined),
        execute: vi.fn(async () => undefined),
        clear: vi.fn()
      }
    }
    const result = imports.useAsyncData(...args)
    const key = args[0]
    watch(() => typeof key === 'function' ? key() : typeof key === 'string' ? key : key.value, () => { void result.refresh() })
    return result
  } }
})
const api = vi.hoisted(() => ({
  fetchForumTopic: vi.fn(), fetchForumReplies: vi.fn(), fetchRelatedForumTopics: vi.fn(),
  setForumTopicFavorite: vi.fn(), rateForumTopic: vi.fn(), createForumReply: vi.fn(),
  voteForumPoll: vi.fn(), fetchForumReplyChildren: vi.fn(), setForumReplyReaction: vi.fn(),
  acceptForumReply: vi.fn(), deleteForumReply: vi.fn(), editForumReply: vi.fn(), deleteForumTopic: vi.fn()
}))
vi.mock('../../app/features/forum/api/forum', () => api)
const session = { sessionKey: ref('A:1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}
function detail(id: string): ForumTopicDetail {
  return { id, title: id, author: { id: '7', displayName: 'author', avatarUrl: '' }, favoriteCount: 3,
    replyCount: 1, scoreTotal: 0, myScore: 0, favorited: false, poll: { id: 'poll' } } as ForumTopicDetail
}
function reply(id: string): ForumReply {
  return { id, author: { id: '7', displayName: 'author', avatarUrl: '' }, children: [], childCount: 2, likeCount: 0 } as unknown as ForumReply
}
function page(id: string, hasMore = false): ForumReplyPage {
  return { items: [reply(id)], highlighted: [], hasMore, nextCursor: hasMore ? 'next' : null }
}
function setup() {
  const id = ref('1')
  let topic!: ReturnType<typeof useForumTopic>
  const wrapper = mount(defineComponent({ setup() { topic = useForumTopic(computed(() => toValue(id))); return () => null } }))
  return { id, topic, wrapper }
}

describe('forum topic response ownership', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    hydratedState.data = undefined
    session.sessionKey.value = 'A:1'
    Object.values(api).forEach(fn => fn.mockReset())
    api.fetchForumTopic.mockImplementation(async (id: string) => detail(id))
    api.fetchForumReplies.mockResolvedValue(page('initial', true))
    api.fetchRelatedForumTopics.mockResolvedValue([])
  })

  it('keeps a new topic and its busy state when the old favorite finishes', async () => {
    const { id, topic } = setup()
    await flushPromises()
    const old = deferred<{ active: boolean, count: number }>()
    const current = deferred<{ active: boolean, count: number }>()
    api.setForumTopicFavorite.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const first = topic.toggleFavorite()
    const signal = api.setForumTopicFavorite.mock.lastCall![2].signal as AbortSignal
    id.value = '2'
    expect(topic.topic.value).toBeNull()
    expect(signal.aborted).toBe(true)
    await flushPromises()
    const second = topic.toggleFavorite()
    old.resolve({ active: true, count: 99 })
    await first
    expect(topic.topic.value?.id).toBe('2')
    expect(topic.topic.value?.favoriteCount).toBe(3)
    expect(topic.togglingAction.value).toBe('favorite')
    current.resolve({ active: true, count: 4 })
    await second
    expect(topic.topic.value?.favoriteCount).toBe(4)
    expect(topic.togglingAction.value).toBeNull()
  })

  it('keeps auxiliary related-topic failures silent while retaining the topic and replies', async () => {
    const failure = new ApiError(0, 'Request aborted')
    api.fetchRelatedForumTopics.mockRejectedValue(failure)
    const { topic } = setup()
    await flushPromises()
    expect(failure.silent).toBe(true)
    expect(topic.topic.value?.id).toBe('1')
    expect(topic.replies.value.map(reply => reply.id)).toEqual(['initial'])
    expect(topic.related.value).toEqual([])
  })

  it('orders competing sort/filter requests and ignores an obsolete finally', async () => {
    const { topic } = setup()
    await flushPromises()
    const old = deferred<ForumReplyPage>()
    const current = deferred<ForumReplyPage>()
    api.fetchForumReplies.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const first = topic.reloadReplies({ sort: 'desc' })
    const second = topic.reloadReplies({ sort: 'asc', authorOnly: true })
    old.resolve(page('obsolete-desc'))
    await first
    expect(topic.repliesPending.value).toBe(true)
    expect(topic.replies.value.map(row => row.id)).toEqual(['initial'])
    current.resolve(page('current-asc'))
    await second
    expect(topic.replySort.value).toBe('asc')
    expect(topic.authorOnly.value).toBe(true)
    expect(topic.replies.value.map(row => row.id)).toEqual(['current-asc'])
  })

  it('cancels pagination and child expansion when the reply query changes', async () => {
    const { topic } = setup()
    await flushPromises()
    const more = deferred<ForumReplyPage>()
    const children = deferred<{ items: ForumReply[] }>()
    api.fetchForumReplies.mockReturnValueOnce(more.promise).mockResolvedValueOnce(page('filtered'))
    api.fetchForumReplyChildren.mockReturnValueOnce(children.promise)
    const expanding = topic.expandChildren('initial')
    const loading = topic.loadMoreReplies()
    await topic.loadMoreReplies()
    await topic.reloadReplies({ authorOnly: true })
    more.resolve(page('old-next'))
    children.resolve({ items: [reply('old-child')] })
    await Promise.all([expanding, loading])
    expect(topic.replies.value.map(row => row.id)).toEqual(['filtered'])
    expect(topic.expandingReplyIds.value).toEqual([])
  })

  it('isolates detail refresh and submitted replies across same-account re-login', async () => {
    const { topic } = setup()
    await flushPromises()
    const oldDetail = deferred<ForumTopicDetail>()
    const oldReply = deferred<ForumReply>()
    api.fetchForumTopic.mockReturnValueOnce(oldDetail.promise)
    api.createForumReply.mockReturnValueOnce(oldReply.promise)
    const refreshing = topic.refreshDetail()
    const submitting = topic.submitReply('old account content')
    session.sessionKey.value = 'A:2'
    expect(topic.topic.value).toBeNull()
    await flushPromises()
    oldDetail.resolve({ ...detail('1'), favoriteCount: 99 })
    oldReply.resolve(reply('old-created'))
    await refreshing
    expect(await submitting).toEqual({ ok: false, aborted: true })
    expect(topic.topic.value?.favoriteCount).toBe(3)
    expect(topic.replies.value.some(row => row.id === 'old-created')).toBe(false)
  })

  it('discards late votes and related results after unmount', async () => {
    const { topic, wrapper } = setup()
    await flushPromises()
    const poll = deferred<unknown>()
    api.voteForumPoll.mockReturnValueOnce(poll.promise)
    const voting = topic.votePoll(['1'])
    const signal = api.voteForumPoll.mock.lastCall![2].signal as AbortSignal
    wrapper.unmount()
    expect(signal.aborted).toBe(true)
    poll.resolve({ id: 'obsolete-poll' })
    expect(await voting).toBeNull()
    expect(topic.topic.value?.poll?.id).toBe('poll')
  })

  it('preserves loaded replies, highlighted replies, sort, and child expansions on reload failure and retries failed options', async () => {
    const initialPage: ForumReplyPage = {
      items: [reply('initial')],
      highlighted: [reply('featured-1')],
      hasMore: true,
      nextCursor: 'cursor-1'
    }
    api.fetchForumReplies.mockResolvedValueOnce(initialPage)
    const { topic } = setup()
    await flushPromises()

    const childReq = deferred<{ items: ForumReply[] }>()
    api.fetchForumReplyChildren.mockReturnValueOnce(childReq.promise)
    const expanding = topic.expandChildren('initial')

    const failure = new ApiError(500, '服务端繁忙')
    api.fetchForumReplies.mockRejectedValueOnce(failure)
    await topic.reloadReplies({ sort: 'hot', authorOnly: true })

    expect(failure.silent).toBe(true)
    expect(topic.repliesError.value).toBe('服务端繁忙')
    expect(topic.replySort.value).toBe('asc')
    expect(topic.authorOnly.value).toBe(false)
    expect(topic.replies.value.map(row => row.id)).toEqual(['initial'])
    expect(topic.highlightedReplies.value.map(row => row.id)).toEqual(['featured-1'])
    expect(topic.expandingReplyIds.value).toEqual(['initial'])

    // 失败的重载不会中断已在进行中的楼中楼展开
    childReq.resolve({ items: [reply('child-1')] })
    await expanding
    expect(topic.replies.value[0]?.children.map(child => child.id)).toEqual(['child-1'])

    // 点击重试会重复上次失败的 sort / authorOnly 参数并替换列表
    api.fetchForumReplies.mockResolvedValueOnce(page('hot-author'))
    await topic.retryReloadReplies()
    expect(api.fetchForumReplies).toHaveBeenLastCalledWith(
      '1',
      { sort: 'hot', authorOnly: true },
      expect.anything()
    )
    expect(topic.repliesError.value).toBeNull()
    expect(topic.replySort.value).toBe('hot')
    expect(topic.authorOnly.value).toBe(true)
    expect(topic.replies.value.map(row => row.id)).toEqual(['hot-author'])
  })

  it('preserves loaded replies and cursor on loadMoreReplies failure and retries the same cursor', async () => {
    const { topic } = setup()
    await flushPromises()

    const failure = new ApiError(503, '翻页超时')
    api.fetchForumReplies.mockRejectedValueOnce(failure)
    await topic.loadMoreReplies()

    expect(failure.silent).toBe(true)
    expect(topic.loadMoreError.value).toBe('翻页超时')
    expect(topic.replies.value.map(row => row.id)).toEqual(['initial'])
    expect(topic.hasMore.value).toBe(true)

    api.fetchForumReplies.mockResolvedValueOnce(page('second-page', false))
    await topic.loadMoreReplies()

    expect(api.fetchForumReplies).toHaveBeenLastCalledWith(
      '1',
      { cursor: 'next', sort: 'asc', authorOnly: false },
      expect.anything()
    )
    expect(topic.loadMoreError.value).toBeNull()
    expect(topic.replies.value.map(row => row.id)).toEqual(['initial', 'second-page'])
    expect(topic.hasMore.value).toBe(false)
  })

  it('suppresses errors from superseded reload requests and clears errors on topic switch', async () => {
    const { id, topic } = setup()
    await flushPromises()

    const abortedReload = deferred<ForumReplyPage>()
    const activeReload = deferred<ForumReplyPage>()
    api.fetchForumReplies
      .mockReturnValueOnce(abortedReload.promise)
      .mockReturnValueOnce(activeReload.promise)

    const first = topic.reloadReplies({ sort: 'desc' })
    const second = topic.reloadReplies({ sort: 'hot' })

    const abortError = new ApiError(0, 'Request aborted')
    abortedReload.reject(abortError)
    await first

    expect(abortError.silent).toBe(true)
    expect(topic.repliesError.value).toBeNull()

    const activeError = new ApiError(500, '热点排序失败')
    activeReload.reject(activeError)
    await second
    expect(topic.repliesError.value).toBe('热点排序失败')

    // 切换帖子时立即清空错误态
    api.fetchForumReplies.mockResolvedValueOnce(page('topic-2-initial'))
    id.value = '2'
    expect(topic.repliesError.value).toBeNull()
    expect(topic.loadMoreError.value).toBeNull()
    await flushPromises()
  })

  it('returns explicit submission outcome and silences ApiError when submitReply fails', async () => {
    const { topic } = setup()
    await flushPromises()

    const failure = new ApiError(400, '内容不能为空')
    api.createForumReply.mockRejectedValueOnce(failure)
    const failed = await topic.submitReply('<p>test</p>')
    expect(failed).toEqual({ ok: false, error: '内容不能为空' })
    expect(failure.silent).toBe(true)
    expect(topic.submitting.value).toBe(false)

    const created = reply('created-1')
    api.createForumReply.mockResolvedValueOnce(created)
    const succeeded = await topic.submitReply('<p>retry</p>')
    expect(succeeded).toEqual({ ok: true, reply: created })
  })

  it('edits a reply in both main and highlighted lists while tracking editingReplyIds', async () => {
    const target = reply('r-edit')
    api.fetchForumReplies.mockResolvedValueOnce({
      items: [target],
      highlighted: [target],
      hasMore: false,
      nextCursor: null
    })
    const { topic } = setup()
    await flushPromises()

    const pendingEdit = deferred<ForumReply>()
    api.editForumReply.mockReturnValueOnce(pendingEdit.promise)
    const editPromise = topic.editReply('r-edit', '<p>Revised</p>')
    expect(topic.editingReplyIds.value).toEqual(['r-edit'])

    pendingEdit.resolve({
      ...target,
      contentHtml: '<p>Revised</p>',
      editedAt: '2026-07-19T03:00:00Z'
    })
    await editPromise

    expect(topic.editingReplyIds.value).toEqual([])
    expect(topic.replies.value[0]?.contentHtml).toBe('<p>Revised</p>')
    expect(topic.replies.value[0]?.editedAt).toBe('2026-07-19T03:00:00Z')
    expect(topic.highlightedReplies.value[0]?.contentHtml).toBe('<p>Revised</p>')
    expect(topic.highlightedReplies.value[0]?.editedAt).toBe('2026-07-19T03:00:00Z')
  })

  it('fetches related topics once on client-side navigation after the snapshot resolves', async () => {
    const pendingDetail = deferred<ForumTopicDetail>()
    const relatedTopics = [{ id: '2', title: 'Related Topic' }] as ForumTopicSummary[]
    api.fetchForumTopic.mockReturnValueOnce(pendingDetail.promise)
    api.fetchRelatedForumTopics.mockResolvedValueOnce(relatedTopics)

    const { topic, wrapper } = setup()
    expect(api.fetchRelatedForumTopics).not.toHaveBeenCalled()

    pendingDetail.resolve(detail('1'))
    await flushPromises()

    expect(api.fetchRelatedForumTopics).toHaveBeenCalledTimes(1)
    expect(api.fetchRelatedForumTopics).toHaveBeenCalledWith('1', 5, expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(topic.related.value).toEqual(relatedTopics)
    wrapper.unmount()
  })

  it('fetches related topics once on SSR hydration when the snapshot is already populated at mount', async () => {
    const relatedTopics = [{ id: '3', title: 'Hydrated Related Topic' }] as ForumTopicSummary[]
    api.fetchRelatedForumTopics.mockResolvedValueOnce(relatedTopics)
    hydratedState.data = {
      owner: JSON.stringify(['1', 'A:1']),
      detail: detail('1'),
      replyPage: page('initial')
    }

    const { topic, wrapper } = setup()
    await flushPromises()

    expect(api.fetchForumTopic).not.toHaveBeenCalled()
    expect(api.fetchRelatedForumTopics).toHaveBeenCalledTimes(1)
    expect(api.fetchRelatedForumTopics).toHaveBeenCalledWith('1', 5, expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(topic.related.value).toEqual(relatedTopics)
    wrapper.unmount()
  })
})
