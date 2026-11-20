import { computed, defineComponent, ref, toValue, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useForumTopic } from '../../app/composables/forum/useForumTopic'
import type { ForumReply, ForumReplyPage, ForumTopicDetail } from '../../app/features/forum/api/forum'
import { ApiError } from '../../app/services/http'

vi.mock('#imports', async original => {
  const imports = await original<typeof import('#imports')>()
  return { ...imports, useAsyncData: (...args: Parameters<typeof imports.useAsyncData>) => {
    const result = imports.useAsyncData(...args)
    const key = args[0]
    watch(() => typeof key === 'function' ? key() : typeof key === 'string' ? key : key.value, () => { void result.refresh() })
    return result
  } }
})
const api = vi.hoisted(() => ({
  fetchForumTopic: vi.fn(), fetchForumReplies: vi.fn(), fetchRelatedForumTopics: vi.fn(),
  toggleForumTopicFavorite: vi.fn(), rateForumTopic: vi.fn(), createForumReply: vi.fn(),
  voteForumPoll: vi.fn(), fetchForumReplyChildren: vi.fn(), toggleForumReplyReaction: vi.fn(),
  acceptForumReply: vi.fn(), deleteForumReply: vi.fn(), deleteForumTopic: vi.fn()
}))
vi.mock('../../app/features/forum/api/forum', () => api)
const session = { sessionKey: ref('A:1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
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
    api.toggleForumTopicFavorite.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const first = topic.toggleFavorite()
    const signal = api.toggleForumTopicFavorite.mock.lastCall![1].signal as AbortSignal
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
    expect(topic.replies.value).toEqual([])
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
    expect(await submitting).toBeNull()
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
})
