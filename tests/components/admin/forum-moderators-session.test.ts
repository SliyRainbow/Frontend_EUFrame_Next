import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import Dialog from '../../../app/components/admin/forum/AdminForumModeratorsDialog.vue'
import type { AdminForumBoard, AdminForumModerator } from '../../../app/features/forum/api/admin'
import type { SearchUser } from '../../../app/features/discovery/api/search'

const api = vi.hoisted(() => ({ fetchAdminForumModerators: vi.fn(), grantAdminForumModerator: vi.fn(), revokeAdminForumModerator: vi.fn() }))
const searchApi = vi.hoisted(() => ({ fetchSearchResult: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../../app/features/forum/api/admin', () => api)
vi.mock('../../../app/features/discovery/api/search', () => searchApi)
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
const session = { sessionKey: ref('A'), isAuthenticated: ref(true) }
vi.mock('../../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const board = (id: string) => ({ id, name: id } as AdminForumBoard)
const person = (name: string): AdminForumModerator => ({ userId: '7', displayName: name, avatarUrl: '', grantedAt: '' })
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
function mountDialog() {
  return mount(Dialog, { props: { board: board('1') }, global: { stubs: {
    ModalDialog: { props: ['open'], template: '<section v-if="open"><slot /><slot name="actions" /></section>' }, UIcon: true
  } } })
}
async function search(wrapper: ReturnType<typeof mountDialog>, text: string) {
  const field = wrapper.get('[data-testid="admin-forum-moderator-search"]')
  ;(field.element as HTMLElement & { value: string }).value = text
  await field.trigger('input')
  await vi.advanceTimersByTimeAsync(250)
}
beforeEach(() => {
  resetNuxtImportMocks()
  vi.useFakeTimers()
  session.sessionKey.value = 'A'
  session.isAuthenticated.value = true
  Object.values(api).forEach(mock => mock.mockReset())
  searchApi.fetchSearchResult.mockReset()
  Object.values(feedback).forEach(mock => mock.mockReset())
  api.fetchAdminForumModerators.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

it('keeps the current board list when the old board request finishes later', async () => {
  const old = deferred<AdminForumModerator[]>()
  api.fetchAdminForumModerators.mockReturnValueOnce(old.promise).mockResolvedValueOnce([person('new board')])
  const wrapper = mountDialog()
  await wrapper.setProps({ board: board('2') })
  await flushPromises()
  old.resolve([person('old board')])
  await flushPromises()
  expect(wrapper.text()).toContain('new board')
  expect(wrapper.text()).not.toContain('old board')
  expect(api.fetchAdminForumModerators.mock.calls[0]![1].signal.aborted).toBe(true)
  wrapper.unmount()
})

it('does not restore candidates after the search field is cleared', async () => {
  const old = deferred<{ content: SearchUser[] }>()
  searchApi.fetchSearchResult.mockReturnValueOnce(old.promise)
  const wrapper = mountDialog()
  await search(wrapper, 'Alice')
  await search(wrapper, '')
  old.resolve({ content: [{ id: '7', nickname: 'Alice', username: 'alice' } as SearchUser] })
  await flushPromises()
  expect(wrapper.find('[data-testid="admin-forum-moderator-candidates"]').exists()).toBe(false)
  expect(searchApi.fetchSearchResult.mock.calls[0]![1].signal.aborted).toBe(true)
  wrapper.unmount()
})

it('requires confirmation before revoking a moderator and resets on board or session change', async () => {
  api.fetchAdminForumModerators.mockResolvedValue([person('Alice')])
  api.revokeAdminForumModerator.mockResolvedValue('removed')
  const wrapper = mountDialog()
  await flushPromises()

  await wrapper.get('[data-testid="admin-forum-moderator-list"] button').trigger('click')
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(true)
  expect(wrapper.get('[data-testid="admin-forum-moderator-revoke-dialog"]').text()).toContain('Alice')
  expect(api.revokeAdminForumModerator).not.toHaveBeenCalled()

  await wrapper.get('[data-testid="admin-forum-moderator-revoke-dialog"] md-text-button').trigger('click')
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(false)
  expect(api.revokeAdminForumModerator).not.toHaveBeenCalled()

  await wrapper.get('[data-testid="admin-forum-moderator-list"] button').trigger('click')
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(true)
  await wrapper.setProps({ board: board('2') })
  await flushPromises()
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(false)
  expect(api.revokeAdminForumModerator).not.toHaveBeenCalled()

  await wrapper.get('[data-testid="admin-forum-moderator-list"] button').trigger('click')
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(true)
  session.isAuthenticated.value = false
  session.sessionKey.value = 'guest'
  await flushPromises()
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(false)
  expect(api.revokeAdminForumModerator).not.toHaveBeenCalled()

  session.isAuthenticated.value = true
  session.sessionKey.value = 'B'
  await flushPromises()
  await wrapper.get('[data-testid="admin-forum-moderator-list"] button').trigger('click')
  await wrapper.get('[data-testid="admin-forum-moderator-revoke-confirm"]').trigger('click')
  await flushPromises()
  expect(api.revokeAdminForumModerator).toHaveBeenCalledWith('2', '7', expect.anything())
  expect(feedback.success).toHaveBeenCalledWith('removed')
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(false)
  wrapper.unmount()
})

it('does not reload another board or report success for an outdated revocation', async () => {
  const old = deferred<string>()
  api.fetchAdminForumModerators.mockResolvedValueOnce([person('first')]).mockResolvedValueOnce([person('second')])
  api.revokeAdminForumModerator.mockReturnValueOnce(old.promise)
  const wrapper = mountDialog()
  await flushPromises()
  await wrapper.get('[data-testid="admin-forum-moderator-list"] button').trigger('click')
  await wrapper.get('[data-testid="admin-forum-moderator-revoke-confirm"]').trigger('click')
  await wrapper.setProps({ board: board('2') })
  old.resolve('removed')
  await flushPromises()
  expect(api.fetchAdminForumModerators).toHaveBeenCalledTimes(2)
  expect(feedback.success).not.toHaveBeenCalled()
  expect(wrapper.find('[data-testid="admin-forum-moderator-revoke-dialog"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('second')
  wrapper.unmount()
})

it('clears private names and cancels work when the session changes', async () => {
  const old = deferred<AdminForumModerator[]>()
  api.fetchAdminForumModerators.mockReturnValueOnce(old.promise)
  const wrapper = mountDialog()
  session.isAuthenticated.value = false
  session.sessionKey.value = 'guest'
  old.resolve([person('private moderator')])
  await flushPromises()
  expect(wrapper.text()).not.toContain('private moderator')
  expect(api.fetchAdminForumModerators).toHaveBeenCalledOnce()
  wrapper.unmount()
})
