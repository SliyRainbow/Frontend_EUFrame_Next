import { defineComponent, ref, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useForumTopics } from '../../app/composables/forum/useForumTopics'
import { ApiError } from '../../app/services/http'
import type { ForumTopicFilter, ForumTopicPage, ForumTopicSort, ForumTopicSummary } from '../../app/features/forum/api/forum'

vi.mock('#imports', async (original) => {
  const imports = await original<typeof import('#imports')>()
  return { ...imports, useAsyncData: (...args: Parameters<typeof imports.useAsyncData>) => {
    const result = imports.useAsyncData(...args)
    const refresh = result.refresh
    result.refresh = async (...options: Parameters<typeof refresh>) => {
      await refresh(...options)
      // Nuxt 在刷新失败时恢复默认值；保留已读内容必须由组合函数自行负责。
      if (result.error.value) result.data.value = null
    }
    const key = args[0]
    watch(() => typeof key === 'function' ? key() : typeof key === 'string' ? key : key.value, () => { void result.refresh() })
    return result
  } }
})
const api = vi.hoisted(() => ({ fetchForumTopics: vi.fn() }))
vi.mock('../../app/features/forum/api/forum', () => api)
const session = { sessionKey: ref('A:1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function page(ids: string[], hasMore = false): ForumTopicPage {
  return { pinned: [], items: ids.map(id => ({ id }) as ForumTopicSummary), nextCursor: hasMore ? 'next' : null, hasMore }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}
function setup() {
  const board = ref<string | null>(null)
  const sort = ref<ForumTopicSort>('latest-reply')
  const filter = ref<ForumTopicFilter>('all')
  const subject = ref<string | null>(null)
  let feed!: ReturnType<typeof useForumTopics>
  const wrapper = mount(defineComponent({ setup() { feed = useForumTopics(board, sort, filter, subject); return () => null } }))
  return { feed, board, sort, filter, subject, wrapper }
}

describe('forum topic feed request ownership', () => {
  it('cancels the previous subject page and preserves subject filtering when paginating', async () => {
    const { feed, subject, wrapper } = setup()
    await flushPromises()
    const late = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(late.promise)
    const pending = feed.loadMore()
    const signal = api.fetchForumTopics.mock.lastCall![1].signal as AbortSignal
    subject.value = '9007199254740993'
    expect(signal.aborted).toBe(true)
    expect(feed.items.value).toEqual([])
    await flushPromises()
    late.resolve(page(['wrong-subject']))
    await pending
    await feed.loadMore()
    expect(api.fetchForumTopics.mock.lastCall![0]).toMatchObject({ subject: '9007199254740993', cursor: 'next' })
    expect(feed.items.value.map(item => item.id)).not.toContain('wrong-subject')
    wrapper.unmount()
  })
  beforeEach(() => {
    resetNuxtImportMocks()
    session.sessionKey.value = 'A:1'
    api.fetchForumTopics.mockReset().mockResolvedValue(page(['initial'], true))
  })

  it('cancels old pagination and keeps the new board busy until its own page arrives', async () => {
    const { feed, board, wrapper } = setup()
    await flushPromises()
    const old = deferred<ForumTopicPage>()
    const next = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise)
    const loading = feed.loadMore()
    const signal = api.fetchForumTopics.mock.lastCall![1].signal as AbortSignal
    board.value = 'water'
    expect(signal.aborted).toBe(true)
    expect(feed.items.value).toEqual([])
    await flushPromises()
    old.resolve(page(['wrong-board']))
    await loading
    expect(feed.pending.value).toBe(true)
    expect(feed.items.value).toEqual([])
    next.resolve(page(['water-topic']))
    await flushPromises()
    expect(feed.items.value.map(topic => topic.id)).toEqual(['water-topic'])
    wrapper.unmount()
  })

  it('clears account-specific data immediately when the same account signs in again', async () => {
    const { feed, wrapper } = setup()
    await flushPromises()
    const next = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(next.promise)
    session.sessionKey.value = 'A:2'
    expect(feed.loaded.value).toBe(false)
    expect(feed.items.value).toEqual([])
    await flushPromises()
    next.resolve(page(['new-session']))
    await flushPromises()
    expect(feed.items.value.map(topic => topic.id)).toEqual(['new-session'])
    wrapper.unmount()
  })

  it('ignores a late failed page after switching filters without ending current pagination', async () => {
    const { feed, filter, wrapper } = setup()
    await flushPromises()
    const old = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(old.promise)
    const first = feed.loadMore()
    filter.value = 'question'
    await flushPromises()
    const next = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(next.promise)
    const current = feed.loadMore()
    old.reject(new ApiError(503, 'offline'))
    await first
    expect(feed.loadingMore.value).toBe(true)
    expect(feed.loadMoreError.value).toBeNull()
    next.resolve(page(['question-next']))
    await current
    expect(feed.items.value.map(topic => topic.id)).toEqual(['initial', 'question-next'])
    wrapper.unmount()
  })

  it('preserves all loaded pages after a failed refresh and makes failures silent for page handling', async () => {
    const { feed, wrapper } = setup()
    await flushPromises()
    api.fetchForumTopics.mockResolvedValueOnce(page(['second']))
    await feed.loadMore()
    const failure = new ApiError(503, 'offline')
    api.fetchForumTopics.mockRejectedValueOnce(failure)
    await feed.refresh()
    expect(failure.silent).toBe(true)
    expect(feed.error.value).toBe(failure)
    expect(feed.items.value.map(topic => topic.id)).toEqual(['initial', 'second'])
    expect(feed.loaded.value).toBe(true)
    wrapper.unmount()
  })

  it('deduplicates repeated pages and ignores extra load-more clicks while loading', async () => {
    const { feed, wrapper } = setup()
    await flushPromises()
    const next = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(next.promise)
    const loading = feed.loadMore()
    await feed.loadMore()
    expect(api.fetchForumTopics).toHaveBeenCalledTimes(2)
    next.resolve(page(['initial', 'second', 'second']))
    await loading
    expect(feed.items.value.map(topic => topic.id)).toEqual(['initial', 'second'])
    expect(feed.hasMore.value).toBe(false)
    wrapper.unmount()
  })

  it('aborts pagination on unmount and discards its result', async () => {
    const { feed, wrapper } = setup()
    await flushPromises()
    const next = deferred<ForumTopicPage>()
    api.fetchForumTopics.mockReturnValueOnce(next.promise)
    const loading = feed.loadMore()
    const signal = api.fetchForumTopics.mock.lastCall![1].signal as AbortSignal
    wrapper.unmount()
    expect(signal.aborted).toBe(true)
    next.resolve(page(['after-unmount']))
    await loading
    expect(feed.items.value.map(topic => topic.id)).toEqual(['initial'])
  })
})
