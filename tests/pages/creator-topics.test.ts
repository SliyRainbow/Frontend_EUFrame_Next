import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import CreatorTopics from '../../app/pages/creator/topics.vue'
import type { ForumTopicPage, ForumTopicSummary } from '../../app/features/forum/api/forum'

const api = vi.hoisted(() => ({ fetchMyForumTopics: vi.fn(), publishForumTopic: vi.fn(), deleteForumTopic: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn() }))
vi.mock('../../app/features/forum/api/forum', () => api)
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
const session = { sessionKey: ref('A'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function topic(id: string): ForumTopicSummary {
  return { id, title: id, status: 'DRAFT', boardSlug: 'general', boardName: 'General', type: 'DISCUSSION',
    solved: false, excerpt: '', coverImage: '', author: { id: '1', displayName: 'Author', avatarUrl: '' },
    labels: [], pinnedScope: 'NONE', featured: false, locked: false, viewCount: 0, replyCount: 0,
    favoriteCount: 0, scoreTotal: 0, lastReplyAt: '', createdAt: '2026-11-06T00:00:00Z' }
}

function page(...ids: string[]): ForumTopicPage {
  return { items: ids.map(topic), pinned: [], nextCursor: null, hasMore: false }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

let wrapper: VueWrapper
function setup() {
  wrapper = mount(CreatorTopics, { global: { stubs: {
    UIcon: true,
    CreatorMobileTabs: true,
    ForumConfirmDialog: { props: ['open', 'submitting'], emits: ['confirm', 'close'],
      template: '<button v-if="open" data-testid="confirm-delete" :disabled="submitting" @click="$emit(\'confirm\')">Delete</button>' }
  } } })
  return wrapper
}

describe('creator topic request ownership', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.sessionKey.value = 'A'
    session.isAuthenticated.value = true
    Object.values(api).forEach(mock => mock.mockReset())
    feedback.success.mockReset()
  })
  afterEach(() => wrapper?.unmount())

  it('keeps the newest filter when an older request completes last', async () => {
    const older = deferred<ForumTopicPage>()
    api.fetchMyForumTopics.mockReturnValueOnce(older.promise).mockResolvedValueOnce(page('published-result'))
    setup()
    await wrapper.get('[data-testid="creator-topics-tab-PUBLISHED"]').trigger('click')
    await flushPromises()
    older.resolve(page('old-draft'))
    await flushPromises()
    expect(wrapper.get('[data-testid="creator-topic-row"]').text()).toContain('published-result')
    expect(wrapper.text()).not.toContain('old-draft')
    expect(api.fetchMyForumTopics.mock.calls[0]![1].signal.aborted).toBe(true)
  })

  it('discards old pagination when switching status and does not copy its cursor', async () => {
    const older = deferred<ForumTopicPage>()
    api.fetchMyForumTopics.mockResolvedValueOnce({ ...page('first'), hasMore: true, nextCursor: 'A-next' })
      .mockReturnValueOnce(older.promise).mockResolvedValueOnce(page('new-filter'))
    setup()
    await flushPromises()
    await wrapper.get('[data-testid="creator-topics-load-more"]').trigger('click')
    await wrapper.get('[data-testid="creator-topics-tab-DRAFT"]').trigger('click')
    await flushPromises()
    older.resolve({ ...page('old-next-page'), hasMore: true, nextCursor: 'A-last' })
    await flushPromises()
    expect(wrapper.findAll('[data-testid="creator-topic-row"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('new-filter')
    expect(wrapper.find('[data-testid="creator-topics-load-more"]').exists()).toBe(false)
  })

  it('clears private drafts on account change and ignores the old account publish result', async () => {
    const publishing = deferred<{ status: string }>()
    const replacement = deferred<ForumTopicPage>()
    api.fetchMyForumTopics.mockResolvedValueOnce(page('private-A')).mockReturnValueOnce(replacement.promise)
    api.publishForumTopic.mockReturnValueOnce(publishing.promise)
    setup()
    await flushPromises()
    await wrapper.get('[data-testid="creator-topic-publish"]').trigger('click')
    session.sessionKey.value = 'B'
    await nextTick()
    expect(wrapper.text()).not.toContain('private-A')
    replacement.resolve(page('private-B'))
    await flushPromises()
    publishing.resolve({ status: 'PUBLISHED' })
    await flushPromises()
    expect(wrapper.text()).toContain('private-B')
    expect(feedback.success).not.toHaveBeenCalled()
    expect(api.fetchMyForumTopics).toHaveBeenCalledTimes(2)
    expect(api.publishForumTopic.mock.calls[0]![1].signal.aborted).toBe(true)
  })

  it('closes an old account delete prompt and never reloads private data after logout', async () => {
    api.fetchMyForumTopics.mockResolvedValueOnce(page('private-A'))
    setup()
    await flushPromises()
    await wrapper.get('[data-testid="creator-topic-delete"]').trigger('click')
    expect(wrapper.find('[data-testid="confirm-delete"]').exists()).toBe(true)
    session.isAuthenticated.value = false
    session.sessionKey.value = 'guest'
    await flushPromises()
    expect(wrapper.find('[data-testid="confirm-delete"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('private-A')
    expect(api.fetchMyForumTopics).toHaveBeenCalledTimes(1)
  })

  it('handles a pagination failure while retaining loaded rows and allowing retry', async () => {
    api.fetchMyForumTopics.mockResolvedValueOnce({ ...page('first'), hasMore: true, nextCursor: 'next' })
      .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page('second'))
    setup()
    await flushPromises()
    await wrapper.get('[data-testid="creator-topics-load-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="creator-topic-row"]').text()).toContain('first')
    expect(wrapper.find('[data-testid="creator-topics-more-error"]').exists()).toBe(true)
    await wrapper.get('[data-testid="creator-topics-load-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="creator-topic-row"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="creator-topics-more-error"]').exists()).toBe(false)
  })

  it('aborts a pending request when the page is unmounted', async () => {
    const pending = deferred<ForumTopicPage>()
    api.fetchMyForumTopics.mockReturnValueOnce(pending.promise)
    setup()
    wrapper.unmount()
    expect(api.fetchMyForumTopics.mock.calls[0]![1].signal.aborted).toBe(true)
    pending.resolve(page('late'))
    await flushPromises()
  })
})
