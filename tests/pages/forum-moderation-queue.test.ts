import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import Page from '../../app/pages/community/moderation.vue'
import type { ForumTopicPage } from '../../app/features/forum/api/forum'

const api = vi.hoisted(() => ({ fetchModerationQueue: vi.fn() }))
vi.mock('../../app/features/forum/api/moderation', () => api)
const session = { sessionKey: ref('A') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const moderation = { hasAnyAuthority: ref(true), load: vi.fn() }
vi.mock('../../app/composables/forum/useForumModeration', () => ({ useForumModeration: () => moderation }))
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
const result = (title: string, hasMore = false) => ({ items: [{ id: title, title }], hasMore, nextCursor: hasMore ? 'next' : null } as ForumTopicPage)
function mountPage() {
  return mount(Page, { global: { stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    PageHeader: true, EmptyState: { props: ['message'], template: '<div>{{ message }}</div>' },
    ForumTopicItem: { props: ['topic'], template: '<p>{{ topic.title }}</p>' }, ForumTopicItemSkeleton: true
  } } })
}
beforeEach(() => {
  resetNuxtImportMocks()
  session.sessionKey.value = 'A'
  moderation.hasAnyAuthority.value = true
  moderation.load.mockReset().mockResolvedValue(undefined)
  api.fetchModerationQueue.mockReset().mockResolvedValue(result('current'))
})

it('discards an old queue after changing accounts and keeps the new account page', async () => {
  const old = deferred<ForumTopicPage>()
  api.fetchModerationQueue.mockReturnValueOnce(old.promise).mockResolvedValueOnce(result('new account'))
  const wrapper = mountPage()
  await flushPromises()
  session.sessionKey.value = 'B'
  await flushPromises()
  old.resolve(result('private old account'))
  await flushPromises()
  expect(wrapper.text()).toContain('new account')
  expect(wrapper.text()).not.toContain('private old account')
  expect(api.fetchModerationQueue.mock.calls[0]![1].signal.aborted).toBe(true)
  wrapper.unmount()
})

it('does not start a queue request if unmounted while checking authority', async () => {
  const old = deferred<void>()
  moderation.load.mockReturnValueOnce(old.promise)
  const wrapper = mountPage()
  wrapper.unmount()
  old.resolve()
  await flushPromises()
  expect(api.fetchModerationQueue).not.toHaveBeenCalled()
})

it('clears already loaded private topics on logout and does not append an old next page', async () => {
  const old = deferred<ForumTopicPage>()
  api.fetchModerationQueue.mockResolvedValueOnce(result('private first', true)).mockReturnValueOnce(old.promise)
  const wrapper = mountPage()
  await flushPromises()
  await wrapper.get('[data-testid="forum-queue-load-more"]').trigger('click')
  moderation.hasAnyAuthority.value = false
  session.sessionKey.value = 'guest'
  old.resolve(result('private second'))
  await flushPromises()
  expect(wrapper.text()).not.toContain('private')
  expect(api.fetchModerationQueue).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})
